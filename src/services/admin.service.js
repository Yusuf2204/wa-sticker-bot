const fs = require('fs');
const path = require('path');
const config = require('../config/bot.config');
const logger = require('../utils/logger.util');

/**
 * Admin Service
 * Provides statistical data for bot management
 */

function getStats() {
  // 1. Total Downloads by platform from temp directory
  const tempDir = path.resolve(__dirname, '../../', config.paths?.temp || 'temp');
  const downloadsByPlatform = { ig: 0, tw: 0, tt: 0, fb: 0 };
  let totalDownloads = 0;

  if (fs.existsSync(tempDir)) {
    const platformDirs = fs.readdirSync(tempDir).filter(
      dir => fs.statSync(path.join(tempDir, dir)).isDirectory()
    );

    const platformMap = { ig: 'ig', twitter: 'tw', x: 'tt', fb: 'fb' };

    for (const dir of platformDirs) {
      const dirPath = path.join(tempDir, dir);
      const files = fs.readdirSync(dirPath).filter(f => fs.statSync(path.join(dirPath, f)).isFile());
      totalDownloads += files.length;

      const platformKey = platformMap[dir.toLowerCase()] || 'ig';
      if (Object.prototype.hasOwnProperty.call(downloadsByPlatform, platformKey)) {
        downloadsByPlatform[platformKey] += files.length;
      }
    }
  }

  // 2. Active Reminders
  let totalReminders = 0;
  const remindersPath = path.resolve(__dirname, '../../data/reminders.json');
  try {
    if (fs.existsSync(remindersPath)) {
      const raw = fs.readFileSync(remindersPath, 'utf8');
      const reminders = JSON.parse(raw || '[]');
      totalReminders = Array.isArray(reminders) ? reminders.length : 0;
    }
  } catch (err) {
    logger.warn('[ADMIN-SERVICE] Failed to load reminders:', err.message);
  }

  // 3. Registered Users
  let totalUsers = 0;
  const settingsPath = path.resolve(__dirname, '../../data/user_settings.json');
  try {
    if (fs.existsSync(settingsPath)) {
      const raw = fs.readFileSync(settingsPath, 'utf8');
      const settings = JSON.parse(raw || '{}');
      totalUsers = Object.keys(settings).length;
    }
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
