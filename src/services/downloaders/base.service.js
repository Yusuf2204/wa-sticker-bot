const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const { finished } = require('stream/promises');

const logger = require('../../utils/logger.util');
const config = require('../../config/bot.config');

const execFileAsync = promisify(execFile);





/**
 * Download file from URL to disk
 */
async function downloadToFile(url, destPath, referer) {
  const maxBytes = config.downloader?.maxBytes || 64 * 1024 * 1024;
  const timeoutMs = config.downloader?.timeoutMs || 60000;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
        'Referer': referer || 'https://www.google.com/'
      },
      signal: controller.signal
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('Download timeout: waktu pengunduhan melebihi batas.', { cause: err });
    }
    throw err;
  }

  if (!res.ok) {
    clearTimeout(timeoutId);
    throw new Error(`Gagal download media dari URL: HTTP ${res.status}`);
  }

  // Pengecekan Content-Length sebelum stream
  const contentLength = res.headers.get('content-length');
  if (contentLength && parseInt(contentLength, 10) > maxBytes) {
    clearTimeout(timeoutId);
    throw new Error(
      `File terlalu besar (${(parseInt(contentLength, 10) / (1024 * 1024)).toFixed(2)} MB). ` +
        `Batas maksimal: ${(maxBytes / (1024 * 1024)).toFixed(2)} MB.`
    );
  }

  // Pengecekan ukuran progresif saat stream
  const fileStream = fs.createWriteStream(destPath);
  let totalBytes = 0;

  const bodyReader = res.body.getReader();
  const pump = async () => {
    try {
      while (true) {
        const { done, value } = await bodyReader.read();
        if (done) break;
        if (value) {
          totalBytes += value.length;
          if (totalBytes > maxBytes) {
            throw new Error(
              `File terlalu besar (>${(maxBytes / (1024 * 1024)).toFixed(2)} MB). Download dibatalkan.`
            );
          }
          // Write chunk; handle backpressure
          const ok = fileStream.write(value);
          if (!ok) {
            await new Promise(resolve => fileStream.once('drain', resolve));
          }
        }
      }
      fileStream.end();
    } finally {
      bodyReader.releaseLock();
    }
  };

  try {
    await pump();
    await finished(fileStream);
  } catch (err) {
    clearTimeout(timeoutId);
    // Bersihkan file parsial
    try { fs.unlinkSync(destPath); } catch (_) {}
    if (err.name === 'AbortError' || controller.signal.aborted) {
      throw new Error('Download timeout: waktu pengunduhan melebihi batas.', { cause: err });
    }
    throw err;
  }

  clearTimeout(timeoutId);
  return destPath;
}

/**
 * Resolve root temporary directory safely
 */
function getTempDir() {
  const tempDir = path.resolve(__dirname, '../../../', config.paths?.temp || 'temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }
  return tempDir;
}

/**
 * Cleanup partial downloads (PLAN-002 Task 2)
 * Removes all files in temp that start with outputBase basename.
 */
function cleanupPartialDownloads(outputBase) {
  const tempDir = getTempDir();
  if (!fs.existsSync(tempDir)) return;
  try {
    const prefix = path.basename(outputBase);
    const files = fs.readdirSync(tempDir);
    for (const file of files) {
      if (file.startsWith(prefix)) {
        try { fs.unlinkSync(path.join(tempDir, file)); } catch (_) {}
      }
    }
  } catch (err) {
    logger.warn(`[CLEANUP] Failed to cleanup partial downloads for ${outputBase}: ${err.message}`);
  }
}

/**
 * Standardized return format helper (PLAN-002 Task 2)
 */
function formatDownloadResult(items) {
  if (!items || items.length === 0) return null;
  return {
    items,
    filePath: items[0].filePath,
    type: items[0].type,
    ext: items[0].ext
  };
}

/**
 * Pastikan gambar berformat JPG valid (konversi WebP/PNG ke JPG via FFmpeg)
 */
async function ensureValidImageJpg(filePath) {
  try {
    if (!fs.existsSync(filePath)) return filePath;
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);

    if (bytesRead < 12) return filePath;

    const isWebp =
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP';
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;

    if (isWebp || isPng || filePath.toLowerCase().endsWith('.webp')) {
      const ext = isWebp ? '.webp' : '.png';
      const srcPath = `${filePath}${ext}`;
      fs.renameSync(filePath, srcPath);
      const outPath = filePath.replace(/\.(webp|png)$/i, '.jpg');

      await execFileAsync(
        'ffmpeg',
        ['-y', '-i', srcPath, '-q:v', '2', outPath],
        { timeout: 30000 }
      );

      if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
        try { fs.unlinkSync(srcPath); } catch (_) {}
        return outPath;
      }

      // Restore if conversion failed
      if (fs.existsSync(srcPath)) {
        fs.renameSync(srcPath, filePath);
      }
    }
  } catch (err) {
    logger.warn(`[IMAGE] Failed to normalize image to JPG: ${err.message}`);
  }
  return filePath;
}

/**
 * Verifikasi file MP4 benar-benar memiliki video stream (bukan audio murni)
 */
async function verifyHasVideoStream(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error('File video tidak ditemukan setelah unduhan.');
  }

  const { stdout } = await execFileAsync(
    'ffprobe',
    [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_type',
      '-of', 'csv=p=0',
      filePath
    ],
    { timeout: 15000 }
  );

  if (!stdout || !stdout.trim().includes('video')) {
    try { fs.unlinkSync(filePath); } catch (_) {}
    throw new Error('File media hanya berisi audio tanpa stream video.');
  }
}

/**
 * Kompres video jika ukurannya melebihi batas WhatsApp (16 MB)
 */
async function ensureVideoUnderLimit(filePath, maxBytes = 16 * 1024 * 1024) {
  try {
    if (!fs.existsSync(filePath)) return filePath;
    const stat = fs.statSync(filePath);
    if (stat.size <= maxBytes) return filePath;

    logger.info(
      `[VIDEO] File size ${(stat.size / (1024 * 1024)).toFixed(2)} MB melebihi batas aman, kompresi dengan ffmpeg...`
    );
    const compressedPath = filePath.replace('.mp4', '_comp.mp4');

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i', filePath,
        '-vf', "scale='min(720,iw)':-2",
        '-c:v', 'libx264',
        '-crf', '26',
        '-preset', 'veryfast',
        '-c:a', 'aac',
        '-b:a', '128k',
        compressedPath
      ],
      { timeout: 60000 }
    );

    if (fs.existsSync(compressedPath) && fs.statSync(compressedPath).size > 0) {
      try { fs.unlinkSync(filePath); } catch (_) {}
      return compressedPath;
    }
  } catch (err) {
    logger.warn(`[VIDEO] Failed to compress video: ${err.message}`);
  }
  return filePath;
}
async function tryYtDlp(targetUrl, outputBase) {
  logger.info(`[DOWNLOADER][yt-dlp] Trying: ${targetUrl}`);

  const outputTemplate = `${outputBase}.%(ext)s`;
  const args = [
    '--no-playlist',
    '--max-filesize', '50M',
    '-o', outputTemplate,
    targetUrl
  ];

  // Tambahkan cookies jika ada file cookies.txt
  const possibleCookies = [
    path.resolve(__dirname, '../../../cookies.txt'),
    path.resolve(__dirname, '../../config/cookies.txt')
  ];
  for (const cPath of possibleCookies) {
    if (fs.existsSync(cPath)) {
      args.unshift('--cookies', cPath);
      logger.info(`[DOWNLOADER][yt-dlp] Using cookies file: ${cPath}`);
      break;
    }
  }

  try {
    await execFileAsync('yt-dlp', args, { timeout: 60000 });

    const dir = path.dirname(outputBase);
    const baseName = path.basename(outputBase);
    const files = fs.readdirSync(dir);
    const matching = files.find(f => f.startsWith(baseName) && !f.endsWith('.part'));

    if (matching) {
      const fullPath = path.join(dir, matching);
      const ext = path.extname(matching).replace('.', '').toLowerCase();
      const isVideo = ['mp4', 'mkv', 'mov', 'webm'].includes(ext);
      logger.info(`[DOWNLOADER][yt-dlp] Successfully downloaded: ${fullPath}`);
      return [{
        filePath: fullPath,
        type: isVideo ? 'video' : 'image',
        ext
      }];
    }
  } catch (err) {
    cleanupPartialDownloads(outputBase);
    throw new Error(`yt-dlp failed: ${err.message}`, { cause: err });
  }

  cleanupPartialDownloads(outputBase);
  throw new Error('yt-dlp: Download completed but output file not found');
}

/**
 * Download & normalize media items consistently across all downloaders
 */
async function downloadMediaItems(mediaUrls, outputBase, defaultReferer, options = {}) {
  const {
    maxItems = 10,
    verifyVideo = false,
    compressVideo = true,
    normalizeImage = true
  } = options;

  const downloadedItems = [];
  const limit = Math.min(mediaUrls.length, maxItems);

  try {
    for (let i = 0; i < limit; i++) {
      const media = mediaUrls[i];
      const destPath = `${outputBase}_${i + 1}.${media.ext}`;
      await downloadToFile(media.url, destPath, media.referer || defaultReferer);

      let finalPath = destPath;
      let finalExt = media.ext;
      if (media.type === 'video') {
        if (verifyVideo) {
          await verifyHasVideoStream(destPath);
        }
        if (compressVideo) {
          finalPath = await ensureVideoUnderLimit(destPath);
        }
      } else if (media.type === 'image' && normalizeImage) {
        finalPath = await ensureValidImageJpg(destPath);
        finalExt = path.extname(finalPath).replace('.', '') || 'jpg';
      }

      downloadedItems.push({
        filePath: finalPath,
        type: media.type,
        ext: finalExt
      });
    }

    return formatDownloadResult(downloadedItems);
  } catch (err) {
    cleanupPartialDownloads(outputBase);
    throw err;
  }
}

module.exports = {
  getTempDir,
  downloadToFile,
  downloadMediaItems,
  cleanupPartialDownloads,
  formatDownloadResult,
  tryYtDlp,
  ensureValidImageJpg,
  verifyHasVideoStream,
  ensureVideoUnderLimit
};
