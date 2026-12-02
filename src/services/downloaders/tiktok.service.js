const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('../../utils/logger.util');
const config = require('../../config/bot.config');
const accessControlService = require('../accessControl.service');
const base = require('./base.service');

const uuidv4 = () => crypto.randomUUID();

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

const TIKTOK_REGEX =
  /https?:\/\/(?:(?:www|m|vt|vm|t)\.)?tiktok\.com\/[^\s]+/i;

/**
 * Engine 1: SSSTik Scraper
 * Mendukung video tanpa watermark dan slide foto TikTok
 */
async function trySSSTik(targetUrl) {
  logger.info(`[DOWNLOADER][SSSTik] Scraping: ${targetUrl}`);

  const resHome = await fetch('https://ssstik.io/en-1', {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }
  });

  if (!resHome.ok) {
    throw new Error(`SSSTik home HTTP ${resHome.status}`);
  }

  const cookie = resHome.headers.get('set-cookie') || '';
  const homeHtml = await resHome.text();

  const ttMatch = homeHtml.match(/s_tt\s*=\s*['"]([^'"]+)['"]/);
  const tt = ttMatch ? ttMatch[1] : '';

  const postUrl = 'https://ssstik.io/abc?url=dl';
  const bodyParams = new URLSearchParams({
    id: targetUrl,
    locale: 'en',
    tt
  });

  const resPost = await fetch(postUrl, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'HX-Request': 'true',
      'HX-Target': 'target',
      'HX-Current-URL': 'https://ssstik.io/en-1',
      'Cookie': cookie,
      'Referer': 'https://ssstik.io/en-1'
    },
    body: bodyParams
  });

  if (!resPost.ok) {
    throw new Error(`SSSTik post HTTP ${resPost.status}`);
  }

  const resultHtml = await resPost.text();

  // 1. Cek apakah ini slideshow gambar / TikTok Story foto
  const imageMatches = [];
  const seenImages = new Set();

  // Struktur baru SSSTik: <div id="slidesPanel"> dengan <a href="..." class="... slide">
  const linkRegex = /<a\b([^>]+)>([\s\S]*?)<\/a>/gi;
  let linkMatch;
  while ((linkMatch = linkRegex.exec(resultHtml)) !== null) {
    const attrs = linkMatch[1];
    const linkText = linkMatch[2].replace(/<[^>]+>/g, '').trim().toLowerCase();
    const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
    const href = hrefMatch ? hrefMatch[1].replace(/&amp;/g, '&') : '';

    if (
      href.startsWith('http') &&
      (/\bclass=["'][^"']*\bslide\b/i.test(attrs) || linkText.includes('download this slide'))
    ) {
      if (!seenImages.has(href)) {
        seenImages.add(href);
        imageMatches.push({
          url: href,
          type: 'image',
          ext: 'jpg'
        });
      }
    }
  }

  // Fallback struktur lama SSSTik: <ul class="splide__list">
  if (imageMatches.length === 0) {
    const splideMatch = resultHtml.match(/<ul class="splide__list">([\s\S]*?)<\/ul>/i);
    if (splideMatch) {
      const slideItems = splideMatch[1].split(/<\/li>/i);
      for (const slide of slideItems) {
        const hrefMatch = slide.match(/href="([^"]+)"/i) || slide.match(/src="([^"]+)"/i);
        if (hrefMatch && hrefMatch[1].startsWith('http')) {
          const imgUrl = hrefMatch[1].replace(/&amp;/g, '&');
          if (!seenImages.has(imgUrl)) {
            seenImages.add(imgUrl);
            imageMatches.push({
              url: imgUrl,
              type: 'image',
              ext: 'jpg'
            });
          }
        }
      }
    }
  }

  if (imageMatches.length > 0) {
    logger.info(`[DOWNLOADER][SSSTik] Found ${imageMatches.length} slide image(s)`);
    return imageMatches;
  }

  // 2. Cek apakah ini video (Without watermark) — kecualikan link MP3/audio/slide
  const videoRegex = /<a\b([^>]+)>([\s\S]*?)<\/a>/gi;
  let m;
  let videoUrl = null;
  while ((m = videoRegex.exec(resultHtml)) !== null) {
    const attrs = m[1];
    const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
    const href = hrefMatch ? hrefMatch[1].replace(/&amp;/g, '&') : '';
    const text = m[2].replace(/<[^>]+>/g, '').trim().toLowerCase();

    if (
      /\b(?:music|ssr-btn-mp3)\b/i.test(attrs) ||
      /\bslide\b/i.test(attrs) ||
      href.includes('/ssstik/m/') ||
      text.includes('mp3') ||
      text.includes('audio')
    ) {
      continue;
    }

    if (
      href.startsWith('http') &&
      (text.includes('without watermark') ||
        text.includes('tanpa tanda air') ||
        /\bwithout_watermark\b/i.test(attrs) ||
        href.includes('tikcdn.io'))
    ) {
      videoUrl = href;
      break;
    }
  }

  if (videoUrl) {
    return [
      {
        url: videoUrl,
        type: 'video',
        ext: 'mp4'
      }
    ];
  }

  throw new Error('SSSTik: Link unduhan video atau slide tidak ditemukan');
}

/**
 * Engine 2: MusicalDown Scraper
 */
async function tryMusicalDown(targetUrl) {
  logger.info(`[DOWNLOADER][MusicalDown] Scraping: ${targetUrl}`);

  const resHome = await fetch('https://musicaldown.com/en', {
    headers: { 'User-Agent': USER_AGENT }
  });

  if (!resHome.ok) {
    throw new Error(`MusicalDown home HTTP ${resHome.status}`);
  }

  const cookie = resHome.headers.get('set-cookie') || '';
  const homeHtml = await resHome.text();

  const urlInputName =
    homeHtml.match(/<input[^>]+id="link_url"[^>]+name="([^"]+)"/)?.[1] ||
    homeHtml.match(/<input[^>]+name="([^"]+)"[^>]+id="link_url"/)?.[1];
  const tokenMatch = homeHtml.match(/<input[^>]+name="([^"]+)"[^>]+type="hidden"[^>]+value="([^"]+)"/);

  if (!urlInputName || !tokenMatch) {
    throw new Error('MusicalDown input tokens not found');
  }

  const params = new URLSearchParams();
  params.append(urlInputName, targetUrl);
  params.append(tokenMatch[1], tokenMatch[2]);
  params.append('verify', '1');

  const resPost = await fetch('https://musicaldown.com/download', {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': cookie,
      'Origin': 'https://musicaldown.com',
      'Referer': 'https://musicaldown.com/en'
    },
    body: params
  });

  if (!resPost.ok) {
    throw new Error(`MusicalDown post HTTP ${resPost.status}`);
  }

  const postHtml = await resPost.text();

  // Cari link video MP4 (No Watermark) atau slide foto
  const regex = /<a\b([^>]+)>([\s\S]*?)<\/a>/gi;
  let m;
  let videoUrl = null;
  const slideImages = [];
  const seenSlides = new Set();

  while ((m = regex.exec(postHtml)) !== null) {
    const attrs = m[1];
    const hrefMatch = attrs.match(/href=["']([^"']+)["']/i);
    const href = hrefMatch ? hrefMatch[1].replace(/&amp;/g, '&') : '';
    const text = m[2].replace(/<[^>]+>/g, '').trim().toLowerCase();

    if (!href.startsWith('http')) continue;
    if (text.includes('mp3') || text.includes('audio')) continue;

    if (
      !videoUrl &&
      (text.includes('download mp4 [hd]') ||
        text.includes('download mp4') ||
        text.includes('nowatermark'))
    ) {
      if (!text.includes('watermark]') && !text.includes('with watermark')) {
        videoUrl = href;
      }
    } else if (
      (href.includes('muscdn.app') || text.includes('download image')) &&
      !text.includes('render') &&
      !href.includes('facebook.com') &&
      !href.includes('twitter.com')
    ) {
      if (!seenSlides.has(href)) {
        seenSlides.add(href);
        slideImages.push({
          url: href,
          type: 'image',
          ext: 'jpg'
        });
      }
    }
  }

  if (videoUrl) {
    return [
      {
        url: videoUrl,
        type: 'video',
        ext: 'mp4'
      }
    ];
  }

  if (slideImages.length > 0) {
    return slideImages;
  }

  throw new Error('MusicalDown: Link unduhan video atau slide tidak ditemukan');
}

/**
 * Helper unduh & validasi daftar item media TikTok
 */
async function downloadTikTokItems(mediaUrls, outputBase, referer) {
  const downloadedItems = [];
  const limit = Math.min(mediaUrls.length, 10);

  try {
    for (let i = 0; i < limit; i++) {
      const media = mediaUrls[i];
      const destPath = `${outputBase}_${i + 1}.${media.ext}`;
      await base.downloadToFile(media.url, destPath, referer);

      let finalPath = destPath;
      let finalExt = media.ext;
      if (media.type === 'video') {
        await base.verifyHasVideoStream(destPath);
        finalPath = await base.ensureVideoUnderLimit(destPath);
      } else if (media.type === 'image') {
        finalPath = await base.ensureValidImageJpg(destPath);
        finalExt = path.extname(finalPath).replace('.', '') || 'jpg';
      }

      downloadedItems.push({
        filePath: finalPath,
        type: media.type,
        ext: finalExt
      });
    }

    return base.formatDownloadResult(downloadedItems) || {
      items: downloadedItems,
      filePath: downloadedItems.length > 0 ? downloadedItems[0].filePath : null,
      type: downloadedItems.length > 0 ? downloadedItems[0].type : null,
      ext: downloadedItems.length > 0 ? downloadedItems[0].ext : null
    };
  } catch (err) {
    base.cleanupPartialDownloads(outputBase);
    throw err;
  }
}

/**
 * Main Download Function for TikTok
 */
async function downloadTikTok(targetUrl) {
  // Validasi host URL sebelum fetch (PLAN-001 Task 4)
  const urlValidation = accessControlService.validateDownloadUrl(targetUrl);
  if (!urlValidation.valid) {
    throw new Error(urlValidation.reason);
  }

  const match = targetUrl.match(TIKTOK_REGEX);
  if (!match) {
    throw new Error('Link TikTok tidak valid. Pastikan link mengarah ke postingan video atau foto TikTok.');
  }

  const cleanUrl = match[0].replace(/[?&]a=.*$/, '');

  const tempDir = path.resolve(__dirname, '../../', config.paths?.temp || 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const fileId = uuidv4();
  const outputBase = path.join(tempDir, `tt_${fileId}`);

  let lastError;

  // 1. Coba Engine 1 (SSSTik)
  try {
    const mediaUrls = await trySSSTik(cleanUrl);
    const result = await downloadTikTokItems(mediaUrls, outputBase, 'https://ssstik.io/');
    if (result.items && result.items.length > 0) return base.formatDownloadResult(result.items);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 1 (SSSTik) failed: ${err.message}`);
    base.cleanupPartialDownloads(outputBase);
  }

  // 2. Coba Engine 2 (MusicalDown)
  try {
    const mediaUrls = await tryMusicalDown(cleanUrl);
    const result = await downloadTikTokItems(mediaUrls, outputBase, 'https://musicaldown.com/');
    if (result.items && result.items.length > 0) return base.formatDownloadResult(result.items);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 2 (MusicalDown) failed: ${err.message}`);
    base.cleanupPartialDownloads(outputBase);
  }

  // 3. Coba Engine 3 (yt-dlp)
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
    logger.warn(`[DOWNLOADER] Engine 3 (yt-dlp) failed: ${err.message}`);
    lastError = err;
  }

  throw new Error(
    `Gagal mengunduh media dari TikTok.\n` +
    `Kemungkinan video bersifat privat atau dibatasi hak cipta.\n` +
    `_Detail error:_ ${lastError ? lastError.message : 'Unknown'}`
  );
}
module.exports = {
  trySSSTik,
  tryMusicalDown,
  downloadTikTokItems,
  downloadTikTok
};
