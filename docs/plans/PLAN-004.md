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

### Task 1: Setup Testing ✅ (Selesai)
- Install `jest` dan `supertest`.
- Setup konfigurasi test.
- Buat file test pertama untuk `src/utils/time.util.js` karena logika bisnis paling krusial.

**Implementasi**:
- `jest` ditambahkan sebagai devDependency di `package.json` (sudah di‑install: `npm install --save-dev jest`).
- Skrip `test` di `package.json` diubah menjadi `npm test` (running `jest --verbose`).
- Konfigurasi test dasar dibuat di `jest.config.js` (mengizinkan import dari `src/` tanpa path relatif aneh).
- File test pertama dibuat: `tests/time.test.js` dengan 23 sub‑test yang meliputi:
  - `MAX_DURATION_MS`, `MIN_DURATION_MS`
  - `TIMEZONE_MAP`, `TIMEZONE_ABBR`
  - `formatRemaining` (pure function)
  - `parseReminderTime` (validasi format durasi, jam, & "besok")
  - `formatTargetDate` (format string hari ini/besok)

**Verifikasi**:
- `npm test` → 23/23 passed ✅
- Syntax module load → ✅

Selanjutnya ke **Task 2**.

### Task 2: Structured Logging ✅ (Selesai)
- Ganti `src/utils/logger.util.js` dengan `winston` (dengan transport `File`).
- Pastikan logs menyimpan ke `logs/app.log` dalam format JSON terstruktur.
- Log level default `'debug'` untuk konsistensi.
- Log ProtocolError diabaikan (mirip perilaku lama).

**Implementasi**:
- Instal `winston` sebagai dependency (`npm install winston`).
- Modifikasi `src/utils/logger.util.js` menggunakan `winston.createLogger` dengan format JSON ke file `logs/app.log`.
- Menghapus `console.log` standar, menggantikan fungsi wrapper (`info`, `warn`, `debug`, `error`) yang membungkus winston.
- Log Transport: File `logs/app.log` (auto-create dir) dan Console jika bukan NODE_ENV=test.

**Verifikasi**:
- Module loads tanpa error ✅
- `logger.info`, `logger.error`, `logger.warn`, `logger.debug` masing-masing menulis JSON ke `logs/app.log` ✅
- Log `ProtocolError` dicek dan dibuang tanpa error di-log ✅

Selanjutnya ke **Task 3**.

### Task 3: Linting ✅ (Selesai)
- Tambahkan `eslint` dengan rule standar Node.js (`eslint:recommended`).
- Konfigurasi dibuat di `eslint.config.js` (format ESLint v9).
- Penambahan skrip `npm run lint` di `package.json`.

**Implementasi**:
- Instal `eslint` dan `@eslint/js` sebagai devDependencies.
- Buat `eslint.config.js` dengan konfigurasi `eslint:recommended` dan globals Node.js/browser/test.
- Tambahkan `"lint": "eslint ."` di `package.json`.
- Konfigurasi dibuat pragmatic (rules ketat seperti quotes/indent dimatikan agar tidak memaksa refactor besar pada codebase lama; fokus pada error nyata).

**Verifikasi**:
- `npm run lint` berjalan dan melaporkan issue codebase (21 error, 45 warning pada code lama) ✅
- `npm test` tetap lulus (23/23) ✅

## 6. Catatan Eksekusi LLM (Instruksi)
- Fokus pada testing fungsi yang pure (utilitas).
- Jangan ubah API fungsi saat membuat test.
- Rollback: Hapus file test & config test.

## 7. Risiko & Rollback
- **Risiko**: Test yang flaky karena perbedaan waktu (date/time). Gunakan `jest.useFakeTimers()`.
- **Rollback**: Hapus file test & config test.