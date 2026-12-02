/**
 * Domain entity: Sticker
 * @typedef {Object} Sticker
 * @property {string} id - Unique identifier
 * @property {string} filePath - Path to sticker file
 * @property {string} mimetype - Media mimetype
 * @property {string} packName - Sticker pack name
 * @property {string} author - Sticker author
 * @property {number} createdAt - Creation timestamp (ms)
 */

class Sticker {
  constructor({ id, filePath, mimetype, packName, author, createdAt }) {
    this.id = id;
    this.filePath = filePath;
    this.mimetype = mimetype;
    this.packName = packName;
    this.author = author;
    this.createdAt = createdAt || Date.now();
  }

  static fromJSON(data) {
    return new Sticker(data);
  }

  toJSON() {
    return { ...this };
  }
}

module.exports = Sticker;
