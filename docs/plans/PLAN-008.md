# PLAN-008: Architecture Refactor (Alternatif) — Optional

- **ID**: PLAN-008
- **Prioritas**: 🔵 NEUTRAL (Optional)
- **Status**: DRAFT
- **Estimasi**: 12-16 jam
- **Dependensi**: PLAN-006

## 1. Ringkasan
Meskipun PLAN-006 sudah mengakomodasi modul terpisah, PLAN-008 menawarkan alternatif arsitektur yang lebih bersih:
- Menggunakan **Clean Architecture** dengan `interactor` dan `presenter`.
- Memisahkan **domain layer**, **data layer**, dan **delivery layer**.

## 2. Tujuan
- Memudahkan testing dengan mock domain layer.
- Mempermudah integrasi dengan database lain di masa depan (PostgreSQL, Redis).

## 3. Task Breakdown
- Buat `domain/` folder dengan model `Reminder`, `Sticker`, `Download`.
- Buat `data/` folder dengan `repository` (interface + implementasi JSON).
- Refactor `services/` menjadi `presenter` yang memanggil domain + data.

## 4. Risiko
- Terlalu kompleks untuk tim kecil.
- Risiko breakage tinggi jika tidak diuji secara menyeluruh.

## 5. Catatan
Jika tim memiliki kapasitas, pilih PLAN-008. Jika tidak, pilih PLAN-006.