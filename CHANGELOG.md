# Changelog

Semua perubahan penting pada project ini akan dicatat di file ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
dan project ini mengikuti [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **PLAN-002: Hardening Downloader** (Prioritas: Sedang)
  - **Task 1**: Konfigurasi & Fungsi `downloadToFile` di `src/services/downloader.service.js`
    - Implementasi `AbortController` (timeout 60s)
    - Validasi `Content-Length` (max 64MB)
    - Pengecekan ukuran progresif saat stream
  - **Task 2**: Robust Fallback Engine
    - Implementasi `cleanupPartialDownloads(outputBase)`
    - Standarisasi return result dengan `formatDownloadResult`
    - Perbaikan `try-catch` di semua engine fallback (SaveInsta, VKr, yt-dlp, FxTwitter, VxTwitter, SSSTik, MusicalDown, fbdownloader, SnapSave, getmyfb)
  - **Task 3**: Peningkatan Logging & Error User
    - Pesan error deskriptif (File terlalu besar, Timeout, dll)
    - Cleanup otomatis file temp parsial pada error

- **PLAN-001: Security & Access Control** (Prioritas: Tinggi)
  - **Task 1**: Konfigurasi keamanan di `src/config/bot.config.js`
    - `security.allowlist.mode` (`'off'`/`'on'`)
    - `security.allowlist.numbers` (list nomor E.164)
    - `security.adminNumbers` (list nomor admin)
    - `security.rateLimit.downloads` (maxRequests, windowMs)
  - **Task 2**: Service Access Control baru `src/services/accessControl.service.js`
    - `isAllowed(userId)`: cek allowlist mode & admin bypass
    - `checkDownloadLimit(userId)`: cooldown downloader (default 2/menit)
    - `validateDownloadUrl(url)`: validasi host URL (SSRF protection)
    - `normalizeId()`: normalisasi JID WhatsApp (@c.us, @g.us, @lid)
    - `getDownloadStatus()`, `cleanup()`
  - **Task 3**: Integrasi ke `src/handlers/message.handler.js`
    - Security check di awal `handleMessage` (silent ignore jika tidak diizinkan)
    - Download rate limit sebelum eksekusi command `ig`/`tw`/`tt`/`fb`
  - **Task 4**: Validasi host URL di `src/services/downloader.service.js`
    - Pengecekan di entry point: `downloadInstagram`, `downloadTwitter`, `downloadTikTok`, `downloadFacebook`
    - Whitelist domain resmi: instagram.com, twitter.com, x.com, tiktok.com, facebook.com, fb.watch, dll
    - Block protokol non-http/https

### Changed
- `src/config/bot.config.js`: Tambah block `security` dan `downloader`
- `src/handlers/message.handler.js`: Import & gunakan `accessControlService`
- `src/services/downloader.service.js`: Import `accessControlService`, refactor `downloadToFile` & engine fallback, validasi URL di 4 fungsi download
- `docs/plans/PLAN-001.md`: Update status task ke ✅ Selesai
- `docs/plans/PLAN-002.md`: Update status task ke ✅ Selesai

### Security
- Mencegah akses bot dari nomor yang tidak terdaftar (mode allowlist)
- Melindungi resource server dengan rate limit download per-user
- Mencegah SSRF / domain spoofing via validasi hostname ketat
- Admin bypass untuk monitoring & maintenance
- Proteksi disk penuh/hang dari file download berukuran besar/timeout dengan limit progresif & cleanup parsial.

---

## Template untuk Rilis Berikutnya

## [X.Y.Z] - YYYY-MM-DD

### Added
- Fitur baru

### Changed
- Perubahan pada fungsionalitas existing

### Deprecated
- Fitur yang akan dihapus

### Removed
- Fitur yang dihapus

### Fixed
- Perbaikan bug

### Security
- Perbaikan keamanan