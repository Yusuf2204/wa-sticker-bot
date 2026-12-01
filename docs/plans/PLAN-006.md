# PLAN-006: Architectural Refactor (Pengembangan)

- **ID**: PLAN-006
- **Prioritas**: 🔵 NEUTRAL (Low/Medium)
- **Status**: DRAFT
- **Estimasi**: 8-12 jam
- **Dependensi**: PLAN-002, PLAN-003

## 1. Ringkasan
File `src/services/downloader.service.js` mencapai >1000 baris dan menyatukan 4 platform downloader (IG, Twitter, TikTok, Facebook) dengan banyak engine scrapers internal/eksternal. Refactoring ke dalam modul terpisah akan memudahkan maintenance.

## 2. Kondisi Saat Ini
- `downloader.service.js` 1462 baris, bertingkat berliku.
- Semua engine (FxTwitter, SSSTik, MusicalDown, dsb) berada di satu namespace.

## 3. Tujuan & Non-Tujuan
### Tujuan
- Pisahkan tiap platform ke file terpisah.
- Tambahkan interface/abstract base class untuk downloader.
- Dokumentasikan alur fallback engine dengan diagram flow. ✅ (Task 3 selesai)

### Non-Tujuan
- Ganti arsitektur ke framework (Express, NestJS, dsb).

## 4. Kriteria Penerimaan
- Setiap platform punya file `src/services/downloaders/{platformName}.js`.
- File utama `downloader.service.js` hanya export fungsi `downloadInstagram`, `downloadTwitter`, dsb yang memanggil modul terpisah.
- Semua test/lint tetap lulus.
- Dokumentasi alur fallback engine tersedia di `docs/downloader-fallback-flow.md`.

## 5. Task Breakdown

### Task 1: Struktur Direktori Baru
Buat folder `src/services/downloaders/` dan pindahkan:
- `instagram.service.js`
- `twitter.service.js`
- `tiktok.service.js`
- `facebook.service.js`
- `base.service.js` (utility bersama: downloadToFile, file validation, dll)

### Task 2: Ekstrak Kode ✅ (Selesai)
- Setiap file service menggunakan utility dari `base.service.js`.
- Export fungsi utama ke `src/services/downloader.service.js` untuk backward compatibility.

### Task 3: Dokumentasi Alur Fallback Engine ✅ (Selesai)
- Dokumentasikan alur fallback engine (per platform) dengan diagram flow (Mermaid).
- Dokumentasi disimpan di `docs/downloader-fallback-flow.md`.
- Setiap platform memiliki daftar engine, urutan fallback, dan catatan khusus (isUserError, cleanup partial).

**Implementasi**:
- `docs/downloader-fallback-flow.md`: Dokumen berisi diagram Mermaid per platform (IG, Twitter, TikTok, Facebook) dan utilitas bersama.

**Verifikasi**:
- File dokumentasi ada dan dapat dibaca ✅
- Diagram valid (Mermaid syntax) ✅
- Semua platform tercakup (IG, Twitter, TikTok, Facebook) ✅

## 6. Catatan Eksekusi LLM (Instruksi)
- Jaga bahwa semua import path tetap valid.
- Simpan utility lama di tempatnya dulu, cukup rename file.

## 7. Risiko & Rollback
- **Risiko**: Import path rusak menyebabkan error runtime.
- **Rollback**: Kembalikan folder struktur lama, delete folder baru.
