const logger = require('../utils/logger.util');
const config = require('../config/bot.config');

/**
 * Normalize a WhatsApp identifier to compare numbers/IDs safely.
 * Strips JID suffixes (@c.us, @g.us, @lid, @s.whatsapp.net) and non-digit chars.
 * @param {string} id
 * @returns {string}
 */
function normalizeId(id = '') {
  return String(id)
    .replace(/@(c\.us|g\.us|lid|s\.whatsapp\.net)$/i, '')
    .replace(/\D/g, '');
}

/**
 * AccessControlService — security & access control (PLAN-001 Task 2)
 *
 * - isAllowed(userId): cek mode allowlist (whitelist) & admin.
 * - checkDownloadLimit(userId): cooldown per-user untuk downloader.
 *
 * Mengklona pola rate limit dari `rateLimit.service.js`, tetapi config
 * terpisah di `config.security`.
 */
class AccessControlService {
  constructor(securityConfig) {
    const security = securityConfig || config.security || {};

    // Allowlist: mode 'off' (default, semua boleh) atau 'on' (hanya numbers).
    this.allowlistMode = security.allowlist?.mode === 'on' ? 'on' : 'off';
    this.allowlistNumbers = new Set(
      (security.allowlist?.numbers || []).map(normalizeId)
    );

    // Admin yang bypass semua limit.
    this.adminNumbers = new Set(
      (security.adminNumbers || []).map(normalizeId)
    );

    // Rate limit downloader.
    const dl = security.rateLimit?.downloads || {};
    this.downloadMaxRequests = Number(dl.maxRequests) || 2;
    this.downloadWindowMs = Number(dl.windowMs) || 60000;
    this.downloadLimits = new Map(); // key -> { count, resetTime }
  }

  /**
   * Apakah user admin (nomor di `security.adminNumbers`)?
   * @param {string} userId
   * @returns {boolean}
   */
  isAdmin(userId) {
    return this.adminNumbers.has(normalizeId(userId));
  }

  /**
   * Cek apakah user diizinkan memakai bot.
   * - Admin selalu diizinkan.
   * - Jika mode !== 'on', semua diizinkan.
   * - Jika mode 'on', hanya nomor/ID di allowlist yang diizinkan.
   *
   * @param {string} userId
   * @returns {boolean}
   */
  isAllowed(userId) {
    if (this.isAdmin(userId)) return true;
    if (this.allowlistMode !== 'on') return true;

    if (this.allowlistNumbers.has(normalizeId(userId))) return true;

    logger.warn(`[SECURITY] Unauthorized access attempt from ${userId}`);
    return false;
  }

  /**
   * Cooldown per-user untuk downloader (!ig/!tw/!tt/!fb).
   * Admin bypass.
   *
   * @param {string} userId
   * @returns {Object} { allowed, remaining, resetTime, resetInSeconds, admin? }
   */
  checkDownloadLimit(userId) {
    if (this.isAdmin(userId)) {
      return {
        allowed: true,
        remaining: Infinity, // Admin bypass, unlimited
        resetTime: 0,
        resetInSeconds: 0,
        admin: true
      };
    }

    const now = Date.now();
    const key = normalizeId(userId) || String(userId);
    const record = this.downloadLimits.get(key);

    // No record yet
    if (!record) {
      const resetTime = now + this.downloadWindowMs;
      this.downloadLimits.set(key, { count: 1, resetTime });
      return {
        allowed: true,
        remaining: this.downloadMaxRequests - 1,
        resetTime,
        resetInSeconds: 0
      };
    }

    // Window expired → reset
    if (now > record.resetTime) {
      const resetTime = now + this.downloadWindowMs;
      this.downloadLimits.set(key, { count: 1, resetTime });
      return {
        allowed: true,
        remaining: this.downloadMaxRequests - 1,
        resetTime,
        resetInSeconds: 0
      };
    }

    // Within window, check count
    if (record.count >= this.downloadMaxRequests) {
      const resetInSeconds = Math.ceil((record.resetTime - now) / 1000);
      logger.warn(
        `[SECURITY] Download rate limit exceeded by ${userId}. Reset in ${resetInSeconds}s`
      );
      return {
        allowed: false,
        remaining: 0,
        resetTime: record.resetTime,
        resetInSeconds
      };
    }

    record.count += 1;
    this.downloadLimits.set(key, record);
    return {
      allowed: true,
      remaining: this.downloadMaxRequests - record.count,
      resetTime: record.resetTime,
      resetInSeconds: 0
    };
  }

  /**
   * Status limit download user tanpa mengubah state.
   * @param {string} userId
   */
  getDownloadStatus(userId) {
    const now = Date.now();
    const key = normalizeId(userId) || String(userId);
    const record = this.downloadLimits.get(key);

    if (!record || now > record.resetTime) {
      return { remaining: this.downloadMaxRequests, resetInSeconds: 0, totalUsed: 0 };
    }

    return {
      remaining: Math.max(0, this.downloadMaxRequests - record.count),
      resetInSeconds: Math.ceil((record.resetTime - now) / 1000),
      totalUsed: record.count
    };
  }

  /** Hapus record limit download yang sudah expired. */
  cleanup() {
    const now = Date.now();
    for (const [key, record] of this.downloadLimits.entries()) {
      if (now > record.resetTime) {
        this.downloadLimits.delete(key);
      }
    }
  }

  /**
   * Validasi hostname URL yang akan di-download.
   * Mencegah SSRF / URL spoofing dengan memastikan hostname termasuk
   * domain resmi platform sosial media yang didukung.
   *
   * @param {string} url - URL yang akan divalidasi
   * @returns {{ valid: boolean, reason?: string }}
   */
  validateDownloadUrl(url) {
    if (!url || typeof url !== 'string') {
      return { valid: false, reason: 'URL tidak boleh kosong.' };
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return { valid: false, reason: 'URL tidak valid.' };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Protokol URL tidak diizinkan.' };
    }

    const hostname = parsed.hostname.toLowerCase();

    // Domain resmi yang didukung
    const allowedDomains = [
      'instagram.com',
      'www.instagram.com',
      'twitter.com',
      'www.twitter.com',
      'mobile.twitter.com',
      'x.com',
      'www.x.com',
      'tiktok.com',
      'www.tiktok.com',
      'm.tiktok.com',
      'vt.tiktok.com',
      'vm.tiktok.com',
      't.tiktok.com',
      'facebook.com',
      'www.facebook.com',
      'm.facebook.com',
      'web.facebook.com',
      'fb.watch',
      'fb.com',
      'www.fb.com'
    ];

    if (!allowedDomains.includes(hostname)) {
      logger.warn(`[SECURITY] Blocked download attempt to disallowed host: ${hostname}`);
      return {
        valid: false,
        reason: `Domain "${hostname}" tidak diizinkan untuk di-download.`
      };
    }

    return { valid: true };
  }
}

// Singleton instance (pola sama dengan rateLimit.service.js)
const accessControl = new AccessControlService();

// Expose class untuk testing / konfigurasi kustom.
accessControl.AccessControlService = AccessControlService;
accessControl.normalizeId = normalizeId;

module.exports = accessControl;
