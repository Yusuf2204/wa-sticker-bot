const path = require('path');
const fs = require('fs-extra');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const config = require('../config/bot.config');
const logger = require('../utils/logger.util');
const {
  inspectWebp,
  normalizeFrameDuration,
  DEFAULT_FRAME_DURATION_MS
} = require('../utils/webp.util');
const { framesConcatToMp4 } = require('./ffmpeg.service');

const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_FRAMES = 240;
const MAX_DIMENSION = 1024;

function getTempDir() {
  const tempDir = path.resolve(__dirname, '../../', config.paths?.temp || 'temp');
  fs.ensureDirSync(tempDir);
  return tempDir;
}

function parseBackgroundColor(bg) {
  if (!bg || typeof bg !== 'string') return '#000000';
  const normalized = bg.trim().toLowerCase();
  if (normalized === 'white' || normalized === 'putih') return '#ffffff';
  if (normalized === 'black' || normalized === 'hitam') return '#000000';
  if (/^#[0-9a-f]{6}$/i.test(normalized)) return normalized;
  return '#000000';
}

/**
 * Convert a WhatsApp sticker (static or animated WebP) back into its original
 * media format (PNG/JPG image or MP4/GIF video).
 *
 * @param {Buffer|{ data: string, mimetype?: string }} media
 * @param {Object} [options]
 * @param {'auto'|'image'|'video'|'gif'} [options.mode='auto']
 * @param {'png'|'jpg'} [options.imageFormat='png']
 * @param {string} [options.background='#000000']
 * @returns {Promise<{ filePath: string, type: 'image'|'video', ext: string, asGif: boolean, isAnimatedSource: boolean, wasStaticFallback: boolean, frameCount: number }>}
 */
async function convertStickerToMedia(media, options = {}) {
  const buffer = Buffer.isBuffer(media)
    ? media
    : media && media.data
      ? Buffer.from(media.data, 'base64')
      : null;

  if (!buffer || buffer.length === 0) {
    throw new Error('Data stiker kosong atau tidak dapat dibaca.');
  }

  if (buffer.length > MAX_INPUT_BYTES) {
    throw new Error(
      `Ukuran stiker terlalu besar (${(buffer.length / (1024 * 1024)).toFixed(2)} MB). Maksimal 5 MB.`
    );
  }

  const info = inspectWebp(buffer);
  if (!info.valid) {
    throw new Error(
      'Format stiker ini tidak didukung (bukan WebP valid, misalnya stiker vektor/Lottie).'
    );
  }

  const mode = options.mode || 'auto';
  const imageFormat = options.imageFormat === 'jpg' ? 'jpg' : 'png';
  const background = parseBackgroundColor(options.background);
  const tempDir = getTempDir();

  const shouldOutputImage = mode === 'image' || !info.isAnimated || info.frameCount <= 1;

  // ===== STATIC STICKER OR FORCED IMAGE MODE =====
  if (shouldOutputImage) {
    const outPath = path.join(tempDir, `st2m_${uuidv4()}.${imageFormat}`);
    let pipeline = sharp(buffer, { page: 0, limitInputPixels: false });

    if (info.width > MAX_DIMENSION || info.height > MAX_DIMENSION) {
      pipeline = pipeline.resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true
      });
    }

    if (imageFormat === 'jpg') {
      pipeline = pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 92 });
    } else {
      pipeline = pipeline.png();
    }

    await pipeline.toFile(outPath);

    return {
      filePath: outPath,
      type: 'image',
      ext: imageFormat,
      asGif: false,
      isAnimatedSource: info.isAnimated,
      wasStaticFallback: (mode === 'video' || mode === 'gif') && !info.isAnimated,
      frameCount: 1
    };
  }

  // ===== ANIMATED STICKER -> COMPOSITED FRAMES -> MP4 / GIF =====
  const workDir = path.join(tempDir, `st2m_work_${uuidv4()}`);
  const outMp4Path = path.join(tempDir, `st2m_${uuidv4()}.mp4`);

  await fs.ensureDir(workDir);

  try {
    const startedAt = Date.now();
    const meta = await sharp(buffer, { animated: true, limitInputPixels: false }).metadata();
    const totalPages = Math.min(meta.pages || info.frameCount, MAX_FRAMES);

    if (totalPages <= 1) {
      // Degenerate single-frame animated WebP -> fallback cleanly to PNG
      const fallbackPath = path.join(tempDir, `st2m_${uuidv4()}.${imageFormat}`);
      let pipeline = sharp(buffer, { page: 0, limitInputPixels: false });
      if (imageFormat === 'jpg') {
        pipeline = pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 92 });
      } else {
        pipeline = pipeline.png();
      }
      await pipeline.toFile(fallbackPath);
      return {
        filePath: fallbackPath,
        type: 'image',
        ext: imageFormat,
        asGif: false,
        isAnimatedSource: false,
        wasStaticFallback: mode === 'video' || mode === 'gif',
        frameCount: 1
      };
    }

    // Single-pass composited decode of all animation frames via libvips/libwebp
    const { data: rawData, info: rawInfo } = await sharp(buffer, {
      animated: true,
      pages: totalPages,
      limitInputPixels: false
    })
      .flatten({ background })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const frameWidth = rawInfo.width;
    const frameHeight = meta.pageHeight || Math.floor(rawInfo.height / totalPages);
    const channels = rawInfo.channels;

    if (!frameWidth || !frameHeight || frameHeight <= 0) {
      throw new Error('Gagal membaca dimensi frame stiker animasi.');
    }

    const actualPages = Math.min(totalPages, Math.floor(rawInfo.height / frameHeight));
    const frameBytes = frameWidth * frameHeight * channels;
    const concatLines = ['ffconcat version 1.0'];
    let lastFrameName = null;

    for (let i = 0; i < actualPages; i++) {
      const frameName = `frame_${String(i).padStart(4, '0')}.png`;
      const framePath = path.join(workDir, frameName);
      const frameSlice = rawData.subarray(i * frameBytes, (i + 1) * frameBytes);

      let framePipeline = sharp(frameSlice, {
        raw: { width: frameWidth, height: frameHeight, channels }
      });

      if (frameWidth > MAX_DIMENSION || frameHeight > MAX_DIMENSION) {
        framePipeline = framePipeline.resize({
          width: MAX_DIMENSION,
          height: MAX_DIMENSION,
          fit: 'inside',
          withoutEnlargement: true
        });
      }

      await framePipeline.png({ compressionLevel: 1 }).toFile(framePath);

      const rawDur =
        info.frameDurationsMs[i] ??
        (Array.isArray(meta.delay) ? meta.delay[i] : undefined) ??
        DEFAULT_FRAME_DURATION_MS;
      const durSec = (normalizeFrameDuration(rawDur) / 1000).toFixed(4);

      concatLines.push(`file '${frameName}'`);
      concatLines.push(`duration ${durSec}`);
      lastFrameName = frameName;
    }

    // FFmpeg concat demuxer requires repeating the final file entry so its duration is preserved
    if (lastFrameName) {
      concatLines.push(`file '${lastFrameName}'`);
    }

    const concatListPath = path.join(workDir, 'frames.txt');
    await fs.writeFile(concatListPath, `${concatLines.join('\n')}\n`, 'utf8');

    await framesConcatToMp4(concatListPath, outMp4Path);

    if (!fs.existsSync(outMp4Path) || fs.statSync(outMp4Path).size === 0) {
      throw new Error('Hasil konversi video kosong.');
    }

    logger.info(
      `[STICKER_TO_MEDIA] Converted animated sticker (${actualPages} frames, ${frameWidth}x${frameHeight}) -> MP4 in ${Date.now() - startedAt}ms`
    );

    return {
      filePath: outMp4Path,
      type: 'video',
      ext: 'mp4',
      asGif: mode === 'gif',
      isAnimatedSource: true,
      wasStaticFallback: false,
      frameCount: actualPages
    };
  } catch (err) {
    await fs.remove(outMp4Path).catch(() => {});
    throw err;
  } finally {
    await fs.remove(workDir).catch(() => {});
  }
}

module.exports = {
  MAX_INPUT_BYTES,
  MAX_FRAMES,
  MAX_DIMENSION,
  parseBackgroundColor,
  convertStickerToMedia
};
