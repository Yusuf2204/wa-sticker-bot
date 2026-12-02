const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const config = require('../config/bot.config');
const logger = require('../utils/logger.util');
const { saveTempFile, removeFile } = require('../utils/file.util');
const { imageToWebp, videoToWebp } = require('./ffmpeg.service');

const MAX_SIZE_KB = 800;

const VIDEO_PRESETS = [
  { qscale: 60, fps: 12, compressionLevel: 2 },
  { qscale: 50, fps: 10, compressionLevel: 2 },
  { qscale: 45, fps: 10, compressionLevel: 3 },
  { qscale: 40, fps: 8,  compressionLevel: 3 }
];

async function createSticker(media) {
  const input = await saveTempFile(media);
  const output = path.join(config.paths.temp, `${uuidv4()}.webp`);

  try {
    // ===== IMAGE STATIS =====
    if (media.mimetype.startsWith('image/') && media.mimetype !== 'image/gif') {
      await imageToWebp(input, output);
      return output;
    }

    // ===== VIDEO & GIF (ADAPTIVE) =====
    if (media.mimetype.startsWith('video/') || media.mimetype === 'image/gif') {
      for (let i = 0; i < VIDEO_PRESETS.length; i++) {
        const preset = VIDEO_PRESETS[i];
        const tempOutput = path.join(
          config.paths.temp,
          `${uuidv4()}.webp`
        );

        const startedAt = Date.now();
        await videoToWebp(input, tempOutput, preset);

        const sizeKB = fs.statSync(tempOutput).size / 1024;
        logger.info(
          `[STICKER] Video preset #${i + 1} (fps=${preset.fps}, q=${preset.qscale}, c=${preset.compressionLevel}) -> ${sizeKB.toFixed(1)} KB in ${Date.now() - startedAt}ms`
        );

        if (sizeKB <= MAX_SIZE_KB) {
          return tempOutput;
        }

        removeFile(tempOutput);
      }

      throw new Error('Video terlalu kompleks untuk dijadikan stiker');
    }

    throw new Error('Unsupported media type');
  } finally {
    removeFile(input);
  }
}

module.exports = {
  createSticker
};
