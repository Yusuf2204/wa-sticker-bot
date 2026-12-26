# Alur Fallback Engine Downloader

Dokumentasi ini menjelaskan alur fallback (engine fallback) yang digunakan oleh
setiap platform downloader pada bot. Setiap platform memiliki beberapa engine
(scraper/API) yang dicoba secara berurutan; jika satu engine gagal, engine
berikutnya dicoba hingga salah satu berhasil atau semua gagal.

---

## 1. Alur Umum

```mermaid
flowchart TD
    A[Input URL] --> B{Validasi Host}
    B -- Tidak valid --> C[Throw Error: URL tidak valid]
    B -- Valid --> D[Siapkan temp dir + outputBase]
    D --> E[Coba Engine 1]
    E -- Berhasil --> F[Format Result & Return]
    E -- Gagal --> G[Cleanup partial files]
    G --> H[Coba Engine 2]
    H -- Berhasil --> F
    H -- Gagal --> I[Cleanup partial files]
    I --> J[Coba Engine 3]
    J -- Berhasil --> F
    J -- Gagal --> K[Throw Error: semua engine gagal]
```

---

## 2. Instagram

**File:** `src/services/downloaders/instagram.service.js`

Engine fallback:

1. **SaveInsta** (Engine 1) — scraper HTML `saveinsta.to`
2. **VKrDownloader** (Engine 2) — API `vkrdownloader.org`
3. **yt-dlp** (Engine 3) — CLI `yt-dlp`

```mermaid
flowchart TD
    A[downloadInstagram url] --> B[Validasi URL]
    B --> C[Setup temp/outputBase ig_]
    C --> E1[Try SaveInsta]
    E1 -- OK --> R[formatDownloadResult]
    E1 -- Fail --> E2[Try VKrDownloader]
    E2 -- OK --> R
    E2 -- Fail --> E3[Try yt-dlp]
    E3 -- OK --> R
    E3 -- Fail --> ERR[Throw: Gagal unduh media IG]
```

---

## 3. Twitter / X

**File:** `src/services/downloaders/twitter.service.js`

Engine fallback:

1. **FxTwitter** (Engine 1) — API `api.fxtwitter.com`
2. **VxTwitter** (Engine 2) — API `api.vxtwitter.com`
3. **yt-dlp** (Engine 3) — CLI `yt-dlp`

```mermaid
flowchart TD
    A[downloadTwitter url] --> B[Validasi URL + parse TWITTER_REGEX]
    B --> C[Setup temp/outputBase tw_]
    C --> E1[Try FxTwitter]
    E1 -- OK --> R[formatDownloadResult]
    E1 -- Fail --> E2[Try VxTwitter]
    E2 -- OK --> R
    E2 -- Fail --> E3[Try yt-dlp]
    E3 -- OK --> R
    E3 -- Fail --> ERR[Throw: Gagal unduh media Twitter]
```

Catatan: Pada Twitter, jika error bertipe `isUserError` (mis. tweet tanpa media),
error langsung dilempar tanpa mencoba engine berikutnya.

---

## 4. TikTok

**File:** `src/services/downloaders/tiktok.service.js`

Engine fallback:

1. **SSSTik** (Engine 1) — scraper `ssstik.io` (video no watermark + slide foto)
2. **MusicalDown** (Engine 2) — scraper `musicaldown.com`
3. **yt-dlp** (Engine 3) — CLI `yt-dlp`

```mermaid
flowchart TD
    A[downloadTikTok url] --> B[Validasi URL]
    B --> C[Setup temp/outputBase tt_]
    C --> E1[Try SSSTik]
    E1 -- OK --> R[formatDownloadResult]
    E1 -- Fail --> E2[Try MusicalDown]
    E2 -- OK --> R
    E2 -- Fail --> E3[Try yt-dlp]
    E3 -- OK --> R
    E3 -- Fail --> ERR[Throw: Gagal unduh media TikTok]
```

---

## 5. Facebook

**File:** `src/services/downloaders/facebook.service.js`

Pra-proses:

- `resolveFacebookUrl` — me-resolve link pendek dan share (`fb.watch/*`, `fb.com/*`, `facebook.com/share/*`) hingga 3 hop dengan validasi host SSRF, berhenti pada login/checkpoint wall, serta membersihkan query tracking (`rdid`, `share_url`, `mibextid`).

Engine fallback (urutan default untuk link umum/video; untuk URL foto eksplisit `/photo`, `/photos`, `/share/p/`, Engine `FB-Photo-SSR` diprioritaskan pertama):

1. **fbdownloader.to** (Engine 1) — API `fbdownloader.to` (video/reels, dengan validasi silang `FbId` dan pemilihan tombol `download-link-fb` HD)
2. **FB-Photo-SSR** (Engine 2) — ekstraktor langsung HTML SSR Facebook untuk postingan foto dan album publik (`viewer_image` / `photo_image` resolusi penuh; menolak halaman login wall maupun video)
3. **SnapSave** (Engine 3) — scraper `snapsave.app` (diperkeras dengan timeout 15 detik, tanpa bare host `eval()`, dan deteksi `#alert`)
4. **yt-dlp** (Engine 4) — CLI `yt-dlp`

> **Catatan:** Engine `getmyfb.com` telah dihapus karena diproteksi Cloudflare Turnstile dan mengembalikan video decoy statis (`HTTP 200`) untuk semua permintaan tanpa token.

```mermaid
flowchart TD
    A[downloadFacebook url] --> B[Validasi URL + resolveFacebookUrl]
    B --> C[Setup temp/outputBase fb_]
    C --> E1[Try fbdownloader.to]
    E1 -- OK --> R[formatDownloadResult]
    E1 -- Fail --> E2[Try FB-Photo-SSR]
    E2 -- OK --> R
    E2 -- Fail --> E3[Try SnapSave]
    E3 -- OK --> R
    E3 -- Fail --> E4[Try yt-dlp]
    E4 -- OK --> R
    E4 -- Fail --> ERR[Throw: Gagal unduh media Facebook]
```

---

## 6. Utilitas Bersama (base.service.js)

Semua platform menggunakan utilitas dari `src/services/downloaders/base.service.js`:

| Utilitas | Fungsi |
|---|---|
| `downloadToFile` | Unduh file dari URL ke disk dengan batas ukuran & timeout |
| `cleanupPartialDownloads` | Hapus file parsial saat engine gagal |
| `formatDownloadResult` | Format hasil unduhan ke bentuk standar `{ items, filePath, type, ext }` |
| `tryYtDlp` | Engine fallback via CLI `yt-dlp` |
| `ensureValidImageJpg` | Konversi WebP/PNG ke JPG via FFmpeg |
| `verifyHasVideoStream` | Verifikasi file MP4 memiliki video stream (bukan audio murni) |
| `ensureVideoUnderLimit` | Kompres video jika melebihi batas WhatsApp (16 MB) |

---

## 7. Catatan

- Setiap engine yang gagal akan memicu `cleanupPartialDownloads(outputBase)` untuk
  membersihkan file parsial sebelum mencoba engine berikutnya.
- Error bertipe `isUserError` (mis. tweet tanpa media) akan langsung dilempar
  tanpa mencoba engine berikutnya.
- Semua platform diakhiri dengan fallback ke `yt-dlp` sebagai engine terakhir.