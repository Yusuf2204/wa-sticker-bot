/**
 * Domain entity: Download
 * @typedef {Object} Download
 * @property {string} id - Unique identifier
 * @property {string} platform - Platform (ig, tw, tt, fb)
 * @property {string} url - Source URL
 * @property {string} filePath - Downloaded file path
 * @property {string} type - Media type (video, image)
 * @property {number} createdAt - Creation timestamp (ms)
 */

class Download {
  constructor({ id, platform, url, filePath, type, createdAt }) {
    this.id = id;
    this.platform = platform;
    this.url = url;
    this.filePath = filePath;
    this.type = type;
    this.createdAt = createdAt || Date.now();
  }

  static fromJSON(data) {
    return new Download(data);
  }

  toJSON() {
    return { ...this };
  }
}

module.exports = Download;
