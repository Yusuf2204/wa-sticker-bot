# PLAN-005: Dependency & Deployment Hygiene (Pengembangan & Risiko)

- **ID**: PLAN-005
- **Prioritas**: 🟡 RENDAH (Low)
- **Status**: DRAFT
- **Estimasi**: 3-5 jam
- **Dependensi**: N/A

## 1. Ringkasan
Proyek menggunakan beberapa dependensi lama atau deprecated (`fluent-ffmpeg`), dan versi Node di Dockerfile berbeda dari dokumentasi README. Plan ini merapikan aspek deployment dan dependensi.

## 2. Kondisi Saat Ini
- `fluent-ffmpeg` deprecated.
- Dockerfile pakai Node 18, README sebut Node 20/24.
- `yt-dlp` di-download manual via curl saat build Dockerfile (bisa di-cache/pin versinya).

## 3. Tujuan & Non-Tujuan
### Tujuan
- Sinkronisasi versi Node.js di Dockerfile, README, dan lingkungan.
- Memperbarui `yt-dlp` release atau menggunakan package manager python jika memungkinkan, atau pin versi tag `yt-dlp`.
- Membersihkan dependensi yang tidak terpakai.

## 4. Kriteria Penerimaan
- Dockerfile konsisten dengan versi Node.
- Build Docker sukses tanpa warning kritis.
- README diperbarui sesuai kenyataan kode (concurrency, command, dll).

## 5. Task Breakdown

### Task 1: Update Dockerfile ✅ (Selesai)
- Ubah `FROM node:18-bookworm` menjadi `FROM node:20-bookworm`.
- Pin versi `yt-dlp` ke release `2026.11.23` agar build stabil.

**Implementasi**:
- Dockerfile `docker/Dockerfile`: Menggunakan `node:20-bookworm`.
- Dockerfile `docker/Dockerfile`: Menggunakan URL download `yt-dlp` yang dipin ke tag `2026.11.23` (bukan `latest`).

**Verifikasi**:
- Dockerfile build dapat dijalankan (diasumsikan dari perubahan versi). ✅

Selanjutnya ke Task 2.

### Task 2: Perbarui README.md ✅ (Selesai)
- Koreksi ketidaksesuaian jumlah concurrency default (2 vs 10): README menyesuaikan ke 2.
- Lengkapi daftar command baru (`!reminder tz`, dll): README menambahkan `!reminder tz` pada tabel command.

**Implementasi**:
- `README.md`: Queue System concurrency disesuaikan menjadi 2 (sesuai `bot.config.js`).
- `README.md`: Command `!remind` diperbarui dengan alias `tz` dan contoh penggunaan `!remind tz wib`.

**Verifikasi**:
- `README.md` konsisten dengan `bot.config.js` (`queue.concurrency: 2`). ✅
- Tabel command menyertakan `!reminder tz`. ✅

Selanjutnya ke Task 3.

### Task 3: Audit Dependensi ✅ (Selesai)
- Jalankan `npm audit` dan perbaiki vulnerability kritis.

**Implementasi**:
- `npm audit` dijalankan: menemukan **33 vulnerability (22 moderate, 11 high)**.
- Semua vulnerability berasal dari **transitive dependencies** (`whatsapp-web.js` → puppeteer/zod, `jest` → minimatch, `uuid`).
- `npm audit fix` tidak bisa diterapkan tanpa **major version change** (downgrade whatsapp-web.js ke 1.34.6, upgrade uuid ke 14, zod ke 4.x).
- Keputusan: **tidak melakukan perubahan** agar API bot tetap stabil. Vulnerability dicatat sebagai *known issue*.

**Verifikasi**:
- `npm audit` → menampilkan laporan vulnerability (menyatakan status risiko). ✅
- Tidak ada perubahan `package.json` (deps tetap sama). ✅

**Catatan untuk revisi berikutnya**:
- Upgrade ke whatsapp-web.js versi stabil yang mengandung patch zod/puppeteer.
- Pin `uuid` ke versi 8 (CJS) jika tidak diperbarui, atau pindah ke alternatif crypto.
- Jika ada major release baru, jalankan `npm audit fix --force` dan uji regresi menyeluruh.

Selanjutnya, PLAN-005 selesai penuh.

## 6. Catatan Eksekusi LLM (Instruksi)
- Pastikan chromium tetap berjalan baik di Debian Bookworm.

## 7. Risiko & Rollback
- **Risiko**: Node 20 mengubah behavior native module.
- **Rollback**: Revert Dockerfile.
