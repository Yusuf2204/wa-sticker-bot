# PLAN-010: Dependency & Deployment Hygiene (Optional)

- **ID**: PLAN-009
- **Prioritas**: 🔵 NEUTRAL (Optional)
- **Status**: DRAFT
- **Estimasi**: 4-6 jam
- **Dependensi**: N/A

## 1. Ringkasan
Memperbarui build process, mengoptimalkan Docker image, dan menambahkan CI/CD pipeline.

## 2. Tujuan
- Mengurangi ukuran Docker image.
- Menambahkan linting & test di CI pipeline.

## 3. Task Breakdown
- Gunakan `node:20-alpine` di Dockerfile.
- Install `yt-dlp` via `apk add` (lebih ringan).
- Tambahkan GitHub Actions workflow untuk lint & test.

## 4. Risiko
- Ketergantungan baru mungkin tidak kompatibel dengan Chromium di Alpine.

## 5. Rollback
- Kembalikan ke Dockerfile lama.