const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const logger = require('../../utils/logger.util');
const accessControlService = require('../accessControl.service');
const base = require('./base.service');

const uuidv4 = () => crypto.randomUUID();

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

const ENGINE_TIMEOUT_MS = 15000;
const RESOLVE_TIMEOUT_MS = 10000;
const MAX_REDIRECT_HOPS = 3;

const SHORT_OR_SHARE_URL_REGEX =
  /^https?:\/\/(?:(?:www|m|web|fb)\.)?(?:fb\.watch|fb\.com)\/|^https?:\/\/(?:(?:www|m|web|fb)\.)?facebook\.com\/share\//i;
const LOGIN_OR_CHECKPOINT_REGEX = /\/(?:login|checkpoint)(?:\/|\.php|\?|$)/i;
const TRACKING_PARAMS = ['rdid', 'share_url', 'mibextid', '__tn__'];

/**
 * Execute an async fetch workflow with AbortController timeout
 */
async function withTimeout(timeoutMs, fn) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fn(controller.signal);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error(`Request timeout (${Math.round(timeoutMs / 1000)}s)`, { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Decode common HTML entities in extracted URLs / messages
 */
function decodeHtmlEntities(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Safely decode a JS string literal (double-quoted or template without interpolation)
 * without ever executing bare eval() in the host Node.js context
 */
function decodeJsStringLiteral(literal) {
  if (!literal || typeof literal !== 'string') return '';
  const trimmed = literal.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Fallback to isolated empty VM context for JS-only escapes
    }
  }
  if (trimmed.startsWith('`') && trimmed.includes('${')) {
    throw new Error('Unsafe template interpolation in remote response');
  }
  return String(vm.runInNewContext(trimmed, Object.create(null), { timeout: 200 }));
}

/**
 * Strip Facebook tracking query parameters after resolving redirects
 */
function stripTrackingParams(urlStr) {
  try {
    const parsed = new URL(urlStr);
    for (const key of TRACKING_PARAMS) {
      parsed.searchParams.delete(key);
    }
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.startsWith('__cft__')) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return urlStr;
  }
}

/**
 * Extract numeric Facebook video/reel ID when unambiguously present in URL
 */
function extractFacebookVideoId(urlStr) {
  try {
    const parsed = new URL(urlStr);
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^\d{6,}$/.test(vParam)) return vParam;

    const pathMatch = parsed.pathname.match(/\/(?:reel|videos)\/(\d{6,})/i);
    if (pathMatch) return pathMatch[1];
  } catch {
    // Ignore malformed URL
  }
  return null;
}

/**
 * Check if URL clearly points to a Facebook photo post/album
 */
function isLikelyPhotoUrl(urlStr) {
  try {
    const pathname = new URL(urlStr).pathname;
    return /\/(?:photo|photos|share\/p)(?:\/|\.php|$)/i.test(pathname);
  } catch {
    return false;
  }
}

/**
 * Validate whether an extracted image URL is a genuine Facebook CDN photo
 */
function isValidFacebookPhotoUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith('.fbcdn.net') && host !== 'fbcdn.net') return false;
    if (host.startsWith('static.')) return false;
    if (!host.startsWith('scontent')) return false;
    const lowerPath = parsed.pathname.toLowerCase();
    if (lowerPath.includes('/rsrc.php') || lowerPath.includes('emoji.php') || lowerPath.includes('safe_image.php')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Unescape JSON-encoded Facebook CDN URLs found in SSR HTML
 */
function unescapeJsonUrl(raw) {
  return decodeHtmlEntities(
    raw
      .replace(/\\\//g, '/')
      .replace(/\\u0025/gi, '%')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u003d/gi, '=')
  );
}

/**
 * Follow redirects for short & share Facebook links (e.g. fb.watch, fb.com, facebook.com/share/*)
 */
async function resolveFacebookUrl(targetUrl) {
  let currentUrl = targetUrl;

  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
    if (!SHORT_OR_SHARE_URL_REGEX.test(currentUrl)) {
      break;
    }

    try {
      const nextUrl = await withTimeout(RESOLVE_TIMEOUT_MS, async signal => {
        const res = await fetch(currentUrl, {
          method: 'HEAD',
          redirect: 'manual',
          signal,
          headers: {
            'User-Agent': 'curl/7.88.1',
            'Accept': '*/*'
          }
        });

        if (res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location');
          if (loc) {
            return new URL(loc, currentUrl).toString();
          }
        }
        return null;
      });

      if (!nextUrl) break;

      const validation = accessControlService.validateDownloadUrl(nextUrl);
      if (!validation.valid) {
        logger.warn(`[DOWNLOADER][FB] Blocked unsafe redirect target: ${nextUrl}`);
        break;
      }

      if (LOGIN_OR_CHECKPOINT_REGEX.test(new URL(nextUrl).pathname)) {
        logger.warn(`[DOWNLOADER][FB] Stopping redirect at login/checkpoint wall: ${nextUrl}`);
        break;
      }

      const cleanedNext = stripTrackingParams(nextUrl);
      if (cleanedNext === currentUrl) break;

      logger.info(`[DOWNLOADER][FB] Resolved redirect: ${currentUrl} -> ${cleanedNext}`);
      currentUrl = cleanedNext;
    } catch (err) {
      logger.warn(`[DOWNLOADER][FB] Failed to resolve redirect for ${currentUrl}: ${err.message}`);
      break;
    }
  }

  return currentUrl;
}

/**
 * Facebook Engine 1: fbdownloader.to (Video / Reels)
 */
async function tryFbDownloader(targetUrl) {
  logger.info(`[DOWNLOADER][fbdownloader.to] Trying: ${targetUrl}`);

  const json = await withTimeout(ENGINE_TIMEOUT_MS, async signal => {
    const res = await fetch('https://fbdownloader.to/api/ajaxSearch', {
      method: 'POST',
      signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Origin': 'https://fbdownloader.to',
        'Referer': 'https://fbdownloader.to/',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ q: targetUrl })
    });

    if (!res.ok) {
      throw new Error(`fbdownloader.to HTTP error: ${res.status}`);
    }

    return res.json();
  });

  if (!json || json.status !== 'ok' || !json.data) {
    const rawMsg = json?.mess ? json.mess.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
    throw new Error(rawMsg || 'fbdownloader.to returned no data');
  }

  const html = json.data;

  // Validasi silang ID video untuk mencegah media tertukar
  const expectedVideoId = extractFacebookVideoId(targetUrl);
  const fbIdMatch =
    html.match(/<input[^>]+id=["']FbId["'][^>]+value=["'](\d+)["']/i) ||
    html.match(/<input[^>]+value=["'](\d+)["'][^>]+id=["']FbId["']/i);
  if (expectedVideoId && fbIdMatch && fbIdMatch[1] !== expectedVideoId) {
    throw new Error(
      `fbdownloader.to returned mismatched video ID (expected ${expectedVideoId}, got ${fbIdMatch[1]})`
    );
  }

  const candidates = [];
  const anchorRegex = /<a\b([^>]+)>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const attrs = match[1];
    const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;

    const href = decodeHtmlEntities(hrefMatch[1]);
    if (!href.startsWith('http')) continue;
    if (href.includes('google.com') || href.includes('facebook.com')) continue;

    const isDownloadBtn = /\bdownload-link-fb\b/i.test(attrs);
    const isCdnLink = /dl\.snapcdn\.app|fbcdn\.net/i.test(href);
    if (!isDownloadBtn && !isCdnLink) continue;

    const titleMatch = attrs.match(/title=["']([^"']+)["']/i);
    const label = `${titleMatch ? titleMatch[1] : ''} ${match[2]}`.toLowerCase();
    const isHd = /\b(?:1080p|720p|hd)\b/i.test(label) || label.includes('(hd)');

    candidates.push({ url: href, isHd, isDownloadBtn });
  }

  if (candidates.length === 0) {
    throw new Error('No download links found in fbdownloader.to');
  }

  const chosen =
    candidates.find(c => c.isDownloadBtn && c.isHd) ||
    candidates.find(c => c.isDownloadBtn) ||
    candidates.find(c => c.isHd) ||
    candidates[0];

  return [{
    url: chosen.url,
    type: 'video',
    ext: 'mp4',
    referer: 'https://fbdownloader.to/'
  }];
}

/**
 * Facebook Engine 2: Direct Facebook SSR Photo / Album Extractor
 * Mengekstrak foto resolusi penuh dari postingan foto/album publik Facebook
 */
async function tryFacebookDirectPhoto(targetUrl) {
  logger.info(`[DOWNLOADER][FB-Photo-SSR] Trying: ${targetUrl}`);

  const { html, finalUrl } = await withTimeout(ENGINE_TIMEOUT_MS, async signal => {
    const res = await fetch(targetUrl, {
      redirect: 'follow',
      signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1'
      }
    });

    if (!res.ok) {
      throw new Error(`Facebook SSR HTTP error: ${res.status}`);
    }

    return {
      html: await res.text(),
      finalUrl: res.url || targetUrl
    };
  });

  let finalPath = '';
  try {
    finalPath = new URL(finalUrl).pathname;
  } catch {
    // Keep empty pathname on malformed URL
  }

  if (LOGIN_OR_CHECKPOINT_REGEX.test(finalPath)) {
    throw new Error('Facebook SSR redirected to login/checkpoint wall');
  }

  // Tolak halaman Reel / Watch / Video agar tidak mengambil thumbnail video sebagai foto
  if (/\/(?:reel|watch|videos)(?:\/|$)/i.test(finalPath)) {
    throw new Error('URL mengarah ke halaman video/reel, bukan postingan foto');
  }

  if (/"(?:browser_native_hd_url|browser_native_sd_url|playable_url(?:_quality_hd)?)":"https?:\\\//i.test(html)) {
    throw new Error('Postingan mengandung video, bukan postingan foto murni');
  }

  const imageUrls = [];
  const seen = new Set();
  const addImage = rawUrl => {
    const clean = unescapeJsonUrl(rawUrl);
    if (isValidFacebookPhotoUrl(clean) && !seen.has(clean)) {
      seen.add(clean);
      imageUrls.push(clean);
    }
  };

  // 1. Prioritaskan viewer_image resolusi penuh dari Relay/Comet SSR JSON
  const viewerImageRegex = /"viewer_image":\{[^}]*"uri":"(https:\\\/\\\/[^"]+)"/g;
  let match;
  while ((match = viewerImageRegex.exec(html)) !== null) {
    addImage(match[1]);
  }

  // 2. Fallback ke photo_image jika viewer_image tidak ditemukan
  if (imageUrls.length === 0) {
    const photoImageRegex = /"photo_image":\{[^}]*"uri":"(https:\\\/\\\/[^"]+)"/g;
    while ((match = photoImageRegex.exec(html)) !== null) {
      addImage(match[1]);
    }
  }

  // 3. Fallback terakhir ke og:image hanya jika bukan halaman login wall
  const hasLoginForm = /id=["']login_form["']/i.test(html);
  if (imageUrls.length === 0 && !hasLoginForm) {
    const ogImageMatch =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    if (ogImageMatch) {
      addImage(ogImageMatch[1]);
    }
  }

  if (imageUrls.length === 0) {
    throw new Error(
      hasLoginForm
        ? 'Postingan Facebook memerlukan login atau bersifat privat'
        : 'Tidak ditemukan foto publik pada postingan Facebook'
    );
  }

  logger.info(`[DOWNLOADER][FB-Photo-SSR] Found ${imageUrls.length} photo(s)`);
  return imageUrls.map(url => ({
    url,
    type: 'image',
    ext: 'jpg',
    referer: 'https://www.facebook.com/'
  }));
}

/**
 * Facebook Engine 3: snapsave.app (Hardened, tanpa bare host eval)
 */
async function trySnapSaveFacebook(targetUrl) {
  logger.info(`[DOWNLOADER][SnapSave] Trying: ${targetUrl}`);

  const text = await withTimeout(ENGINE_TIMEOUT_MS, async signal => {
    const res = await fetch('https://snapsave.app/action.php?lang=en', {
      method: 'POST',
      signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': 'https://snapsave.app/',
        'Origin': 'https://snapsave.app',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ url: targetUrl })
    });

    if (!res.ok) {
      throw new Error(`snapsave.app HTTP error: ${res.status}`);
    }

    return res.text();
  });

  if (!text || text.trim().startsWith('<')) {
    throw new Error('SnapSave returned HTML error page instead of script');
  }

  let captured = '';
  const sandbox = {
    eval: x => {
      captured = String(x || '');
    },
    decodeURIComponent,
    escape,
    String,
    Math
  };

  try {
    vm.createContext(sandbox);
    vm.runInContext(text, sandbox, { timeout: 1000 });
  } catch (err) {
    throw new Error(`SnapSave decode error: ${err.message}`, { cause: err });
  }

  if (!captured) {
    throw new Error('SnapSave unpack failed or empty');
  }

  // Deteksi error #alert sebelum mencari link download
  const alertMatch = captured.match(
    /#alert["']?\)\.innerHTML\s*=\s*("(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)/s
  );
  if (alertMatch) {
    let alertText = '';
    try {
      alertText = decodeJsStringLiteral(alertMatch[1])
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    } catch {
      // Keep empty alertText on decode failure
    }
    if (/private/i.test(alertText)) {
      throw new Error('Video Facebook bersifat privat atau tidak dapat diakses.');
    }
    throw new Error(alertText ? `SnapSave: ${alertText}` : 'SnapSave gagal memproses tautan Facebook.');
  }

  if (captured.includes('The video is private') || captured.includes('is-danger')) {
    throw new Error('Video Facebook bersifat privat atau tidak dapat diakses.');
  }

  const htmlMatch =
    captured.match(/\.innerHTML\s*=\s*("(?:\\.|[^"\\])*")\s*;/s) ||
    captured.match(/\.innerHTML\s*=\s*(`(?:\\.|[^`\\])*`)\s*;/s);

  let html = captured;
  if (htmlMatch) {
    try {
      html = decodeJsStringLiteral(htmlMatch[1]);
    } catch (err) {
      throw new Error(`SnapSave HTML literal decode error: ${err.message}`, { cause: err });
    }
  }

  // Ambil download link video secara ketat (hindari link iklan/navigasi/error)
  const videoLinks = [];
  const anchorRegex = /<a\b([^>]+)>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorRegex.exec(html)) !== null) {
    const attrs = match[1];
    const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
    if (!hrefMatch) continue;

    const href = decodeHtmlEntities(hrefMatch[1]);
    if (!href.startsWith('http')) continue;
    if (
      href.includes('snapsave.app') ||
      href.includes('google.com') ||
      href.includes('apple.com') ||
      href.includes('facebook.com')
    ) {
      continue;
    }

    const isCdn = /d\.rapidcdn\.app|dl\.snapcdn\.app|fbcdn\.net/i.test(href);
    const isDownloadBtn = /\b(?:download|is-success)\b/i.test(attrs);
    if (isCdn || isDownloadBtn) {
      videoLinks.push(href);
    }
  }

  if (videoLinks.length > 0) {
    const directLink =
      videoLinks.find(l => l.includes('d.rapidcdn.app') || l.includes('dl.snapcdn.app') || l.includes('fbcdn.net')) ||
      videoLinks[0];
    return [{
      url: directLink,
      type: 'video',
      ext: 'mp4',
      referer: 'https://snapsave.app/'
    }];
  }

  // Jika tidak ada link video, cek apakah ada gambar / album valid
  const imgLinks = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
    .map(m => decodeHtmlEntities(m[1]))
    .filter(l => isValidFacebookPhotoUrl(l) && !l.includes('thumbnailsite'));

  if (imgLinks.length > 0) {
    return [...new Set(imgLinks)].map(imgUrl => ({
      url: imgUrl,
      type: 'image',
      ext: 'jpg',
      referer: 'https://snapsave.app/'
    }));
  }

  throw new Error('Tidak ada link unduhan di snapsave');
}

/**
 * Main Download Function for Facebook
 * Mendukung video (Reels, Watch, Video Posts) dan foto/album publik
 */
async function downloadFacebook(targetUrl) {
  // Validasi host URL sebelum fetch (PLAN-001 Task 4)
  const urlValidation = accessControlService.validateDownloadUrl(targetUrl);
  if (!urlValidation.valid) {
    throw new Error(urlValidation.reason);
  }

  const tempDir = base.getTempDir();
  const fileId = uuidv4();
  const outputBase = path.join(tempDir, `fb_${fileId}`);

  // Resolve short & share links (fb.watch/*, fb.com/*, facebook.com/share/*)
  const cleanUrl = await resolveFacebookUrl(targetUrl);
  const errors = [];

  const fbDownloaderEngine = {
    name: 'fbdownloader.to',
    fn: tryFbDownloader,
    referer: 'https://fbdownloader.to/'
  };
  const directPhotoEngine = {
    name: 'FB-Photo-SSR',
    fn: tryFacebookDirectPhoto,
    referer: 'https://www.facebook.com/'
  };
  const snapSaveEngine = {
    name: 'SnapSave',
    fn: trySnapSaveFacebook,
    referer: 'https://snapsave.app/'
  };

  const engines = isLikelyPhotoUrl(cleanUrl)
    ? [directPhotoEngine, snapSaveEngine, fbDownloaderEngine]
    : [fbDownloaderEngine, directPhotoEngine, snapSaveEngine];

  for (let idx = 0; idx < engines.length; idx++) {
    const engine = engines[idx];
    try {
      const mediaUrls = await engine.fn(cleanUrl);
      const result = await base.downloadMediaItems(mediaUrls, outputBase, engine.referer, {
        verifyVideo: true,
        compressVideo: true,
        normalizeImage: true
      });
      if (result) return result;
    } catch (err) {
      logger.warn(`[DOWNLOADER] Engine ${idx + 1} (${engine.name}) failed: ${err.message}`);
      errors.push(err);
      base.cleanupPartialDownloads(outputBase);
    }
  }

  // Engine 4: yt-dlp (fallback video)
  try {
    const items = await base.tryYtDlp(cleanUrl, outputBase);
    for (const item of items) {
      if (item.type === 'video') {
        await base.verifyHasVideoStream(item.filePath);
        item.filePath = await base.ensureVideoUnderLimit(item.filePath);
      } else if (item.type === 'image') {
        item.filePath = await base.ensureValidImageJpg(item.filePath);
        item.ext = path.extname(item.filePath).replace('.', '') || 'jpg';
      }
    }
    return base.formatDownloadResult(items);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 4 (yt-dlp) failed: ${err.message}`);
    errors.push(err);
  }

  const bestError = errors.find(e => e.message.includes('privat')) || errors[errors.length - 1];
  throw new Error(
    `Gagal mengunduh media dari Facebook.\n` +
    `Kemungkinan video/postingan bersifat privat, dibatasi hak cipta, atau memerlukan login Facebook.\n` +
    `_Detail error:_ ${bestError ? bestError.message : 'Unknown'}`
  );
}

module.exports = {
  resolveFacebookUrl,
  tryFbDownloader,
  tryFacebookDirectPhoto,
  trySnapSaveFacebook,
  downloadFacebook,
  // Exposed for unit testing
  decodeHtmlEntities,
  stripTrackingParams,
  extractFacebookVideoId,
  isLikelyPhotoUrl,
  isValidFacebookPhotoUrl
};
