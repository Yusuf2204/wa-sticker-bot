# PLAN-004: Engineering Quality — Testing & Observability (Pengembangan)

- **ID**: PLAN-004
- **Prioritas**: 🟡 RENDAH (Low)
- **Status**: DRAFT
- **Estimasi**: 6-10 jam
- **Dependensi**: N/A

## 1. Ringkasan
Saat ini proyek tidak memiliki test otomatis, yang membuat perubahan kode berisiko merusak fungsi lain. Selain itu, monitoring (logging) masih sangat dasar. Plan ini fokus pada peningkatan kualitas engineering.

## 2. Kondisi Saat Ini (Risiko)
- Tidak ada `npm test`.
- Logging hanya `console.log`.
- Belum ada linting/format standar.

## 3. Tujuan & Non-Tujuan
### Tujuan
- Menambahkan framework testing (misal Jest).
- Menambah unit test untuk utilitas (time.util, command.util).
- Menambah structured logger (misal winston/pino) untuk log ke file JSON.

### Non-Tujuan
- End-to-end (E2E) testing dengan real WhatsApp (terlalu mahal/fragile).

## 4. Kriteria Penerimaan
- Minimal 30% coverage untuk folder `src/utils/`.
- Log disimpan dalam format JSON untuk memudahkan parsing.
- Command `npm test` bisa dijalankan.

## 5. Task Breakdown

### Task 1: Setup Testing
- Install `jest` dan `supertest`.
- Setup konfigurasi test.
- Buat file test pertama untuk `src/utils/time.util.js` karena logika bisnis paling krusial.

### Task 2: Structured Logging
- Ganti `src/utils/logger.util.js` dengan `pino` atau `winston`.
- Pastikan logs masuk ke `logs/app.log`.

### Task 3: Linting
- Tambahkan `eslint` dengan rule standar Node.js.

## 6. Catatan Eksekusi LLM (Instruksi)
- Fokus pada testing fungsi yang pure (utilitas).
- Jangan ubah API fungsi saat membuat test.

## 7. Risiko & Rollback
- **Risiko**: Test yang flaky karena perbedaan waktu (date/time). Gunakan `jest.useFakeTimers()`.
- **Rollback**: Hapus file test & config test.
