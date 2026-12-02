const fs = require('fs');
const path = require('path');
const config = require('../../config/bot.config');
const logger = require('../../utils/logger.util');

/**
 * Download Repository — filesystem implementation
 * Reads the temp directory to aggregate download statistics per platform.
 */
class DownloadRepository {
  constructor(tempDir = path.resolve(__dirname, '../../../', config.paths?.temp || 'temp')) {
    this.tempDir = tempDir;
    this.platformMap = { ig: 'ig', twitter: 'tw', x: 'tw', tt: 'tt', fb: 'fb' };
  }

  /**
   * @returns {{ totalDownloads: number, downloadsByPlatform: {ig:number,tw:number,tt:number,fb:number} }}
   */
  getStats() {
    const downloadsByPlatform = { ig: 0, tw: 0, tt: 0, fb: 0 };
    let totalDownloads = 0;

    if (!fs.existsSync(this.tempDir)) {
      return { totalDownloads, downloadsByPlatform };
    }

    try {
      const platformDirs = fs.readdirSync(this.tempDir).filter(
        dir => fs.statSync(path.join(this.tempDir, dir)).isDirectory()
      );

      for (const dir of platformDirs) {
        const dirPath = path.join(this.tempDir, dir);
        const files = fs.readdirSync(dirPath).filter(f => fs.statSync(path.join(dirPath, f)).isFile());
        totalDownloads += files.length;

        const platformKey = this.platformMap[dir.toLowerCase()] || 'ig';
        if (Object.prototype.hasOwnProperty.call(downloadsByPlatform, platformKey)) {
          downloadsByPlatform[platformKey] += files.length;
        }
      }
    } catch (err) {
      logger.warn('[DOWNLOAD-REPO] Failed to read temp stats:', err.message);
    }

    return { totalDownloads, downloadsByPlatform };
  }
}

module.exports = DownloadRepository;
