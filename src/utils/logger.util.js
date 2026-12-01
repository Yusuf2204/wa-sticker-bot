const fs = require('fs');
const path = require('path');
const winston = require('winston');

const LOG_DIR = path.resolve(__dirname, '../../logs');
const LOG_FILE = path.join(LOG_DIR, 'app.log');
const LOG_LEVEL = process.env.LOG_LEVEL || 'debug';

// Pastikan folder logs tersedia sebelum transport File dibuat.
fs.mkdirSync(LOG_DIR, { recursive: true });

const { combine, timestamp, errors, json, printf } = winston.format;

// Format file: JSON terstruktur (mudah di-parse oleh tools monitoring).
const jsonFormat = combine(
  errors({ stack: true }),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  json()
);

// Format console tetap ringkas seperti logger lama.
const consoleFormat = combine(
  errors({ stack: true }),
  printf(({ level, message, stack }) => {
    const text = stack || message;
    return `[${level.toUpperCase()}] ${text}`;
  })
);

const winstonLogger = winston.createLogger({
  level: LOG_LEVEL,
  format: jsonFormat,
  defaultMeta: { service: 'wa-sticker-bot' },
  transports: [
    new winston.transports.File({ filename: LOG_FILE })
  ],
  exitOnError: false
});

// Saat test, cukup tulis ke file agar output Jest tidak bercampur log aplikasi.
if (process.env.NODE_ENV !== 'test') {
  winstonLogger.add(new winston.transports.Console({ format: consoleFormat }));
}

function isIgnoredProtocolError(err) {
  return Boolean(err && err.message && String(err.message).includes('ProtocolError'));
}

function info(msg, meta) {
  winstonLogger.info(msg, meta);
}

function warn(msg, meta) {
  winstonLogger.warn(msg, meta);
}

function debug(msg, meta) {
  winstonLogger.debug(msg, meta);
}

function error(err, meta) {
  // Pertahankan perilaku lama: ProtocolError tidak dianggap error kritis.
  if (isIgnoredProtocolError(err)) {
    winstonLogger.debug(`Ignored ProtocolError: ${err.message}`);
    return;
  }
  winstonLogger.error(err, meta);
}

module.exports = {
  info,
  error,
  warn,
  debug
};