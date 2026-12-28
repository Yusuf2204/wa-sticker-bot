const { MessageMedia } = require('whatsapp-web.js');
const { convertStickerToMedia } = require('../services/stickerToMedia.service');
const {
  resolveTargetMediaMessage,
  downloadMessageMedia
} = require('../utils/whatsappMedia.util');
const { deleteAfter } = require('../utils/cleanup.util');
const config = require('../config/bot.config');
const logger = require('../utils/logger.util');

function parseConversionOptions(commandName = 'tomedia', args = []) {
  const cmd = String(commandName).toLowerCase();
  let mode = 'auto';
  if (cmd === 'toimg' || cmd === 'togambar') mode = 'image';
  else if (cmd === 'tovid' || cmd === 'tovideo') mode = 'video';
  else if (cmd === 'togif') mode = 'gif';

  let imageFormat = 'png';
  let background = '#000000';

  for (const rawArg of args) {
    const arg = String(rawArg).trim().toLowerCase();
    if (!arg) continue;
    if (arg === 'jpg' || arg === 'jpeg') {
      imageFormat = 'jpg';
    } else if (arg === 'png') {
      imageFormat = 'png';
    } else if (arg === 'gif') {
      mode = 'gif';
    } else if (arg === 'vid' || arg === 'video' || arg === 'mp4') {
      mode = 'video';
    } else if (arg === 'img' || arg === 'image' || arg === 'gambar') {
      mode = 'image';
    } else if (arg === 'white' || arg === 'putih' || arg === 'bg=white' || arg === 'bg=putih') {
      background = '#ffffff';
    } else if (arg === 'black' || arg === 'hitam' || arg === 'bg=black' || arg === 'bg=hitam') {
      background = '#000000';
    }
  }

  return { mode, imageFormat, background };
}

module.exports = {
  parseConversionOptions,

  async execute({ msg, client, args = [], commandName = 'tomedia' }) {
    const p = config.prefix || '!';
    const targetMsg = await resolveTargetMediaMessage(msg, 'TOMEDIA');

    if (!targetMsg || !targetMsg.hasMedia) {
      return msg.reply(
        `ℹ️ *Cara Mengubah Stiker ke Gambar / Video:*\n\n` +
        `Balas (reply) sebuah stiker dengan salah satu perintah:\n` +
        `• *${p}tomedia* — Otomatis (stiker statis → gambar, stiker gerak → video)\n` +
        `• *${p}toimg* — Ubah stiker jadi gambar PNG _(tambah \`jpg\` untuk JPG)_\n` +
        `• *${p}tovid* — Ubah stiker gerak jadi video MP4 _(tambah \`white\` untuk latar putih)_\n` +
        `• *${p}togif* — Ubah stiker gerak jadi GIF WhatsApp`
      );
    }

    if (['image', 'video', 'audio', 'ptt'].includes(targetMsg.type)) {
      return msg.reply(
        `ℹ️ Pesan yang kamu balas bukan stiker (sudah berupa media biasa).\n` +
        `💡 Gunakan *${p}sticker* untuk mengubah gambar atau video menjadi stiker!`
      );
    }

    const media = await downloadMessageMedia(targetMsg, msg, client, 'TOMEDIA');
    if (!media || !media.data) {
      return msg.reply(
        '❌ Gagal mengunduh stiker dari WhatsApp. Pastikan stiker masih tersedia dan coba balas ulang.'
      );
    }

    const isSticker =
      targetMsg.type === 'sticker' ||
      (media.mimetype && media.mimetype.toLowerCase().includes('webp'));

    if (!isSticker) {
      return msg.reply(
        `ℹ️ Media yang kamu balas bukan stiker WebP.\n` +
        `💡 Balas sebuah stiker dengan *${p}tomedia*, atau gunakan *${p}sticker* untuk membuat stiker.`
      );
    }

    const options = parseConversionOptions(commandName, args);
    let result = null;

    try {
      const startedAt = Date.now();
      result = await convertStickerToMedia(media, options);
      logger.info(
        `[TOMEDIA] Converted sticker -> ${result.type} (${result.ext}) in ${Date.now() - startedAt}ms`
      );

      const outMedia = MessageMedia.fromFilePath(result.filePath);
      const replyOptions = {};

      if (result.asGif) {
        replyOptions.sendVideoAsGif = true;
      }

      if (result.wasStaticFallback) {
        replyOptions.caption = 'ℹ️ Stiker ini statis (tidak bergerak), dikonversi menjadi gambar.';
      }

      await msg.reply(outMedia, undefined, replyOptions);
    } catch (err) {
      logger.error(`[TOMEDIA] Conversion failed: ${err.message}`);
      return msg.reply(`❌ *Gagal Mengonversi Stiker:*\n\n${err.message}`);
    } finally {
      if (result && result.filePath) {
        deleteAfter(result.filePath, 10000);
      }
    }
  }
};
