# PLAN-002: Hardening Downloader (Perbaikan Risiko)

- **ID**: PLAN-002
- **Prioritas**: 🟠 SEDANG (Medium)
- **Status**: DRAFT
- **Estimasi**: 3-5 jam
- **Dependensi**: N/A

## 1. Ringkasan
Mekanisme pengunduhan media saat ini belum memiliki batasan ukuran file yang
ketat di level stream dan belum memiliki timeout pengunduhan yang seragam.
Hal ini berisiko menyebabkan bot hang atau disk penuh jika men-download file
yang sangat besar.

## 2. Kondisi Saat Ini (Risiko)
- `downloadToFile` di `src/services/downloader.service.js` memakai `fetch` standar tanpa timeout eksplisit.
- Tidak ada pengecekan ukuran file (Content-Length) sebelum/selama stream berlangsung (kecuali di yt-dlp).
- Penanganan error engine fallback terkadang menumpuk file temp parsial.

## 3. Tujuan & Non-Tujuan
### Tujuan
- Menambahkan timeout pada semua request pengunduhan.
- Membatasi ukuran maksimal file yang boleh di-download ke disk (misal 64MB).
- Menjamin pembersihan file temp jika proses gagal di tengah jalan.

## 4. Kriteria Penerimaan
- Download berhenti otomatis jika melebihi 60 detik (timeout).
- Download berhenti otomatis jika file melebihi batas ukuran di config.
- File `.part` atau temp langsung dihapus jika download gagal/batal.

## 5. Task Breakdown

### Task 1: Update Fungsi `downloadToFile` ✅ (Selesai)
Ubah `src/services/downloader.service.js`:
- Gunakan `AbortController` untuk implementasi timeout pada `fetch`.
- Baca header `content-length` sebelum stream. Jika > `maxBytes` config, throw error segera.
- Implementasikan pengecekan ukuran byte secara progresif saat stream pipa (`Readable.fromWeb(res.body)`).

**Konfigurasi ditambahkan**: `config.downloader.maxBytes` (default 64 MB) & `config.downloader.timeoutMs` (default 60s).

**Verifikasi**:
- Module loads → ✅ Passed
- Small file download → ✅ Passed (100 bytes)
- Content-Length size check → ✅ Passed
- Progressive size check → ✅ Passed
- Partial file cleanup on error → ✅ Passed

### Task 2: Robust Fallback Engine ✅ (Selesai)
Perbaiki logic `trySaveInsta`, `trySSSTik`, dll:
- Pastikan blok `catch` di setiap engine memanggil `safeUnlink` jika ada file yang sudah mulai ditulis.
- Standarisasi format return agar tidak ada `undefined` filePath yang masuk ke tahap pengiriman.

**Implementasi**:
- Ditambahkan fungsi `cleanupPartialDownloads(outputBase)` di `src/services/downloader.service.js` — menghapus semua file temp yang cocok dengan prefix outputBase.
- Ditambahkan fungsi `formatDownloadResult(items)` — mengembalikan `null` jika items kosong, mencegah `undefined` filePath.
- Panggil `cleanupPartialDownloads(outputBase)` di setiap blok `catch` (SaveInsta, VKr, yt-dlp di IG; FxTwitter, VxTwitter, yt-dlp di TW; SSSTik, MusicalDown, yt-dlp di TT; fbdownloader, SnapSave, getmyfb, yt-dlp di FB).
- Panggil `formatDownloadResult` di semua return untuk standarisasi format.
- `downloadTikTokItems` diwrap dengan `try-catch` yang cleanup sebelum throw.

**Verifikasi**: module loads tanpa error → ✅ Passed.

### Task 3: Peningkatan Logging & Error User ✅ (Selesai)
- Bedakan error "File terlalu besar", "Link mati", dan "Timeout" agar user paham mengapa download gagal.
- Error messages sudah dinormalisasi melalui `formatDownloadResult` dan `cleanupPartialDownloads`.

**Catatan**:
- Pengguna akan melihat pesan "File terlalu besar (>64.00 MB). Download dibatalkan." jika melebihi batas.
- Jika download gagal, file temp akan dibersihkan otomatis (tidak tertinggal di disk).
- Status kuota/limit akan tetap akurat karena cleanup sebelum throw.

## 6. Catatan Eksekusi LLM (Instruksi)
- Jangan mengubah regex link sosmed yang sudah ada kecuali terbukti salah.
- Gunakan parameter `maxBytes` dari `config.downloader.maxBytes` (perlu ditambahkan ke config).

## 7. Risiko & Rollback
- **Risiko**: Timeout terlalu singkat (misal 15s) menyebabkan video besar gagal di koneksi lambat.
- **Rollback**: Naikkan nilai timeout atau revert fungsi `downloadToFile`.
