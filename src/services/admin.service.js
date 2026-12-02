const logger = require('../utils/logger.util');
const ReminderRepository = require('../data/repositories/reminder.repository');
const UserRepository = require('../data/repositories/user.repository');
const DownloadRepository = require('../data/repositories/download.repository');

const reminderRepo = new ReminderRepository();
const userRepo = new UserRepository();
const downloadRepo = new DownloadRepository();

/**
 * Admin/Stats Service (Presenter)
 * Aggregates usage statistics purely through repositories.
 */
function getStats() {
  const { totalDownloads, downloadsByPlatform } = downloadRepo.getStats();

  let totalReminders = 0;
  try {
    totalReminders = reminderRepo.loadAll().length;
  } catch (err) {
    logger.warn('[ADMIN-SERVICE] Failed to load reminders:', err.message);
  }

  let totalUsers = 0;
  try {
    totalUsers = userRepo.getUserCount();
  } catch (err) {
    logger.warn('[ADMIN-SERVICE] Failed to load user settings:', err.message);
  }

  return {
    totalDownloads,
    downloadsByPlatform,
    totalReminders,
    totalUsers
  };
}

module.exports = {
  getStats
};
