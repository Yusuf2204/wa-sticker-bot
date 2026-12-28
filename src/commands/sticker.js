const { MessageMedia } = require('whatsapp-web.js');
const { createSticker } = require('../services/sticker.service');
const {
  resolveTargetMediaMessage,
  downloadMessageMedia
} = require('../utils/whatsappMedia.util');
const { deleteAfter } = require('../utils/cleanup.util');
const config = require('../config/bot.config');
const logger = require('../utils/logger.util');

module.exports = {
  async execute({ msg, client, args = [] }) {
    let stickerPath = null;
    const targetMsg = await resolveTargetMediaMessage(msg, 'STICKER');

    // 1️⃣ Cek apakah ada media di pesan ini atau pesan yang di-reply
    if (!targetMsg || !targetMsg.hasMedia) {
      return msg.reply(
        'ℹ️ *Cara Membuat Stiker:*\n\n' +
        '1. Kirim gambar/video dengan caption `!sticker`\n' +
        '2. Atau reply/balas gambar/video yang sudah ada dengan `!sticker`'
      );
    }

    // 2️⃣ Unduh media
    const media = await downloadMessageMedia(targetMsg, msg, client, 'STICKER');

    if (!media || !media.data) {
      return msg.reply('❌ Gagal mengunduh media dari WhatsApp. Pastikan media masih tersedia dan coba kirim ulang.');
    }

    logger.info(`[STICKER] Media ready for processing (mimetype: ${media.mimetype}, size: ${media.data.length} chars)`);

    // 3️⃣ Proses konversi stiker
    try {
      const startedAt = Date.now();
      stickerPath = await createSticker(media);
      logger.info(`[STICKER] Sticker generated in ${Date.now() - startedAt}ms (${stickerPath}), sending reply...`);

      // Metadata stiker kustom atau default
      let packName = config.sticker?.packName || 'wa-sticker-bot';
      let author = config.sticker?.author || 'JJ HomeServer';

      if (args && args.length > 0) {
        const fullArgs = args.join(' ');
        if (fullArgs.includes('|')) {
          const parts = fullArgs.split('|');
          if (parts[0].trim()) packName = parts[0].trim();
          if (parts[1].trim()) author = parts[1].trim();
        } else if (fullArgs.trim()) {
          packName = fullArgs.trim();
        }
      }

      const stickerMedia = MessageMedia.fromFilePath(stickerPath);
      await msg.reply(stickerMedia, undefined, {
        sendMediaAsSticker: true,
        stickerName: packName,
        stickerAuthor: author
      });
      logger.info(`[STICKER] Sticker reply sent in ${Date.now() - startedAt}ms total`);

    } catch (err) {
      logger.error(err);
      return msg.reply(
        '❌ Media terlalu kompleks untuk dijadikan stiker.\n' +
        'Coba durasi lebih pendek atau gerakan lebih sedikit.'
      );

    } finally {
      deleteAfter(stickerPath, 5000);
    }
  }
};
