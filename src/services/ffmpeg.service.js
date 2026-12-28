const ffmpeg = require('fluent-ffmpeg');
const config = require('../config/bot.config');

function runFfmpegWithTimeout(cmd, output, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        cmd.kill('SIGKILL');
      } catch {}
      reject(new Error(`FFmpeg conversion timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    cmd
      .on('end', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      })
      .on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      })
      .save(output);
  });
}

function imageToWebp(input, output) {
  const cmd = ffmpeg(input).outputOptions([
    '-vcodec libwebp',
    `-vf scale=${config.sticker.image.size}:${config.sticker.image.size}:force_original_aspect_ratio=decrease`
  ]);
  return runFfmpegWithTimeout(cmd, output, 20000);
}

function videoToWebp(input, output, options = {}) {
  const {
    qscale = 60,
    fps = 12,
    compressionLevel = 2,
    timeoutMs = 45000
  } = options;

  const cmd = ffmpeg(input).outputOptions([
    '-vcodec libwebp',
    '-an',
    '-loop 0',

    // IMPORTANT: preserve alpha
    '-pix_fmt yuva420p',

    // Compression
    '-lossless 0',
    `-qscale ${qscale}`,
    `-compression_level ${compressionLevel}`,

    // WhatsApp-safe filter
    `-vf ` +
    `fps=${fps},` +
    `scale=${config.sticker.video.size}:${config.sticker.video.size}:force_original_aspect_ratio=decrease,` +
    `pad=${config.sticker.video.size}:${config.sticker.video.size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,` +
    `format=rgba,` +
    `setsar=1`,

    `-t ${config.sticker.video.maxDuration}`
  ]);

  return runFfmpegWithTimeout(cmd, output, timeoutMs);
}

function framesConcatToMp4(concatListPath, output, options = {}) {
  const { timeoutMs = 45000 } = options;

  const cmd = ffmpeg(concatListPath)
    .inputOptions(['-f concat', '-safe 0'])
    .outputOptions([
      '-an',
      '-c:v libx264',
      '-profile:v baseline',
      '-level 3.0',
      '-pix_fmt yuv420p',
      '-preset veryfast',
      '-crf 23',
      '-vf scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1',
      '-movflags +faststart'
    ]);

  return runFfmpegWithTimeout(cmd, output, timeoutMs);
}

module.exports = { imageToWebp, videoToWebp, framesConcatToMp4 };
