# PLAN-007: Feature Development Roadmap (Pengembangan Produk)

- **ID**: PLAN-007
- **Prioritas**: 🟠 SEDANG
- **Status**: ✅ SELESAI (WhatsApp-first Admin Stats)
- **Estimasi**: 4-6 jam
- **Dependensi**: PLAN-004, PLAN-006

## 1. Ringkasan
Roadmap ini mencakup fitur-fitur baru yang akan dikembangkan setelah stabilisasi kode dasar dan infrastruktur. 

Berdasarkan revisi terbaru, alih-alih menggunakan web server terpisah (Admin Dashboard berbasis web), pemantauan statistik dan kontrol bot akan dilakukan **sepenuhnya melalui chat WhatsApp (Admin Command `!stats`)**. Fitur lain (YouTube Downloader, Threads Downloader, Recurring Reminders, Delivery Receipts, Sticker Pack Management, Discord Notification, Per-user Quota) tetap dihapus dari scope.

## 2. Kategori Fitur

### 2.1 Fitur Admin & Kontrol (WhatsApp-based)
- **Admin Command `!stats`**: Perintah khusus admin di chat WhatsApp untuk melihat ringkasan statistik penggunaan (total download per platform, jumlah reminder aktif, jumlah user terdaftar).

## 3. Prioritas Fitur
| Prioritas | Fitur | Estimasi |
| :--- | :--- | :--- |
| 🟠 Sedang | Admin Command `!stats` | 4-6 jam |

## 4. Tujuan & Non-Tujuan
### Tujuan
- Memberikan wawasan statistik penggunaan bot secara cepat langsung via chat WhatsApp kepada admin.
- Menghindari overhead pemeliharaan server web terpisah (Express/EJS).

### Non-Tujuan
- Membuat antarmuka web / web dashboard.
- Menambahkan downloader platform baru (YouTube, Threads, dll).
- Menambahkan fitur di luar scope admin command statistik.

## 5. Task Breakdown (Selesai)

### Admin Command `!stats` ✅
- **5.1 Service Statistik (`src/services/admin.service.js`)** ✅
  - Fungsi `getStats()` membaca jumlah file di `temp/` per platform (ig/tw/tt/fb), total reminder aktif dari `data/reminders.json`, dan jumlah user dari `data/user_settings.json`.
- **5.2 Command Handler (`src/commands/admin.js`)** ✅
  - Command `!stats` memanggil `admin.service.getStats()`.
  - Validasi akses dengan `accessControlService.isAdmin(userId)`; non-admin ditolak.
  - Output diformat sebagai pesan WhatsApp markdown.
- **5.3 Pendaftaran Command (`src/handlers/message.handler.js`)** ✅
  - Command `!stats` dan alias `!admin` terdaftar di `COMMANDS`.
  - `README.md` dan `src/commands/help.js` diperbarui untuk dokumentasi command.

## 6. Risiko & Rollback
- **Risiko**: Spam command oleh admin jika terlalu sering.
- **Rollback**: Hapus command file dan batalkan registrasi.

## 7. Definisi of Done
- Admin dapat mengetik `!stats` di WhatsApp dan menerima ringkasan statistik.
- User non-admin ditolak atau diabaikan saat mengakses command tersebut.
- Dokumentasi command tersedia di `README.md`.