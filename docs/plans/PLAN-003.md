# PLAN-003: Reliability Reminder Storage (Perbaikan Risiko)

- **ID**: PLAN-003
- **Prioritas**: 🟠 SEDANG (Medium)
- **Status**: DRAFT
- **Estimasi**: 2-4 jam
- **Dependensi**: N/A

## 1. Ringkasan
Sistem penyimpanan pengingat (reminder) saat ini menggunakan file JSON yang
ditulis langsung (`writeFileSync`). Ini berisiko menyebabkan korupsi data jika
bot mati saat menulis file (race condition atau crash). Plan ini meningkatkan
durabilitas penyimpanan data.

## 2. Kondisi Saat Ini (Risiko)
- `saveReminders` di `src/services/reminder.service.js` menulis langsung ke file tujuan.
- Tidak ada mekanisme locking atau atomic write.
- Tidak ada batasan jumlah pengingat per user (potensi pengisian disk).

## 3. Tujuan & Non-Tujuan
### Tujuan
- Menerapkan **Atomic Write** (tulis ke file `.tmp` lalu rename).
- Menambah validasi data sebelum disimpan.
- Membatasi kuota pengingat per user (misal max 20 pengingat aktif).

## 4. Kriteria Penerimaan
- File JSON tidak pernah dalam keadaan kosong/setengah tertulis jika bot crash.
- User tidak bisa menambah pengingat jika sudah mencapai limit kuota.

## 5. Task Breakdown

### Task 1: Atomic Save ✅ (Selesai)
Update `src/services/reminder.service.js`:
- Gunakan `fs.writeFileSync` ke path sementara, lalu `fs.renameSync` ke path asli.
- Tambahkan `try-catch` di sekeliling proses save dengan backup jika gagal.

**Implementasi**:
- Ditambahkan fungsi `atomicWriteSync(filePath, content)` helper.
- `saveReminders` dan `saveUserSettings` sekarang menggunakan atomic write.
- Backup `.bak` dibuat sebelum overwrite, dihapus setelah berhasil.
- Jika gagal, temp file dibersihkan dan restore dari backup dicoba.
- Error di-log dan re-thrown agar caller tahu.

**Verifikasi**:
- Module loads → ✅ Passed
- Normal write → ✅ Passed
- No .tmp/.bak leftover → ✅ Passed
- Overwrite → ✅ Passed
- Error path cleanup → ✅ Passed

### Task 2: Quota Enforcement ✅ (Selesai)
Update `src/services/reminder.service.js`:
- Di fungsi `addReminder`, cek jumlah pengingat aktif user tersebut.
- Jika >= `config.reminder.maxPerUser` (tambah ke config), return error/throw.

**Implementasi**:
- Menambahkan `reminder.maxPerUser` (default 20) di `src/config/bot.config.js`.
- `addReminder` sekarang menghitung pengingat aktif pengguna sebelum membuat yang baru.
- Jika limit tercapai, throw error dengan pesan yang membantu.

**Verifikasi**:
- Test script (`test_quota.js`) dengan limit 1 → ✅ Passed.
- User ke-2 ditolak (quota block) → ✅ Passed.
- User lain tetap diizinkan → ✅ Passed.

### Task 3: Validasi Struktur Data ✅ (Selesai)
Update `loadReminders`:
- Tambahkan pengecekan jika file JSON korup (kosong/bukan array), kembalikan `[]` dan log warning, alih-alih crash.

**Implementasi**:
- Modifikasi `loadReminders` untuk menangani string kosong dan memastikan hasilnya adalah array.
- Log peringatan (`logger.warn`) digunakan alih-alih log error saat file bermasalah.

**Verifikasi**:
- File kosong/non-array dibaca dengan aman → ✅ Passed.
- Tidak terjadi crash pada pembacaan file korup → ✅ Passed.

## 6. Catatan Eksekusi LLM (Instruksi)
- Gunakan `fs-extra` jika ingin lebih praktis (proyek sudah memakainya).
- Pastikan `id` unik tetap terjaga.

## 7. Risiko & Rollback
- **Risiko**: Permission error saat rename file di beberapa environment Docker.
- **Rollback**: Kembalikan ke penulisan langsung (`writeFileSync`).
