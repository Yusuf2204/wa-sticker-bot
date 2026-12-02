# Changelog

Semua perubahan penting pada project ini akan dicatat di file ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
dan project ini mengikuti [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
- **PLAN-010: Code Quality & Lint Remediation** (Prioritas: Sedang)
  - **Task 1**: Baseline audit lint disimpan di `docs/audit/lint-baseline.md` (76 problems: 26 errors, 50 warnings).
  - **Task 2 & 3**: Memperbaiki seluruh error `no-undef`, `preserve-caught-error`, `no-useless-assignment`, `no-useless-escape`, serta membersihkan `no-unused-vars` hingga `npm run lint` lulus dengan `0 errors, 0 warnings`.
  - **Task 4**: CI workflow (`.github/workflows/ci.yml`) memverifikasi `npm run lint` dan `npm test` pada push/PR.

- **PLAN-005: Dependency & Deployment Hygiene**
  - **Task 1**: Update Dockerfile
    - Upgrade base image dari `node:18-bookworm` ke `node:20-bookworm`.
    - Pin versi `yt-dlp` ke release stabil `2026.11.23` untuk menghindari breaking changes upstream.
  - **Task 2**: Perbarui README.md
    - Koreksi concurrency default (2 vs 10) sesuai `bot.config.js`.
    - Tambah command `!reminder tz` pada tabel command.
  - **Task 3**: Audit Dependensi
    - Menjalankan `npm audit` menemukan 33 vulnerability (22 moderate, 11 high).
    - Semua fix yang tersedia memerlukan downgrade/upgrade major version (whatsapp-web.js 1.34.6, uuid 14.0.3, zod 4.x).
    - Untuk menghindari breaking changes pada API bot, dependensi tetap tidak diubah (status *known issue*, akan di revisi pada rilis major selanjutnya).

- **PLAN-004: Engineering Quality** (Prioritas: Rendah)
  - **Task 1**: Setup Testing
    - Setup `jest` dan `supertest` di environment pengembangan
    - Konfigurasi `jest.config.js` untuk unit testing di Node.js
    - Implementasi unit test pertama: `tests/time.test.js` (23 skenario uji mencakup `parseReminderTime`, `formatRemaining`, dan `formatTargetDate`)
  - **Task 2**: Structured Logging
    - Implementasi `winston` untuk structured logging (JSON) ke file `logs/app.log`.
    - Wrapper fungsi logger tetap kompatibel dengan API lama.
    - ProtokolError difilter agar tidak mengotori log kritis.
  - **Task 3**: Linting
    - Menambahkan `eslint` dengan konfigurasi flat config di `eslint.config.js`.
    - Menambahkan skrip `npm run lint` di `package.json`.

- **PLAN-003: Reliability Reminder Storage** (Prioritas: Sedang)
  - **Task 1**: Atomic Save di `src/services/reminder.service.js`
    - Implementasi `atomicWriteSync(filePath, content)` helper
    - `saveReminders` dan `saveUserSettings` menggunakan atomic write (write to .tmp, then rename)
    - Backup `.bak` sebelum overwrite, cleanup setelah berhasil
    - Restore dari backup jika gagal, cleanup temp file pada error
  - **Task 2**: Quota Enforcement
    - Menambahkan `reminder.maxPerUser` (default 20) di `src/config/bot.config.js`
    - `addReminder` memverifikasi jumlah pengingat aktif pengguna sebelum menambahkan yang baru
    - Throw error informatif jika kuota tercapai
  - **Task 3**: Validasi Struktur Data
    - `loadReminders` menangani string kosong dan memastikan hasilnya adalah array
    - Log peringatan (warn) alih-alih error saat file bermasalah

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
- `src/services/reminder.service.js`: Atomic write, quota enforcement, validasi struktur data
- `docs/plans/PLAN-001.md`: Update status task ke ✅ Selesai
- `docs/plans/PLAN-002.md`: Update status task ke ✅ Selesai
- `docs/plans/PLAN-003.md`: Update status task ke ✅ Selesai
- `docs/plans/PLAN-004.md`: Update status task ke ✅ Selesai
- `jest.config.js`: Konfigurasi Jest untuk unit testing
- `tests/time.test.js`: Unit test untuk `src/utils/time.util.js`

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