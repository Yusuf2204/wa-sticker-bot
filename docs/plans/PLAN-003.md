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

### Task 1: Atomic Save
Update `src/services/reminder.service.js`:
- Gunakan `fs.writeFileSync` ke path sementara, lalu `fs.renameSync` ke path asli.
- Tambahkan `try-catch` di sekeliling proses save dengan backup jika gagal.

### Task 2: Quota Enforcement
Update `src/services/reminder.service.js`:
- Di fungsi `addReminder`, cek jumlah pengingat aktif user tersebut.
- Jika >= `config.reminder.maxPerUser` (tambah ke config), return error/throw.

### Task 3: Validasi Struktur Data
Update `loadReminders`:
- Tambahkan pengecekan jika file JSON korup (kosong/bukan array), kembalikan `[]` dan log warning, alih-alih crash.

## 6. Catatan Eksekusi LLM (Instruksi)
- Gunakan `fs-extra` jika ingin lebih praktis (proyek sudah memakainya).
- Pastikan `id` unik tetap terjaga.

## 7. Risiko & Rollback
- **Risiko**: Permission error saat rename file di beberapa environment Docker.
- **Rollback**: Kembalikan ke penulisan langsung (`writeFileSync`).
