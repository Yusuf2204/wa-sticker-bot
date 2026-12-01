module.exports = {
  prefix: '!',
  sticker: {
    image: {
      size: 512
    },
    video: {
      size: 512,
      fps: 15,
      maxDuration: 7
    },
    packName: 'wa-sticker-bot',
    author: 'JJ HomeServer'
  },
  paths: {
    temp: 'temp'
  },

  downloader: {
    maxBytes: 64 * 1024 * 1024,  // 64 MB
    timeoutMs: 60 * 1000          // 60 detik
  },

  queue: {
    concurrency: 2,       // 2 task bersamaan (optimal untuk CPU 1.5 core)
    timeout: 120000       // 120 detik timeout per task video
  },

  rateLimit: {
    maxRequests: 5,       // 5 sticker per menit
    windowMs: 60000       // 1 menit
  },

  security: {
    allowlist: {
      mode: 'off',        // 'off' = semua bisa akses, 'on' = hanya numbers di bawah
      numbers: []         // Nomor E.164 tanpa '+' (misal: '62812xxx')
    },
    adminNumbers: [],     // Nomor admin yang bypass semua limit
    rateLimit: {
      downloads: {
        maxRequests: 2,   // 2 download per menit per user
        windowMs: 60000   // 1 menit
      }
    }
  },

  reminder: {
    maxPerUser: 20        // Batas maksimal pengingat aktif per user
  }
};
