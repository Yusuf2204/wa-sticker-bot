# PLAN-001: Security & Access Control (Perbaikan Risiko)

- **ID**: PLAN-001
- **Prioritas**: 🔴 TINGGI (High)
- **Status**: DRAFT
- **Estimasi**: 4-6 jam
- **Dependensi**: N/A

## 1. Ringkasan
Saat ini bot tidak memiliki mekanisme kontrol akses (siapa saja bisa memakai bot)
dan rate limit hanya diterapkan pada command stiker. Plan ini bertujuan untuk
menambahkan fitur `allowlist` user/grup dan menerapkan rate limit global pada
downloader untuk mencegah eksploitasi resource server.

## 2. Kondisi Saat Ini (Risiko)
- Tidak ada validasi nomor pengirim (siapa pun yang punya nomor bot bisa memicu download berat).
- Rate limit hanya ada di `src/handlers/message.handler.js` untuk `!sticker`.
- Downloader (`!ig`, `!tw`, dll) belum punya cooldown per-user.

## 3. Tujuan & Non-Tujuan
### Tujuan
- Menambahkan konfigurasi `allowlist` (whitelist) nomor/grup.
- Menambahkan cooldown global/per-user untuk downloader.
- Validasi hostname URL yang di-download.

### Non-Tujuan
- Sistem login/password.
- Database SQL (tetap pakai JSON/config).

## 4. Kriteria Penerimaan
- Bot hanya merespons user di `allowlist` (jika diaktifkan di config).
- Downloader memiliki limit permintaan (contoh: 2 link per menit per user).
- Admin bot (nomor tertentu) bypass semua limit.
- Hanya URL dari domain resmi (ig, x, tt, fb) yang diterima.

## 5. Task Breakdown

### Task 1: Konfigurasi Keamanan ✅ (Selesai)
Tambahkan block `security` di `src/config/bot.config.js`:
- `security.allowlist.mode`: `'off'` (default) atau `'on'`.
- `security.allowlist.numbers`: list nomor E.164 (tanpa '+', misal `'62812xxx'`).
- `security.adminNumbers`: list nomor admin.
- `security.rateLimit.downloads`: `maxRequests` & `windowMs`.

**Verifikasi**: `node -e "console.log(require('./src/config/bot.config').security)"` → ✅ Passed.

### Task 2: Service Access Control ✅ (Selesai)
Buat `src/services/accessControl.service.js`:
- Fungsi `isAllowed(userId)`: cek mode whitelist & admin.
- Fungsi `checkDownloadLimit(userId)`: cooldown downloader (bisa reuse atau clone logic `rateLimit.service.js`).

**Verifikasi**: node -e test → ✅ Passed
- `isAllowed` mode off → true.
- `checkDownloadLimit` 1&2 allowed, ke-3 ditolak (resetInSeconds 60).
- Admin bypass → allowed true.
- `normalizeId` JID → digits.

### Task 3: Implementasi di Handler ✅ (Selesai)
Update `src/handlers/message.handler.js`:
- Di awal `handleMessage`: panggil `accessControl.isAllowed(userId)`. Jika `false`, silent ignore atau reply penolakan (pilihan).
- Sebelum eksekusi `COMMANDS.ig/tw/tt/fb`: panggil `accessControl.checkDownloadLimit(userId)`.

**Verifikasi**: node -e require test → ✅ Passed (module loads tanpa error)

### Task 4: Validasi Host URL ✅ (Selesai)
Update `src/services/downloader.service.js` atau command handlers:
- Regex global untuk mengecek domain URL sebelum fetch (`https://[domain]/...`).

**Verifikasi**: `node -e` test validasi host → ✅ Passed
- Domain resmi (ig, x, tt, fb) diizinkan.
- Domain luar / spoofing host ditolak.
- Protokol non-http/https ditolak.
- Integrasi ke 4 entry point download utama.

## 6. Catatan Eksekusi LLM (Instruksi)
- Pastikan nomor admin dimasukkan ke list admin di config saat testing.
- Jangan sampai mengunci semua user jika config `mode` adalah `'off'`.
- Gunakan logging yang jelas (`[SECURITY] Unauthorized access attempt from ${userId}`).

## 7. Risiko & Rollback
- **Risiko**: Salah format nomor menyebabkan bot tidak merespons siapa pun.
- **Rollback**: Set `security.allowlist.mode = 'off'` di config.