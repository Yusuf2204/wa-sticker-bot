const accessControl = require('../services/accessControl.service');
const adminService = require('../services/admin.service');
const logger = require('../utils/logger.util');

module.exports = {
  async execute({ msg, _client, _args = [] }) {
    const senderId = msg.author || msg.from;

    // Check if user is admin
    if (!accessControl.isAdmin(senderId)) {
      logger.warn(`[ADMIN] Unauthorized attempt to run !stats by ${senderId}`);
      return msg.reply('❌ Anda tidak memiliki izin untuk menggunakan perintah ini (Khusus Admin).');
    }

    try {
      const stats = adminService.getStats();

      const messageText = 
        `📊 *ADMIN BOT STATISTICS*\n\n` +
        `📥 *Total Downloads*: ${stats.totalDownloads}\n` +
        `  • Instagram: ${stats.downloadsByPlatform.ig}\n` +
        `  • Twitter/X: ${stats.downloadsByPlatform.tw}\n` +
        `  • TikTok: ${stats.downloadsByPlatform.tt}\n` +
        `  • Facebook: ${stats.downloadsByPlatform.fb}\n\n` +
        `⏰ *Active Reminders*: ${stats.totalReminders}\n` +
        `👥 *Registered Users*: ${stats.totalUsers}\n\n` +
        `🕒 _Updated at: ${new Date().toLocaleString()}_`;

      return msg.reply(messageText);
    } catch (err) {
      logger.error(`[ADMIN] Failed to execute !stats command: ${err.message}`);
      return msg.reply('❌ Terjadi kesalahan saat mengambil statistik bot.');
    }
  }
};