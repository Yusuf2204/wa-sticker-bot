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

const TWITTER_REGEX =
  /https?:\/\/(?:(?:www|mobile)\.)?(?:twitter\.com|x\.com)\/(?:#!\/)?([a-zA-Z0-9_]+)\/status\/([0-9]+)/i;

/**
 * Engine 1: FxTwitter API
 * Mendukung video/GIF dan foto (single maupun multi-image)
 */
async function tryFxTwitter(statusId, username) {
  logger.info(`[DOWNLOADER][FxTwitter] Fetching tweet ID: ${statusId}`);
  const apiUrl = username
    ? `https://api.fxtwitter.com/${username}/status/${statusId}`
    : `https://api.fxtwitter.com/status/${statusId}`;

  const res = await fetch(apiUrl, {
    headers: { 'User-Agent': USER_AGENT }
  });

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error('Tweet tidak ditemukan atau akun bersifat privat.');
    }
    throw new Error(`FxTwitter error HTTP ${res.status}`);
  }

  const data = await res.json();
  const tweet = data?.tweet;
  if (!tweet) {
    throw new Error('Data tweet tidak ditemukan.');
  }

  const media = tweet.media;
  const videos = media?.videos;
  const photos = media?.photos;
  const resultItems = [];

  // 1. Ekstraksi Video / GIF jika ada
  if (videos && Array.isArray(videos) && videos.length > 0) {
    for (const videoObj of videos) {
      let videoUrl = videoObj.url;

      if (videoObj.variants && Array.isArray(videoObj.variants)) {
        const mp4Variants = videoObj.variants.filter(
          v => (v.content_type === 'video/mp4' || v.container === 'mp4') && v.url
        );
        if (mp4Variants.length > 0) {
          const duration = videoObj.duration || 0;
          const MAX_SAFE_BYTES = 15 * 1024 * 1024; // 15 MB

          let chosen = null;
          if (duration > 0) {
            for (const v of mp4Variants) {
              const estSize = ((v.bitrate || 0) * duration) / 8;
              if (estSize <= MAX_SAFE_BYTES) {
                chosen = v;
                break;
              }
            }
          } else {
            chosen = mp4Variants.find(v => (v.bitrate || 0) <= 3000000);
          }

          if (!chosen) {
            chosen = mp4Variants[mp4Variants.length - 1];
          }

          videoUrl = chosen.url;
          logger.info(`[DOWNLOADER][FxTwitter] Selected video variant: bitrate=${chosen.bitrate}`);
        }
      }

      resultItems.push({
        url: videoUrl,
        type: 'video',
        ext: 'mp4'
      });
    }
  }

  // 2. Ekstraksi Foto / Gambar jika ada
  if (photos && Array.isArray(photos) && photos.length > 0) {
    for (const photoObj of photos) {
      if (photoObj.url) {
        resultItems.push({
          url: photoObj.url,
          type: 'image',
          ext: 'jpg'
        });
      }
    }
  }

  if (resultItems.length === 0) {
    const err = new Error('Tweet ini tidak mengandung media (video, GIF, atau foto).');
    err.isUserError = true;
    throw err;
  }

  return resultItems;
}

/**
 * Engine 2: VxTwitter API
 */
async function tryVxTwitter(statusId, username) {
  logger.info(`[DOWNLOADER][VxTwitter] Fetching tweet ID: ${statusId}`);
  const apiUrl = username
    ? `https://api.vxtwitter.com/${username}/status/${statusId}`
    : `https://api.vxtwitter.com/status/${statusId}`;

  const res = await fetch(apiUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'
    }
  });

  if (!res.ok) {
    throw new Error(`VxTwitter error HTTP ${res.status}`);
  }

  const data = await res.json();
  const mediaExtended = data?.media_extended || [];
  const resultItems = [];

  for (const item of mediaExtended) {
    if (item.type === 'video' || item.type === 'gif') {
      if (item.url) {
        resultItems.push({
          url: item.url,
          type: 'video',
          ext: 'mp4'
        });
      }
    } else if (item.type === 'image') {
      if (item.url) {
        const photoUrl = item.url.includes('?') ? item.url : `${item.url}?name=orig`;
        resultItems.push({
          url: photoUrl,
          type: 'image',
          ext: 'jpg'
        });
      }
    }
  }

  // Fallback ke mediaURLs jika media_extended kosong
  if (resultItems.length === 0 && data?.mediaURLs && Array.isArray(data.mediaURLs)) {
    for (const u of data.mediaURLs) {
      const isVideo = u.includes('.mp4') || u.includes('/vid/');
      resultItems.push({
        url: u,
        type: isVideo ? 'video' : 'image',
        ext: isVideo ? 'mp4' : 'jpg'
      });
    }
  }

  if (resultItems.length === 0) {
    const err = new Error('Tweet ini tidak mengandung media (video, GIF, atau foto).');
    err.isUserError = true;
    throw err;
  }

  return resultItems;
}

/**
 * Main Download Function for Twitter / X (Video, GIF & Photo)
 */
async function downloadTwitter(targetUrl) {
  // Validasi host URL sebelum fetch (PLAN-001 Task 4)
  const urlValidation = accessControlService.validateDownloadUrl(targetUrl);
  if (!urlValidation.valid) {
    throw new Error(urlValidation.reason);
  }

  const match = targetUrl.match(TWITTER_REGEX);
  if (!match) {
    throw new Error('Link Twitter / X tidak valid. Pastikan link mengarah ke postingan status tweet.');
  }

  const username = match[1];
  const statusId = match[2];

  const tempDir = path.resolve(__dirname, '../../../', config.paths?.temp || 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const fileId = uuidv4();
  const outputBase = path.join(tempDir, `tw_${fileId}`);

  let lastError;

  // 1. Coba Engine 1 (FxTwitter)
  try {
    const mediaList = await tryFxTwitter(statusId, username);
    const downloadedItems = [];
    const limit = Math.min(mediaList.length, 10);

    for (let i = 0; i < limit; i++) {
      const media = mediaList[i];
      const destPath = `${outputBase}_${i + 1}.${media.ext}`;
      await base.downloadToFile(media.url, destPath);

      let finalPath = destPath;
      if (media.type === 'video') {
        finalPath = await base.ensureVideoUnderLimit(destPath);
      }

      downloadedItems.push({
        filePath: finalPath,
        type: media.type,
        ext: media.ext
      });
    }

    return base.formatDownloadResult(downloadedItems);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 1 (FxTwitter) failed: ${err.message}`);
    base.cleanupPartialDownloads(outputBase);
  }

  // 2. Coba Engine 2 (VxTwitter)
  try {
    const mediaList = await tryVxTwitter(statusId, username);
    const downloadedItems = [];
    const limit = Math.min(mediaList.length, 10);

    for (let i = 0; i < limit; i++) {
      const media = mediaList[i];
      const destPath = `${outputBase}_${i + 1}.${media.ext}`;
      await base.downloadToFile(media.url, destPath);

      let finalPath = destPath;
      if (media.type === 'video') {
        finalPath = await base.ensureVideoUnderLimit(destPath);
      }

      downloadedItems.push({
        filePath: finalPath,
        type: media.type,
        ext: media.ext
      });
    }

    return base.formatDownloadResult(downloadedItems);
  } catch (err) {
    if (err.isUserError) throw err;
    logger.warn(`[DOWNLOADER] Engine 2 (VxTwitter) failed: ${err.message}`);
    base.cleanupPartialDownloads(outputBase);
  }

  // 3. Coba Engine 3 (yt-dlp)
  try {
    const items = await base.tryYtDlp(targetUrl, outputBase);
    return base.formatDownloadResult(items);
  } catch (err) {
    if (err.message && err.message.includes('No video could be found')) {
      const uErr = new Error('Tweet ini tidak mengandung media yang dapat diunduh.');
      uErr.isUserError = true;
      throw uErr;
    }
    logger.warn(`[DOWNLOADER] Engine 3 (yt-dlp) failed: ${err.message}`);
    lastError = err;
  }

  throw new Error(
    `Gagal mengunduh media dari Twitter / X.\n` +
    `Kemungkinan akun atau tweet bersifat privat / dibatasi.\n` +
    `_Detail error:_ ${lastError ? lastError.message : 'Unknown'}`
  );
}

module.exports = {
  downloadTwitter
};