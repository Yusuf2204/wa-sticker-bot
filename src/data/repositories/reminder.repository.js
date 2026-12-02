const fs = require('fs');
const path = require('path');
const logger = require('../../utils/logger.util');
const Reminder = require('../../domain/reminder');

/**
 * Reminder Repository - JSON file implementation
 * Handles persistence for Reminder entities.
 */
class ReminderRepository {
  constructor(dataDir = path.resolve(__dirname, '../../../data')) {
    this.dataDir = dataDir;
    this.dataFile = path.join(dataDir, 'reminders.json');
    this.settingsFile = path.join(dataDir, 'user_settings.json');
  }

  ensureStorage() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    if (!fs.existsSync(this.dataFile)) {
      fs.writeFileSync(this.dataFile, '[]', 'utf8');
    }
    if (!fs.existsSync(this.settingsFile)) {
      fs.writeFileSync(this.settingsFile, '{}', 'utf8');
    }
  }

  loadAll() {
    try {
      this.ensureStorage();
      const raw = fs.readFileSync(this.dataFile, 'utf8');
      const trimmed = raw.trim();
      if (!trimmed) return [];
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(r => Reminder.fromJSON(r));
    } catch (err) {
      logger.warn('[REMINDER-REPO] Failed to load reminders:', err.message);
      return [];
    }
  }

  saveAll(reminders) {
    this.ensureStorage();
    const tmpPath = `${this.dataFile}.tmp`;
    const bakPath = `${this.dataFile}.bak`;
    const content = JSON.stringify(reminders.map(r => (r.toJSON ? r.toJSON() : r)), null, 2);

    try {
      fs.writeFileSync(tmpPath, content, 'utf8');
      try {
        if (fs.existsSync(this.dataFile)) fs.renameSync(this.dataFile, bakPath);
      } catch (_) {}
      fs.renameSync(tmpPath, this.dataFile);
      try { if (fs.existsSync(bakPath)) fs.unlinkSync(bakPath); } catch (_) {}
    } catch (err) {
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) {}
      logger.error(`[REMINDER-REPO] Failed to save reminders: ${err.message}`);
      throw err;
    }
  }

  add(reminder) {
    const list = this.loadAll();
    list.push(reminder);
    this.saveAll(list);
    return reminder;
  }

  removeById(id) {
    const list = this.loadAll();
    const index = list.findIndex(r => r.id === id);
    if (index === -1) return null;
    const [removed] = list.splice(index, 1);
    this.saveAll(list);
    return removed;
  }

  findByUserId(userId) {
    return this.loadAll().filter(r => r.userId === userId);
  }

  // User settings (timezone) - kept here for cohesion with reminder persistence
  loadUserSettings() {
    try {
      this.ensureStorage();
      const raw = fs.readFileSync(this.settingsFile, 'utf8');
      return raw.trim() ? JSON.parse(raw) : {};
    } catch (err) {
      logger.warn('[REMINDER-REPO] Failed to load user settings:', err.message);
      return {};
    }
  }

  saveUserSettings(settings) {
    this.ensureStorage();
    try {
      fs.writeFileSync(this.settingsFile, JSON.stringify(settings, null, 2), 'utf8');
    } catch (err) {
      logger.error(`[REMINDER-REPO] Failed to save user settings: ${err.message}`);
    }
  }

  getUserTimezone(userId) {
    const settings = this.loadUserSettings();
    return settings[userId]?.timeZone || 'Asia/Jakarta';
  }

  setUserTimezone(userId, timeZone) {
    const settings = this.loadUserSettings();
    if (!settings[userId]) settings[userId] = {};
    settings[userId].timeZone = timeZone;
    this.saveUserSettings(settings);
    return timeZone;
  }
}

module.exports = ReminderRepository;
