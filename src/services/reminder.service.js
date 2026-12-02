const crypto = require('crypto');
const logger = require('../utils/logger.util');
const config = require('../config/bot.config');
const { formatTargetDate, TIMEZONE_MAP } = require('../utils/time.util');
const Reminder = require('../domain/reminder');
const ReminderRepository = require('../data/repositories/reminder.repository');

// Memory map of active timers: reminderId -> NodeJS.Timeout
const activeTimers = new Map();
const reminderRepo = new ReminderRepository();

/**
 * Trigger and send the reminder message to WhatsApp
 */
async function triggerReminder(client, reminder) {
  logger.info(`[REMINDER] Triggering reminder #${reminder.id} for user ${reminder.userId}`);

  if (activeTimers.has(reminder.id)) {
    clearTimeout(activeTimers.get(reminder.id));
    activeTimers.delete(reminder.id);
  }

  // Remove from persistence
  reminderRepo.removeById(reminder.id);

  let greeting = '';
  if (reminder.isGroup) {
    const mentionTag = reminder.phoneNumber ? `@${reminder.phoneNumber}` : `@${reminder.displayName || 'kamu'}`;
    greeting = `Halo ${mentionTag}, ini pengingat kamu:`;
  } else {
    if (reminder.displayName && reminder.phoneNumber) {
      greeting = `Halo *${reminder.displayName}* (+${reminder.phoneNumber}), ini pengingat kamu:`;
    } else if (reminder.phoneNumber) {
      greeting = `Halo *+${reminder.phoneNumber}*, ini pengingat kamu:`;
    } else if (reminder.displayName) {
      greeting = `Halo *${reminder.displayName}*, ini pengingat kamu:`;
    } else {
      greeting = `Halo, ini pengingat kamu:`;
    }
  }

  const createdDateStr = formatTargetDate(reminder.createdAt, reminder.timeZone);
  const text =
    `⏰ *PENGINGAT WAKTU TIBA!*\n\n` +
    `${greeting}\n\n` +
    `📝 *Pesan:* ${reminder.message}\n` +
    `🕒 *Dipasang:* ${createdDateStr}\n\n` +
    `_Semoga harimu menyenangkan! ✨_`;

  try {
    const sendOptions = {};
    if (reminder.isGroup) {
      sendOptions.mentions = [reminder.userId];
    }
    await client.sendMessage(reminder.chatId, text, sendOptions);
    logger.info(`[REMINDER] Reminder #${reminder.id} successfully sent`);
  } catch (err) {
    logger.error(`[REMINDER] Failed to send reminder #${reminder.id}: ${err.message}`);
  }
}

/**
 * Schedule a reminder timer in memory
 */
function scheduleReminder(client, reminder) {
  const now = Date.now();
  const delay = Math.max(0, reminder.targetTime - now);

  if (activeTimers.has(reminder.id)) {
    clearTimeout(activeTimers.get(reminder.id));
    activeTimers.delete(reminder.id);
  }

  const timer = setTimeout(() => {
    triggerReminder(client, reminder);
  }, delay);

  activeTimers.set(reminder.id, timer);
  logger.info(`[REMINDER] Scheduled reminder #${reminder.id} in ${Math.round(delay / 1000)}s`);
}

/**
 * Initialize all reminders on bot startup
 */
async function init(client) {
  logger.info('[REMINDER] Initializing reminder scheduler...');
  const reminders = reminderRepo.loadAll();
  const now = Date.now();
  const remaining = [];

  for (const reminder of reminders) {
    if (reminder.targetTime <= now) {
      logger.warn(`[REMINDER] Reminder #${reminder.id} missed while offline`);
      const createdDateStr = formatTargetDate(reminder.targetTime, reminder.timeZone);

      let greeting = '';
      if (reminder.isGroup) {
        const mentionTag = reminder.phoneNumber ? `@${reminder.phoneNumber}` : `@${reminder.displayName || 'kamu'}`;
        greeting = `Halo ${mentionTag},`;
      } else {
        const nameStr = reminder.displayName || (reminder.phoneNumber ? `+${reminder.phoneNumber}` : 'kamu');
        greeting = `Halo *${nameStr}*,`;
      }

      const missedText =
        `⚠️ *PENGINGAT TERLEWAT*\n\n` +
        `${greeting} pengingat ini seharusnya tiba pada:\n` +
        `🕒 ${createdDateStr}\n\n` +
        `📝 *Pesan:* ${reminder.message}\n\n` +
        `_Mohon maaf pengingat terlewat karena bot sempat offline atau sedang maintenance._`;

      try {
        const sendOptions = {};
        if (reminder.isGroup) {
          sendOptions.mentions = [reminder.userId];
        }
        await client.sendMessage(reminder.chatId, missedText, sendOptions);
      } catch (err) {
        logger.error(`[REMINDER] Failed to send missed notification #${reminder.id}: ${err.message}`);
      }
    } else {
      scheduleReminder(client, reminder);
      remaining.push(reminder);
    }
  }

  reminderRepo.saveAll(remaining);
  logger.info(`[REMINDER] ${remaining.length} active reminder(s) restored`);
}

function getUserTimezone(userId) {
  return reminderRepo.getUserTimezone(userId);
}

function setUserTimezone(userId, tzKey) {
  const cleanKey = tzKey.toLowerCase().trim();
  const timeZone = TIMEZONE_MAP[cleanKey];
  if (!timeZone) return null;
  reminderRepo.setUserTimezone(userId, timeZone);
  return timeZone;
}

function addReminder({ client, userId, chatId, isGroup, message, targetTime, displayName, phoneNumber, timeZone }) {
  const MAX_PER_USER = config.reminder?.maxPerUser || 20;
  const list = reminderRepo.loadAll();

  const userReminders = list.filter(r => r.userId === userId);
  if (userReminders.length >= MAX_PER_USER) {
    throw new Error(`Kamu sudah mencapai batas maksimal ${MAX_PER_USER} pengingat aktif.\n` +
      `Silakan batalkan beberapa pengingat lama dengan perintah: *!remind cancel <id>*`);
  }

  let id = crypto.randomBytes(2).toString('hex');
  while (list.some(r => r.id === id)) {
    id = crypto.randomBytes(2).toString('hex');
  }

  const reminder = new Reminder({
    id,
    userId,
    chatId,
    isGroup,
    message,
    createdAt: Date.now(),
    targetTime,
    displayName: displayName || null,
    phoneNumber: phoneNumber || null,
    timeZone: timeZone || 'Asia/Jakarta'
  });

  reminderRepo.add(reminder);
  scheduleReminder(client, reminder);
  return reminder;
}

function listReminders(userId) {
  return reminderRepo.findByUserId(userId).sort((a, b) => a.targetTime - b.targetTime);
}

function cancelReminder(userId, reminderId) {
  const cleanId = reminderId.trim().toLowerCase().replace('#', '');
  const list = reminderRepo.loadAll();
  const index = list.findIndex(r => r.userId === userId && r.id.toLowerCase() === cleanId);
  if (index === -1) return false;

  const [removed] = list.splice(index, 1);
  reminderRepo.saveAll(list);

  if (activeTimers.has(removed.id)) {
    clearTimeout(activeTimers.get(removed.id));
    activeTimers.delete(removed.id);
  }

  logger.info(`[REMINDER] Reminder #${removed.id} cancelled by ${userId}`);
  return true;
}

module.exports = {
  init,
  getUserTimezone,
  setUserTimezone,
  addReminder,
  listReminders,
  cancelReminder
};
