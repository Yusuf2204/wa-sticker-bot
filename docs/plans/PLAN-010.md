# PLAN-010: Code Quality & Lint Remediation

- **ID**: PLAN-010
- **Prioritas**: 🟡 SEDANG
- **Status**: ✅ SELESAI
- **Estimasi**: 4-8 jam
- **Dependensi**: PLAN-004, PLAN-008, PLAN-009

## 1. Ringkasan
Audit lint (`npm run lint`) saat ini melaporkan **76 problems (26 errors, 50 warnings)**. PLAN-010 bertujuan merapikan kualitas kode dengan memperbaiki error lint yang berpotensi bug, lalu mereduksi warning secara aman tanpa mengubah perilaku runtime.

## 2. Kondisi Saat Ini (Audit)

### Ringkasan lint
- **Total**: 76 problems
- **Errors**: 26
- **Warnings**: 50
- Sumber: `npm run lint` (ESLint)

### Sebaran masalah utama

| Kategori | Rule | Jumlah (perkiraan) | Dampak | Pendekatan |
|---|---:|---:|---|---|
| Bug/ketidakjelasan runtime | `no-undef` | 6 | Tinggi - simbol tidak terdefinisi (`uuidv4`, `vm`) | Tambah import/require yang benar atau gunakan API yang sudah ada |
| Error handling | `preserve-caught-error` | 5 | Sedang - hilang konteks penyebab error | Bungkus ulang error dengan `cause` saat rethrow |
| Dead/menyesatkan assignment | `no-useless-assignment` | 13 | Sedang - kode membingungkan, potensi logic bug | Hapus assignment tak terpakai atau gunakan nilainya dengan benar |
| Escape tidak perlu | `no-useless-escape` | 1 | Rendah | Perbaiki regex/string escape |
| Variabel/argumen tidak terpakai | `no-unused-vars` | 51 | Rendah-Sedang - noise, potensi kode mati | Hapus, rename ke `_`, atau gunakan bila memang perlu |

### File terdampak (dari audit)
- `src/services/downloaders/base.service.js` - unused vars, unused catch params, `preserve-caught-error`
- `src/services/downloaders/facebook.service.js` - `vm`/`uuidv4` no-undef, useless assignment, preserve-caught-error
- `src/services/downloaders/instagram.service.js` - unused vars, useless assignment
- `src/services/downloaders/tiktok.service.js` - `uuidv4` no-undef, useless assignment
- `src/services/downloaders/twitter.service.js` - `uuidv4` no-undef, useless assignment
- `src/services/reminder.service.js` - useless assignment `greeting`
- `src/commands/{ig,tw,tt,fb}.js` - unused `client`, unused catch args, escape issue
- `src/handlers/message.handler.js` - unused catch args `_`
- `src/client/whatsapp.js` - unused catch args
- `src/app.js` - unused arg
- `src/utils/{cleanup,patch,user}.util.js` - unused catch args
- `src/services/accessControl.service.js` - unused catch arg
- `src/data/repositories/reminder.repository.js` - unused catch args

## 3. Tujuan & Non-Tujuan

### Tujuan
- Menghilangkan **seluruh 26 lint errors**.
- Mereduksi warning secara signifikan, prioritaskan warning yang menandakan kode mati/bug.
- Menjaga perilaku runtime tetap sama (no behavior change kecuali bugfix jelas).
- `npm test` tetap lulus setelah setiap batch perbaikan.

### Non-Tujuan
- Refactor arsitektur besar.
- Mengubah format/logika bisnis fitur.
- Menambahkan fitur baru.

## 4. Pendekatan Penyelesaian

### Prinsip
1. **Error-first**: perbaiki `no-undef`, `preserve-caught-error`, `no-useless-assignment`, `no-useless-escape` terlebih dahulu.
2. **Small batches**: perbaiki per kelompok file/rule, verifikasi dengan lint + test tiap batch.
3. **No silent suppression**: hindari `eslint-disable` kecuali benar-benar tidak bisa diperbaiki aman; jika dipakai, harus ada alasan jelas.
4. **Behavior-preserving**: untuk `no-unused-vars`, hapus hanya jika benar-benar tidak dipakai; jangan hapus variabel yang punya efek samping.

### Strategi per rule

- **`no-undef` (`uuidv4`, `vm`)**: 
  - Periksa penggunaan sebenarnya. `uuidv4` kemungkinan harus `const { v4: uuidv4 } = require('uuid');` atau gunakan util yang sudah ada.
  - `vm` di `facebook.service.js` jika tidak digunakan/berbahaya, hapus; jika diperlukan, import `node:vm`.
  - Pastikan perbaikan tidak mengubah flow download.

- **`preserve-caught-error`**:
  - Saat `catch (err) { throw new Error('...') }`, ubah menjadi `throw new Error('...', { cause: err })` atau sertakan `err` sebagai cause.
  - Pastikan pesan tetap informatif.

- **`no-useless-assignment`**:
  - Audit apakah nilai seharusnya dipakai (mis. `lastError` untuk throw/log). Jika perlu, gunakan; jika tidak, hapus assignment.
  - Khusus downloader: pastikan error terakhir tetap dipropagasi dengan benar.

- **`no-unused-vars`**:
  - Argumen fungsi yang tidak dipakai tapi diperlukan oleh signature: rename ke `_client`, `_args`, `_err`, dll sesuai konvensi yang sudah ada.
  - Import/variabel lokal benar-benar mati: hapus.
  - Catch kosong `catch (_) {}` sudah dipakai di beberapa tempat; sesuaikan dengan aturan ESLint repo.

## 5. Task Breakdown (Rencana)

### Task 1 - Baseline & klasifikasi
- ✅ **Selesai**: Jalankan `npm run lint` dan simpan baseline (`docs/audit/lint-baseline.md`).
- ✅ **Selesai**: Kelompokkan errors vs warnings per file.
- ✅ **Selesai**: Identifikasi error yang berisiko bug nyata (`no-undef`, downloader `lastError`).

### Task 2 - Perbaiki lint errors
- ✅ **Selesai**: Fix `no-undef` di downloader (`uuidv4`, `vm`).
- ✅ **Selesai**: Fix `preserve-caught-error` dengan `{ cause: err }`.
- ✅ **Selesai**: Fix `no-useless-assignment` (terutama `lastError`/`downloadedItems`/`greeting`).
- ✅ **Selesai**: Fix `no-useless-escape`.
- ✅ **Selesai**: Verifikasi: `npm run lint` error = 0 (0 warnings), `npm test` pass (23/23).

### Task 3 - Reduksi warning prioritas
- ✅ **Selesai**: Bersihkan unused imports/vars yang jelas mati.
- ✅ **Selesai**: Normalisasi unused args/catch params (`_err`, `_` sesuai rule).
- ✅ **Selesai**: Hindari perubahan perilaku.
- ✅ **Selesai**: Verifikasi: lint warnings turun signifikan, `npm test` pass.

### Task 4 - Guardrail
- ✅ **Selesai**: CI (`.github/workflows/ci.yml`) sudah menjalankan `npm run lint` dan `npm test` pada push/PR ke `development` dan `main`.
- (Opsional, tidak dikerjakan) Pertimbangkan menaikkan strictness bertahap, tapi jangan di task ini kecuali diminta.

## 6. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Fix `no-undef` salah import/usage | Download/reminder rusak | Cek pemakaian simbol, jalankan test, smoke-check module require |
| `preserve-caught-error` mengubah tipe/pesan error | Handling error upstream berubah | Pertahankan pesan, tambahkan `cause`, verifikasi test |
| Menghapus assignment `lastError` yang sebenarnya dibutuhkan | Error asli hilang | Trace alur sebelum hapus; pastikan error dilempar/log |
| Perubahan massal no-unused-vars | Regresi subtle | Batch kecil, lint+test tiap batch |

## 7. Definisi of Done
- `npm run lint` menghasilkan **0 errors**.
- Warning berkurang jelas dari baseline 50 (target disepakati saat eksekusi).
- `npm test` lulus.
- Tidak ada perubahan perilaku fungsional yang tidak disengaja.
- Perubahan didokumentasikan ringkas di plan/changelog saat selesai.