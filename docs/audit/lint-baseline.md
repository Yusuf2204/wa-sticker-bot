# Lint Baseline Audit (Task 1: Baseline & klasifikasi)

**Tanggal Audit**: $(date)

**Total problems**: 76 (26 errors, 50 warnings)

## Kategori masalah (per rule)

| Rule | Count | Severity |
|---|---|---|
| no-unused-vars | 50 | warning |
| no-useless-assignment | 16 | error |
| no-undef | 5 | error |
| preserve-caught-error | 4 | error |
| no-useless-escape | 1 | error |

## File terdampak per kategori

### no-undef (5 errors)
| File | Line | Simbol |
|---|---|---|
| src/services/downloaders/facebook.service.js | 118-119 | vm (tidak diimpor) |
| src/services/downloaders/facebook.service.js | 226 | uuidv4 (tidak diimpor) |
| src/services/downloaders/tiktok.service.js | 337 | uuidv4 (tidak diimpor) |
| src/services/downloaders/twitter.service.js | 199 | uuidv4 (tidak diimpor) |

### preserve-caught-error (4 errors)
| File | Line | Catatan |
|---|---|---|
| src/services/downloaders/base.service.js | 50, 108, 306 | `catch (err) { throw new Error(...) }` tanpa cause |
| src/services/downloaders/facebook.service.js | 121 | `catch (err) { throw new Error(...) }` tanpa cause |

### no-useless-assignment (16 errors)
| File | Line | Variable |
|---|---|---|
| src/services/downloaders/facebook.service.js | 231, 259, 289, 319 | lastError |
| src/services/downloaders/instagram.service.js | 196, 197, 217, 239 | lastError, downloadedItems |
| src/services/downloaders/tiktok.service.js | 340, 349, 360 | lastError |
| src/services/downloaders/twitter.service.js | 202, 230, 261 | lastError |
| src/services/reminder.service.js | 26, 96 | greeting |

### no-unused-vars (50 warnings)
Argumen/catch-parameter tidak pakai, bisa di-underscore-kan dengan pattern `_` atau namai sesuai convention.

### no-useless-escape (1 error)
| File | Line | Penjelasan |
|---|---|---|
| src/commands/ig.js | 7:96 | Escape `\` pada string tidak perlu |

---
*Catatan: File baseline ini dibuat setelah Task 1 selesai. Langkah selanjutnya: perbaiki lint errors (Task 2).*
