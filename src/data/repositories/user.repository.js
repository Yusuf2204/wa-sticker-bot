const fs = require('fs');
const path = require('path');
const logger = require('../../utils/logger.util');

/**
 * User/Settings Repository - JSON file implementation
 * Handles user settings persistence (currently timezone).
 */
class UserRepository {
  constructor(dataDir = path.resolve(__dirname, '../../../data')) {
    this.dataDir = dataDir;
    this.settingsFile = path.join(dataDir, 'user_settings.json');
  }

  ensureStorage() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    if (!fs.existsSync(this.settingsFile)) {
      fs.writeFileSync(this.settingsFile, '{}', 'utf8');
    }
  }

  loadSettings() {
    try {
      this.ensureStorage();
      const raw = fs.readFileSync(this.settingsFile, 'utf8');
      return raw.trim() ? JSON.parse(raw) : {};
    } catch (err) {
      logger.warn('[USER-REPO] Failed to load user settings:', err.message);
      return {};
    }
  }

  saveSettings(settings) {
    this.ensureStorage();
    try {
      fs.writeFileSync(this.settingsFile, JSON.stringify(settings, null, 2), 'utf8');
    } catch (err) {
      logger.error(`[USER-REPO] Failed to save user settings: ${err.message}`);
    }
  }

  getUserCount() {
    const settings = this.loadSettings();
    return Object.keys(settings).length;
  }

  getUserTimezone(userId) {
    const settings = this.loadSettings();
    return settings[userId]?.timeZone || 'Asia/Jakarta';
  }

  setUserTimezone(userId, timeZone) {
    const settings = this.loadSettings();
    if (!settings[userId]) settings[userId] = {};
    settings[userId].timeZone = timeZone;
    this.saveSettings(settings);
    return timeZone;
  }
}

module.exports = UserRepository;
