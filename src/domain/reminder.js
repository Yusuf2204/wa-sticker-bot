/**
 * Domain entity: Reminder
 * @typedef {Object} Reminder
 * @property {string} id - Unique identifier
 * @property {string} userId - User who created the reminder
 * @property {string} chatId - Chat where reminder should be delivered
 * @property {boolean} isGroup - Whether the chat is a group
 * @property {string} message - Reminder message content
 * @property {number} targetTime - Target timestamp (ms)
 * @property {string} displayName - User display name
 * @property {string} phoneNumber - User phone number
 * @property {string} timeZone - IANA timezone string
 * @property {number} createdAt - Creation timestamp (ms)
 */

class Reminder {
  constructor({ id, userId, chatId, isGroup, message, targetTime, displayName, phoneNumber, timeZone, createdAt }) {
    this.id = id;
    this.userId = userId;
    this.chatId = chatId;
    this.isGroup = isGroup;
    this.message = message;
    this.targetTime = targetTime;
    this.displayName = displayName;
    this.phoneNumber = phoneNumber;
    this.timeZone = timeZone;
    this.createdAt = createdAt || Date.now();
  }

  static fromJSON(data) {
    return new Reminder(data);
  }

  toJSON() {
    return { ...this };
  }
}

module.exports = Reminder;
