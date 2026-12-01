# 📚 Dokumentasi Proyek — wa-sticker-bot

Folder ini berisi **plan pengembangan & perbaikan risiko** untuk project
**WA Sticker & Social Media Downloader Bot**.

## Struktur

```text
docs/
├── README.md                     # Indeks & panduan kerja plan ini
└── plans/
    ├── PLAN-007.md               # Feature Development Roadmap
    ├── PLAN-008.md               # (lihat isi file)
    ├── PLAN-009.md               # (lihat isi file)
    ├── PLAN-010.md               # (lihat isi file)
    └── PLAN-011.md               # (lihat isi file)
```

> PLAN-001 s/d PLAN-006 telah selesai dikerjakan dan dihapus dari folder plans.
> Hasil pengerjaan dicatat di CHANGELOG.md.

## Membaca Plan

Setiap file plan mengikuti template standar agar mudah dipahami dan dikerjakan
oleh model AI (LLM):

1. **Header**: ID, judul, prioritas, status, estimasi.
2. **Ringkasan**: satu paragraf konteks.
3. **Kondisi Saat Ini**: temuan audit / fakta kode.
4. **Tujuan & Non-Tujuan**: batas pekerjaan.
5. **Kriteria Penerimaan**: definisi "selesai".
6. **Task Breakdown**: langkah kecil, atomic, dengan path file.
7. **Catatan Eksekusi LLM**: aturan pengerjaan untuk AI agent.
8. **Risiko & Rollback**: area berisiko / cara rollback.

## Prioritas & Status

| Plan | Judul | Prioritas | Status |
| :--- | :--- | :--- | :--- |
| ~~[PLAN-001](./plans/PLAN-001.md)~~ | Security & Access Control | 🔴 Tinggi | ✅ SELESAI |
| ~~[PLAN-002](./plans/PLAN-002.md)~~ | Hardening Downloader | 🟠 Sedang | ✅ SELESAI |
| ~~[PLAN-003.md)~~ | Reliability Reminder Storage | 🟠 Sedang | ✅ SELESAI |
| ~~[PLAN-004](./plans/PLAN-004.md)~~ | Engineering Quality (Testing & Observability) | 🟡 Rendah | ✅ SELESAI |
| ~~[PLAN-005](./plans/PLAN-005.md)~~ | Dependency & Deployment Hygiene | 🟡 Rendah | ✅ SELESAI |
| ~~[PLAN-001](./plans/PLAN-001.md)~~ | Security & Access Control | 🔴 Tinggi | ✅ SELESAI |
| ~~[PLAN-002](./plans/PLAN-002.md)~~ | Hardening Downloader | 🟠 Sedang | ✅ SELESAI |
| ~~[PLAN-003.md)~~ | Reliability Reminder Storage | 🟠 Sedang | ✅ SELESAI |
| ~~[PLAN-004](./plans/PLAN-004.md)~~ | Engineering Quality (Testing & Observability) | 🟡 Rendah | ✅ SELESAI |
| ~~[PLAN-005](./plans/PLAN-005.md)~~ | Dependency & Deployment Hygiene | 🟡 Rendah | ✅ SELESAI |
| ~~[PLAN-006](./plans/PLAN-006.md)~~ | ~~Architectural Refactor~~ | ~~🔵 Netral~~ | ~~DRAFT~~ |
| [PLAN-007](./plans/PLAN-007.md) | Feature Development Roadmap | 🔵 Netral | DRAFT |

## 🎯 Vibe Coding Setup: Controlled & Directed Workflow

Untuk menjaga agar pengerjaan tetap **terkontrol dan terarah** (terutama saat menggunakan AI agent/LLM), ikuti workflow berikut:

### 1. Aturan Dasar (Golden Rules)
- **Plan-First**: Selalu baca plan yang sesuai di `docs/plans/` sebelum menyentuh kode.
- **One Task at a Time**: Kerjakan **satu task** pada satu waktu; jangan menggabungkan scope plan lain.
- **Verify First**: Setiap task harus punya **verifikasi sederhana** (command atau assertion).
- **Stop on Block**: Jika task tidak bisa diselesaikan dengan aman, berhenti dan laporkan blokir.

### 2. Siklus Kerja (Workflow Cycle)
1. **Read Plan**: Baca `docs/plans/PLAN-XXX.md` yang akan dikerjakan.
2. **Pick Task**: Pilih satu task dari section "Task Breakdown".
3. **Implement**: Tulis kode sesuai task (jangan tambah fitur di luar task).
4. **Verify**: Jalankan verifikasi (test, lint, atau manual check).
5. **Update Plan**: Tandai task sebagai selesai (ceklist `[x]`).
6. **Commit**: Commit perubahan dengan pesan yang jelas.
7. **Repeat**: Lanjut ke task berikutnya.

### 3. Prompt Template untuk AI Agent
Gunakan template ini saat memberi instruksi ke AI:

```
Kamu adalah AI agent yang bekerja pada project wa-sticker-bot.
Tugasmu: Kerjakan Task [N] dari PLAN-[XXX] di docs/plans/PLAN-[XXX].md.

Aturan:
1. Baca plan terlebih dahulu.
2. Kerjakan HANYA task [N].
3. Jangan ubah file di luar scope task.
4. Verifikasi dengan: [command].
5. Jika gagal, laporkan blokir.

File yang boleh diubah: [list file].
```

### 4. Checkpoint & Review
- Setiap 3-4 task, lakukan review manual terhadap perubahan.
- Jika ada bug/regression, rollback ke commit sebelumnya.
- Update `docs/plans/PLAN-XXX.md` status setelah plan selesai.

### 5. Anti-Pattern (Jangan Dilakukan)
- ❌ "Vibe coding" tanpa baca plan.
- ❌ Menggabungkan beberapa task dalam satu prompt.
- ❌ Mengubah desain/arsitektur di luar plan.
- ❌ Menambah dependensi baru tanpa diskusi.

## Catatan Umum

- Semua nama file, path, dan konfigurasi merujuk pada state repo saat audit
  dilakukan (Des 2026). Sesuaikan saat eksekusi jika repo berubah.
- Bahasa penulisan plan: Bahasa Indonesia, kode & UI tetap bahasa Inggris/Id.
- Hapus plans yang sudah dipastikan selesai, tulis hasil yang telah dikerjakan pada CHANGELOG.md
