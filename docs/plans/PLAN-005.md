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

### Task 1: Update Dockerfile
- Ubah `FROM node:18-bookworm` menjadi `FROM node:20-bookworm`.
- Pin versi `yt-dlp` ke release stabil tertentu agar tidak mudah pecah karena breaking changes upstream.

### Task 2: Perbarui README.md
- Koreksi ketidaksesuaian jumlah concurrency default (2 vs 10).
- Lengkapi daftar command baru (`!reminder tz`, dll).

### Task 3: Audit Dependensi
- Jalankan `npm audit` dan perbaiki vulnerability kritis.

## 6. Catatan Eksekusi LLM (Instruksi)
- Pastikan chromium tetap berjalan baik di Debian Bookworm.

## 7. Risiko & Rollback
- **Risiko**: Node 20 mengubah behavior native module.
- **Rollback**: Revert Dockerfile.
