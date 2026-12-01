# PLAN-007: Feature Development Roadmap (Pengembangan Produk)

- **ID**: PLAN-007
- **Prioritas**: 🔵 NEUTRAL (Roadmap)
- **Status**: DRAFT
- **Estimasi**: 12-24 jam (berkelanjutan)
- **Dependensi**: PLAN-004, PLAN-006

## 1. Ringkasan
Roadmap ini mencakup fitur-fitur baru yang akan dikembangkan setelah stabilisasi kode dasar dan infrastruktur. Fitur-fitur ini meningkatkan keterlibatan pengguna, memperluas ekosistem bot, dan meningkatkan nilai jual.

## 2. Kategori Fitur

### 2.1 Fitur Penggunaan
- **Recurring Reminders**: `!remind repeat 6h` (ulang tiap 6 jam).
- **Delivery Receipts**: notifikasi ketika media sudah terkirim ke chat.
- **Sticker Pack Management**: `!sticker pack create`, `!sticker pack list`.

### 2.2 Ekosistem Eksternal
- **YouTube Downloader**: `!yt <url>` (mirip Instagram).
- **Threads Downloader**: `!threads <url>` (mirip Twitter/X).
- **Discord Notification**: kirim notifikasi ke grup Discord.

### 2.3 Admin & Kontrol
- **Admin Dashboard**: halaman web untuk melihat statistik penggunaan.
- **Per-user Quota**: batas total download per user per bulan.

## 3. Prioritas Fitur
| Prioritas | Fitur | Estimasi |
| :--- | :--- | :--- |
| 🔴 Tinggi | Recurring Reminders | 4 jam |
| 🟠 Sedang | Admin Dashboard | 8-10 jam |
| 🟢 Rendah | YouTube Downloader | 6-8 jam |

## 3. Tujuan & Non-Tujuan
### Tujuan
- Tingkatkan penggunaan bot oleh komunitas.
- Perluas ekosistem media sosial yang didukung.

### Non-Tujuan
- Mengganti arsitektur utama (misal: tidak pakai whatsapp-web.js).

## 3. Task Breakdown (Berikut Kategori)

### 2.1 Fitur Penggunaan
- **2.1.1 Recurring Reminders**
  - Tambahkan subcommand `!remind repeat <duration> <pesan>`.
  - Simpan timer dengan ID unik dan log ke database.
  - Uji dengan skrip test (mock client).

- **2.1.2 Delivery Receipts**
  - Tambahkan parameter `confirm` pada `!remind`.
  - Kirim pesan otomatis ketika reminder terkirim: `✅ Pesan terkirim ke @user`.

### 2.2 Ekosistem Eksternal
- **2.2.1 YouTube Downloader**
  - Tambah command `!yt` dengan regex `https?:\/\/(?:www\.)?youtube\.com\/(?:watch\?v=|shorts\/|embed\/)([^?&]+)`.
  - Gunakan `yt-dlp` (sudah ada) dengan template output.

- **2.2.2 Threads Downloader**
  - Tambah command `!threads` dengan regex `https?:\/\/(?:www\.)?threads\.app\/(?:[a-zA-Z0-9_]+\/)?([a-zA-Z0-9_-]+)`.
  - Gunakan engine yang sama dengan Twitter/X.

### 2.3 Admin & Kontrol
- **2.3.1 Admin Dashboard**
  - Buat route `/admin` yang menampilkan statistik penggunaan (jumlah download, stiker, reminder).
  - Gunakan `express` atau `fastify` dengan template sederhana (EJS/HTML).

- **2.3.2 Per-user Quota**
  - Tambahkan limit total download per user per bulan (misal 1000 MB).
  - Simpan statistik di `user_settings.json` atau database.

## 3. Risiko & Rollback
- **Risiko**: Fitur baru menambah load pada server dan mungkin menimbulkan crash pada jumlah user tinggi.
- **Rollback**: Hapus modul baru, aktifkan kembali kode lama di config.

## 4. Definisi of Done
- Fitur terintegrasi dengan UI/UX yang jelas.
- Unit test minimal 70% coverage untuk modul baru.
- Dokumentasi API dan cara pakai di README.