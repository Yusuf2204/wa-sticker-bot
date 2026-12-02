const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const logger = require('../../utils/logger.util');
const accessControlService = require('../accessControl.service');
const base = require('./base.service');

const uuidv4 = () => crypto.randomUUID();

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';


/**
 * Follow redirects for short Facebook links (e.g. fb.watch)
 */
async function resolveFacebookUrl(targetUrl) {
  if (targetUrl.includes('fb.watch')) {
    try {
      const res = await fetch(targetUrl, {
        method: 'HEAD',
        redirect: 'manual',
        headers: {
          'User-Agent': 'curl/7.88.1',
          'Accept': '*/*'
        }
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (loc && loc.startsWith('http')) {
          logger.info(`[DOWNLOADER][FB] Resolved redirect: ${targetUrl} -> ${loc}`);
          return loc;
        }
      }
    } catch (err) {
      logger.warn(`[DOWNLOADER][FB] Failed to resolve redirect for ${targetUrl}: ${err.message}`);
    }
  }
  return targetUrl;
}

/**
 * Facebook Engine 1: fbdownloader.to
 */
async function tryFbDownloader(targetUrl) {
  logger.info(`[DOWNLOADER][fbdownloader.to] Trying: ${targetUrl}`);
  const res = await fetch('https://fbdownloader.to/api/ajaxSearch', {
    method: 'POST',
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

  const json = await res.json();
  if (!json || json.status !== 'ok' || !json.data) {
    throw new Error(json?.mess || 'fbdownloader.to returned no data');
  }

  const html = json.data;
  const links = [...html.matchAll(/href="([^"]+)"/g)]
    .map(m => m[1])
    .filter(l => l.startsWith('http') && !l.includes('google.com') && !l.includes('facebook.com'));

  if (links.length === 0) {
    throw new Error('No download links found in fbdownloader.to');
  }

  const hdLink = links.find(l => l.includes('(HD)') || l.includes('720p') || l.includes('1080p')) || links[0];
  return [{
    url: hdLink,
    type: 'video',
    ext: 'mp4',
    referer: 'https://fbdownloader.to/'
  }];
}

/**
 * Facebook Engine 2: snapsave.app
 */
async function trySnapSaveFacebook(targetUrl) {
  logger.info(`[DOWNLOADER][SnapSave] Trying: ${targetUrl}`);
  const res = await fetch('https://snapsave.app/action.php?lang=en', {
    method: 'POST',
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

  const text = await res.text();
  let captured = '';
  const sandbox = {
    eval: x => {
      captured = x;
    },
    decodeURIComponent,
    escape,
    String,
    Math
  };

  try {
    vm.createContext(sandbox);
    vm.runInContext(text, sandbox);
  } catch (err) {
    throw new Error(`SnapSave decode error: ${err.message}`, { cause: err });
  }

  if (!captured) {
    throw new Error('SnapSave unpack failed or empty');
  }

  if (captured.includes('The video is private') || captured.includes('is-danger')) {
    throw new Error('Video Facebook bersifat privat atau tidak dapat diakses.');
  }

  const htmlMatch = captured.match(/innerHTML\s*=\s*(".*");/s) || captured.match(/innerHTML\s*=\s*(`.*`);/s);
  let html = htmlMatch ? eval(htmlMatch[1]) : captured;

  // Cek apakah ada gambar / album
  const imgLinks = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)]
    .map(m => m[1])
    .filter(l => l.includes('fbcdn.net') && !l.includes('thumbnailsite'));

  // Ambil download link video
  const links = [...html.matchAll(/href="([^"]+)"/g)]
    .map(m => m[1])
    .filter(l => l.startsWith('http') && !l.includes('snapsave.app') && !l.includes('google.com'));

  if (links.length === 0 && imgLinks.length === 0) {
    throw new Error('Tidak ada link unduhan di snapsave');
  }

  if (links.length > 0) {
    const directLink = links.find(l => l.includes('d.rapidcdn.app') || l.includes('fbcdn.net')) || links[0];
    return [{
      url: directLink,
      type: 'video',
      ext: 'mp4',
      referer: 'https://snapsave.app/'
    }];
  }

  // Jika berupa gambar
  return imgLinks.map(imgUrl => ({
    url: imgUrl,
    type: 'image',
    ext: 'jpg',
    referer: 'https://snapsave.app/'
  }));
}

/**
 * Facebook Engine 3: getmyfb.com
 */
async function tryGetMyFb(targetUrl) {
  logger.info(`[DOWNLOADER][getmyfb] Trying: ${targetUrl}`);
  const res = await fetch('https://getmyfb.com/process', {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      'Origin': 'https://getmyfb.com',
      'Referer': 'https://getmyfb.com/'
    },
    body: new URLSearchParams({ id: targetUrl, locale: 'en' })
  });

  if (!res.ok) {
    throw new Error(`getmyfb HTTP error: ${res.status}`);
  }

  const html = await res.text();
  const hdMatch =
    html.match(/class="[^"]*hd-button[^"]*"[^>]*href="([^"]+)"/i) ||
    html.match(/href="([^"]+)"[^>]*class="[^"]*hd-button[^"]*"/i);
  const sdMatch =
    html.match(/class="[^"]*sd-button[^"]*"[^>]*href="([^"]+)"/i) ||
    html.match(/href="([^"]+)"[^>]*class="[^"]*sd-button[^"]*"/i);
  const downloadUrl = (hdMatch ? hdMatch[1] : null) || (sdMatch ? sdMatch[1] : null);

  if (!downloadUrl || !downloadUrl.startsWith('http')) {
    throw new Error('getmyfb did not return download link');
  }

  return [{
    url: downloadUrl,
    type: 'video',
    ext: 'mp4',
    referer: 'https://getmyfb.com/'
  }];
}

/**
 * Main Download Function for Facebook
 * Mendukung video (Reels, Watch, Video Posts) dan foto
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

  // Resolve short links like fb.watch/...
  const cleanUrl = await resolveFacebookUrl(targetUrl);
  const errors = [];

  const engines = [
    { name: 'fbdownloader.to', fn: tryFbDownloader, referer: 'https://fbdownloader.to/' },
    { name: 'SnapSave', fn: trySnapSaveFacebook, referer: 'https://snapsave.app/' },
    { name: 'getmyfb', fn: tryGetMyFb, referer: 'https://getmyfb.com/' }
  ];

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

  // 4. Coba Engine 4 (yt-dlp)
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
  trySnapSaveFacebook,
  tryGetMyFb,
  downloadFacebook
};
