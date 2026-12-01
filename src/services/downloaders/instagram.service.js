const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');

const logger = require('../../utils/logger.util');
const config = require('../../config/bot.config');
const accessControlService = require('../accessControl.service');
const base = require('./base.service');

const uuidv4 = () => crypto.randomUUID();
const execFileAsync = promisify(execFile);

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

/**
 * Engine 1: SaveInsta scraper
 * Mendukung video/reels, foto tunggal, dan carousel (multi-slide)
 */
async function trySaveInsta(targetUrl) {
  logger.info(`[DOWNLOADER][SaveInsta] Trying to scrape: ${targetUrl}`);

  // 1. Get tokens
  const resToken = await fetch('https://saveinsta.to/en/highlights', {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Referer': 'https://www.google.com/'
    }
  });
  const html = await resToken.text();

  const tokenMatch = html.match(/<script[^>]*>var\s+k_url_search="[^"]+"(.*?)<\/script>/s);
  if (!tokenMatch) {
    throw new Error('SaveInsta token script block not found');
  }

  const scriptBlock = tokenMatch[1];
  const extractVar = name => {
    const m = scriptBlock.match(new RegExp(`${name}\\s*=\\s*"([^"]+)"`));
    return m ? m[1] : null;
  };

  const k_exp = extractVar('k_exp');
  const k_token = extractVar('k_token');
  if (!k_exp || !k_token) {
    throw new Error('SaveInsta k_exp or k_token missing');
  }

  // 2. Get userverify CF token
  const resVerify = await fetch('https://saveinsta.to/api/userverify', {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Origin': 'https://saveinsta.to',
      'Referer': 'https://saveinsta.to/en/video',
      'X-Requested-With': 'XMLHttpRequest'
    },
    body: new URLSearchParams({ url: targetUrl })
  });
  const dataVerify = await resVerify.json();
  const cftoken = dataVerify?.token;
  if (!cftoken) {
    throw new Error('SaveInsta userverify failed');
  }

  // 3. ajaxSearch
  const resSearch = await fetch('https://saveinsta.to/api/ajaxSearch', {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Origin': 'https://saveinsta.to',
      'Referer': 'https://saveinsta.to/en/highlights',
      'X-Requested-With': 'XMLHttpRequest'
    },
    body: new URLSearchParams({
      k_exp,
      k_token,
      q: targetUrl,
      t: 'media',
      lang: 'en',
      v: 'v2',
      cftoken
    })
  });
  const searchData = await resSearch.json();

  if (searchData.status === 'ok' && searchData.data) {
    const htmlData = searchData.data;

    // Ambil isi di dalam <ul class="download-box">
    const boxMatch = htmlData.match(/<ul class="download-box">([\s\S]*?)<\/ul>/i);
    const container = boxMatch ? boxMatch[1] : htmlData;

    // Pisahkan per item <li>
    const rawItems = container.split(/<\/li>/i).filter(s => s.trim().length > 0);
    const mediaUrls = [];

    for (const item of rawItems) {
      const isVideo = item.includes('icon-dlvideo') || item.includes('Download Video') || item.includes('video=');

      // Ambil link download dari tombol aksi
      const btnMatch = item.match(/<div class="download-items__btn"[\s\S]*?<a[^>]*href="(https?:\/\/[^"]+)"/i) ||
        item.match(/<a[^>]*href="(https?:\/\/[^"]+)"[^>]*title="Download (?:Video|Image)"/i) ||
        item.match(/<a[^>]*href="(https?:\/\/[^"]+)"[^>]*class="[^"]*abutton[^"]*"/i);

      let downloadUrl = btnMatch ? btnMatch[1] : null;

      // Jika tidak ada di tombol, cari dari pilihan resolusi
      if (!downloadUrl) {
        const optionMatch = item.match(/<option[^>]*value="(https?:\/\/[^"]+)"/i);
        if (optionMatch) {
          downloadUrl = optionMatch[1];
        }
      }

      if (downloadUrl) {
        downloadUrl = downloadUrl.replace(/&/g, '&');
        mediaUrls.push({
          url: downloadUrl,
          type: isVideo ? 'video' : 'image',
          ext: isVideo ? 'mp4' : 'jpg'
        });
      }
    }

    if (mediaUrls.length > 0) {
      logger.info(`[DOWNLOADER][SaveInsta] Found ${mediaUrls.length} media item(s)`);
      return mediaUrls;
    }
  }

  if (searchData.mess) {
    throw new Error(`SaveInsta: ${searchData.mess.replace(/<[^>]*>/g, '')}`);
  }

  throw new Error('SaveInsta: Media link not found in response');
}

/**
 * Engine 2: VKrDownloader API
 */
async function tryVKrDownloader(targetUrl) {
  logger.info(`[DOWNLOADER][VKr] Trying: ${targetUrl}`);
  const apiUrl = `https://vkrdownloader.org/server/?api_key=vkrdownloader&vkr=${encodeURIComponent(targetUrl)}`;
  const res = await fetch(apiUrl, {
    headers: { 'User-Agent': USER_AGENT }
  });

  const data = await res.json();
  if (data?.source) {
    const isVideo = data.formats && data.formats.some(f => f.ext === 'mp4');
    return [{
      url: data.source,
      type: isVideo ? 'video' : 'image',
      ext: isVideo ? 'mp4' : 'jpg'
    }];
  }

  if (data?.formats && Array.isArray(data.formats) && data.formats.length > 0) {
    const format = data.formats.find(f => f.url && f.ext === 'mp4') || data.formats[0];
    if (format?.url) {
      return [{
        url: format.url,
        type: format.ext === 'mp4' ? 'video' : 'image',
        ext: format.ext || 'mp4'
      }];
    }
  }

  throw new Error(data?.error?.message || 'VKr: Media not found');
}

/**
 * Main Download Function for Instagram
 */
async function downloadInstagram(targetUrl) {
  // Validasi host URL sebelum fetch (PLAN-001 Task 4)
  const urlValidation = accessControlService.validateDownloadUrl(targetUrl);
  if (!urlValidation.valid) {
    throw new Error(urlValidation.reason);
  }

  const tempDir = path.resolve(__dirname, '../../../', config.paths?.temp || 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const fileId = uuidv4();
  const outputBase = path.join(tempDir, `ig_${fileId}`);

  let lastError = null;
  let downloadedItems = [];

  // 1. Coba Engine 1 (SaveInsta)
  try {
    const mediaUrls = await trySaveInsta(targetUrl);
    const limit = Math.min(mediaUrls.length, 10);
    downloadedItems = [];
    for (let i = 0; i < limit; i++) {
      const media = mediaUrls[i];
      const destPath = `${outputBase}_${i + 1}.${media.ext}`;
      await base.downloadToFile(media.url, destPath);
      downloadedItems.push({
        filePath: destPath,
        type: media.type,
        ext: media.ext
      });
    }
    if (downloadedItems.length > 0) return base.formatDownloadResult(downloadedItems);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 1 (SaveInsta) failed: ${err.message}`);
    lastError = err;
    base.cleanupPartialDownloads(outputBase);
  }

  // 2. Coba Engine 2 (VKrDownloader)
  try {
    const mediaUrls = await tryVKrDownloader(targetUrl);
    const limit = Math.min(mediaUrls.length, 10);
    downloadedItems = [];
    for (let i = 0; i < limit; i++) {
      const media = mediaUrls[i];
      const destPath = `${outputBase}_${i + 1}.${media.ext}`;
      await base.downloadToFile(media.url, destPath);
      downloadedItems.push({
        filePath: destPath,
        type: media.type,
        ext: media.ext
      });
    }
    if (downloadedItems.length > 0) return base.formatDownloadResult(downloadedItems);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 2 (VKr) failed: ${err.message}`);
    lastError = err;
    base.cleanupPartialDownloads(outputBase);
  }

  // 3. Coba Engine 3 (yt-dlp)
  try {
    const items = await base.tryYtDlp(targetUrl, outputBase);
    return base.formatDownloadResult(items);
  } catch (err) {
    logger.warn(`[DOWNLOADER] Engine 3 (yt-dlp) failed: ${err.message}`);
    lastError = err;
  }

  throw new Error(
    `Gagal mengunduh media dari Instagram.\n` +
    `Kemungkinan postingan bersifat privat atau dibatasi oleh login wall Instagram.\n` +
    `_Detail error:_ ${lastError ? lastError.message : 'Unknown'}`
  );
}

module.exports = {
  trySaveInsta,
  tryVKrDownloader,
  downloadInstagram
};