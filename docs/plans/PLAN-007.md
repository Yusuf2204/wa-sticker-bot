# PLAN-007: Feature Development Roadmap (Pengembangan Produk)

- **ID**: PLAN-007
- **Prioritas**: 🟠 SEDANG
- **Status**: REVISI
- **Estimasi**: 8-10 jam
- **Dependensi**: PLAN-004, PLAN-006

## 1. Ringkasan
Roadmap ini mencakup fitur-fitur baru yang akan dikembangkan setelah stabilisasi kode dasar dan infrastruktur. Fitur-fitur ini meningkatkan keterlibatan pengguna dan nilai jual bot.

Berdasarkan revisi terbaru, fokus utama saat ini adalah **Admin Dashboard** sebagai alat pemantauan dan kontrol penggunaan bot. Fitur-fitur lainnya (YouTube Downloader, Threads Downloader, Recurring Reminders, Delivery Receipts, Sticker Pack Management, Discord Notification, Per-user Quota) **dihapus dari scope** hingga ditentukan kembali.

## 2. Kategori Fitur

### 2.1 Fitur Admin & Kontrol
- **Admin Dashboard**: halaman web untuk melihat statistik penggunaan (jumlah download, stiker, reminder).

## 3. Prioritas Fitur
| Prioritas | Fitur | Estimasi |
| :--- | :--- | :--- |
| 🟠 Sedang | Admin Dashboard | 8-10 jam |

## 4. Tujuan & Non-Tujuan
### Tujuan
- Memberikan wawasan statistik penggunaan bot kepada admin/pemilik.
- Memantau aktivitas download dan reminder melalui antarmuka web.

### Non-Tujuan
- Mengganti arsitektur utama (misal: tidak pakai whatsapp-web.js).
- Menambahkan downloader platform baru (YouTube, Threads, dll).
- Menambahkan fitur reminder berulang, delivery receipts, pack stiker, notifikasi Discord, atau kuota per user.

## 5. Task Breakdown

### Admin Dashboard
- Buat route `/admin` yang menampilkan statistik penggunaan (jumlah download, stiker, reminder).
- Gunakan `express` atau `fastify` dengan template sederhana (EJS/HTML).
- Integrasikan dengan data penggunaan yang sudah tercatat di sistem.

## 6. Risiko & Rollback
- **Risiko**: Menambah load pada server dan kompleksitas deploy.
- **Rollback**: Hapus modul dashboard, aktifkan kembali kode lama di config.

## 7. Definisi of Done
- Admin Dashboard dapat diakses dan menampilkan statistik penggunaan.
- Dokumentasi cara pakai admin dashboard di README.