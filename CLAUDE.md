# AI Video Generator App — Project Map

> File ini dibaca Claude Code di setiap sesi kerja. Update checklist &
> catatan di sini setiap kali ada perubahan keputusan, supaya tidak perlu
> dijelaskan ulang dari nol. File ini hanya berisi fitur yang memang
> dikerjakan di project ini — tidak ada catatan fitur masa depan.

## Model Bisnis

- **Jual putus** (one-time purchase), bukan subscription/kredit.
- User mendaftar sendiri (self-service) memakai **kode aktivasi unik**.
- User memasukkan API key LLM miliknya sendiri (BYOK — Bring Your Own Key),
  maksimal 10 key, dengan auto-rotate kalau limit satu LLM tercapai.
  → Produk yang dijual adalah **alat/interface yang merajut semua
  jadi satu alur mudah**, bukan menjual akses AI itu sendiri.
  → Biaya LLM/AI ditanggung user, bukan kamu — penting untuk menjaga
  biaya operasionalmu tetap rendah/gratis.
- Target hosting: **gratis / sehemat mungkin** (lihat bagian Tech Stack).

## Alur Kerja

1. **Registrasi** — user input email + kode aktivasi unik → akun aktif,
   bisa ganti password sendiri.
2. **Setup LLM key** — user masukkan 1-10 API key LLM (dienkripsi di DB).
3. **Input ide** — klik "Buat video AI", masukkan keyword, ATAU tulis
   naskah manual sendiri.
4. **Generate naskah** — LLM membuat/menyempurnakan naskah dari keyword
   atau input manual tadi.
5. **✅ Checkpoint 1 — Approve naskah.** User review & edit sebelum
   lanjut ke tahap yang lebih "mahal" secara komputasi.
6. **Pilih gaya video** — preset seperti stickman, gaya Roblox/blocky,
   whiteboard animation, dll. — gaya animasi/stilasi yang dirender via
   code (lihat `video-code-render/`).
7. **Generate JSON edit-spec** — LLM mengisi data JSON (bukan kode yang
   dieksekusi) berdasarkan naskah + gaya terpilih.
8. **Render preview** — render cepat resolusi rendah untuk dicek user.
9. **Generate caption + hashtag** — opsional, pakai LLM yang sama.
10. **Render final** — gabungkan video (dari JSON edit-spec) + caption
    jadi satu file.
11. **✅ Checkpoint 2 — Approve final.** Kalau disetujui, video disimpan
    sementara (lihat "Penyimpanan Sementara" di bawah), siap didownload
    manual oleh user.

### Penyimpanan sementara (sebelum download)
- Video hasil render disimpan maksimal **7 hari** sejak selesai dibuat,
  lalu dihapus otomatis (dengan peringatan di UI).
- Kuota **500 MB per akun**, disimpan di Cloudflare R2 (lihat Tech Stack
  & bagian Storage). Saat kuota penuh, user harus hapus/download video
  lama dulu sebelum generate baru.

### Gaya video — custom & dapat ditambah
- Gaya bawaan dimuat dari folder `video-style-templates/` yang kamu
  kelola sendiri sebagai admin.
- User juga bisa menambahkan gaya sendiri, **dengan syarat ketat**:
  hanya berupa data (JSON config + aset gambar/SVG), BUKAN kode yang
  dieksekusi; aset wajib dibersihkan dari script tersembunyi (terutama
  SVG); dibatasi ukuran file; dan **gaya custom user HARUS privat**
  (hanya dipakai akun itu sendiri) sampai direview manual oleh admin
  sebelum boleh dipakai publik/user lain.

### Batas penggunaan (anti-overload server)
- Maksimal **10 video generate per hari per akun** — angka ini
  **disimpan di tabel database** (bukan hardcoded di kode), supaya
  admin bisa mengubahnya kapan saja tanpa deploy ulang.
- Saat limit tercapai, tampilkan pesan jelas ke user beserta waktu reset.
- **Antrian render memakai fair-queue**: prioritas diberikan ke akun
  yang hari itu paling sedikit melakukan generate (bukan FIFO biasa).
  UI TIDAK menampilkan nomor antrian — tampilkan **estimasi waktu
  tersisa yang terus dihitung ulang** (jumlah antrian di depan ×
  rata-rata waktu proses), bukan teks statis.

### Fitur tambahan
- Estimasi **durasi** video ditampilkan sebelum render (BUKAN estimasi biaya).
- Draft auto-save di setiap tahap (fondasi untuk resume saat LLM switch).
- Riwayat/versi naskah & JSON edit-spec (bisa revert).
- Moderasi kata kunci dasar pada naskah sebelum generate.
- Validasi JSON edit-spec dengan Zod, maksimal 3x percobaan retry
  sebelum sistem berhenti dan kasih pesan error ke user (lihat
  `video-code-render/`).

## Status Project

- [x] Fase 0: Setup project (Next.js 16 sudah di-scaffold; project Supabase dibuat manual — lihat `docs/INSTALL.md`)
- [ ] Fase 1: Auth & licensing (kode aktivasi) — **kode selesai & lolos build/tes mock;
      tinggal uji dengan Supabase asli, ikuti `docs/CHECKLIST-FASE-1.md`**
- [ ] Fase 2: Setup & enkripsi API key LLM (BYOK) + logic rotasi
- [ ] Fase 3: Script generation (naskah) + checkpoint approval
- [ ] Fase 4: Video style templates (termasuk custom style user) +
      code generation (Editly) + validasi Zod
- [ ] Fase 5: Caption/hashtag + limit harian + fair-queue render
- [ ] Fase 6: Render final + storage R2 (retensi 7 hari, kuota 500MB) +
      checkpoint approval akhir
- [ ] Fase 7: Trend research module (ambil ide dari Google Trends/dll)

> Kerjakan fase berurutan. Jangan loncat ke Fase 4+ sebelum Fase 1-3
> jalan end-to-end (1 ide → naskah → approve), supaya fondasinya solid.

## Arsitektur Modul (`src/`)

### `auth-licensing/`
Registrasi dengan kode aktivasi sekali pakai, login, reset password.

**Siapa membuat & memverifikasi kode aktivasi:**
- **Admin (kamu) yang membuat kode**, lewat panel admin (lihat di bawah)
  — bukan diketik manual, tapi **digenerate acak secara kriptografis**
  supaya tidak bisa ditebak user.
- **Verifikasi kode dilakukan otomatis oleh backend**, bukan manual oleh
  admin. Saat user submit form registrasi dengan kode, backend cek:
  apakah kode ada di tabel DAN `is_used = false`. Kalau valid → akun
  dibuat, kode ditandai `is_used = true` + `used_by = <user_id>`. Kalau
  tidak valid/sudah dipakai → registrasi ditolak dengan pesan error.

**Kode TIDAK pernah disimpan di file project (termasuk file ini)** —
hanya ada satu sumber kebenaran: tabel `activation_codes` di Supabase.

**Implementasi Fase 1 (sudah ada di repo):**
- `src/auth-licensing/` — `generate-code.ts` (kode acak CSPRNG, format
  `XXXX-XXXX-XXXX`, ~57 bit), `schemas.ts` (Zod untuk registrasi),
  `admin.ts` (`isAdminUser`: email == `ADMIN_EMAIL` dan sudah terverifikasi).
- `src/app/api/auth/register/route.ts` — registrasi: (1) klaim kode dengan
  `UPDATE ... WHERE code=? AND is_used=false` (atomik), (2) buat akun lewat
  service role, (3) isi `used_by`. Kalau langkah 2 gagal, kode **dilepas**
  lagi. Jangan pakai `.maybeSingle()` pada UPDATE (error saat 0 baris).
- `src/app/api/admin/codes/route.ts` + `src/app/admin/codes/page.tsx` —
  panel generate/list kode. Admin dicek dari cookie sesi (bukan header).
- `src/proxy.ts` (nama baru `middleware` di Next 16) — refresh sesi,
  proteksi `/dashboard`, `/account`, `/admin`; `/admin` khusus admin.
  `src/app/admin/layout.tsx` mengecek ulang di server.
- Halaman: `/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/account` (ganti password, minta password lama), `/dashboard`.
- `src/lib/supabase/` — `admin.ts` (service role, `server-only`),
  `server.ts` (cookie), `client.ts` (browser), `session.ts` (untuk proxy).
- `src/lib/security/` — cek same-origin (anti-CSRF) dan rate-limit memori
  (best-effort; ganti Upstash sebelum rilis publik).
- `supabase/migrations/0001_activation_codes.sql` — tabel + RLS.
- Akun admin dibuat **manual** di dashboard Supabase; email admin tidak bisa
  didaftarkan lewat kode. **Pendaftaran publik Supabase harus dimatikan**
  (lihat checklist), kalau tidak kode aktivasi bisa dilewati.
- `next.config.ts`: `cacheComponents` dimatikan karena semua halaman
  per-user (pakai cookies).

Tabel DB: `activation_codes` (code UNIQUE, is_used, used_by, used_at;
**RLS aktif tanpa policy** supaya tidak bisa dibaca lewat anon key),
`users` (dari Supabase Auth).

### `script-generation/`
Generate & refine naskah dari keyword/input manual, panggil LLM user
(dengan rotasi antar key), simpan draft + versi riwayat.

### `video-style-templates/`
Daftar preset gaya video (stickman, Roblox-style, dst) — tiap preset
berisi "panduan" yang dikirim ke LLM saat generate JSON edit-spec,
supaya hasil animasi konsisten dengan gaya tsb.

**Sumber gaya ada 2:**
1. **Gaya bawaan dari admin** — dimuat dari folder di `reference/`
   atau `src/video-style-templates/presets/` yang kamu kelola sendiri.
2. **Gaya custom dari user** — user bisa upload gaya sendiri, dengan
   aturan keamanan wajib:
   - Hanya boleh JSON config + aset gambar/SVG — **tidak boleh berisi
     kode yang dieksekusi**.
   - Aset SVG/gambar **wajib disanitasi** (hapus `<script>` tersembunyi
     dan elemen berbahaya lain) sebelum disimpan/dipakai.
   - Batasi ukuran file per gaya (misal maks 5MB).
   - Gaya custom **default privat** (hanya untuk akun pembuatnya).
     Baru bisa jadi publik/dipakai user lain setelah **direview manual
     oleh admin**.

### `video-code-render/`
**Engine: [Editly](https://github.com/mifi/editly) (MIT, Node.js + ffmpeg)**
— dipilih dibanding Remotion karena Remotion punya lisensi dua tingkat
(gratis hanya untuk individu/perusahaan ≤3 orang, dan tidak boleh
dijual ulang sebagai produk) — berisiko saat bisnis tumbuh.

**Alur generate (penting — baca sebelum implementasi):**
1. LLM **tidak** menulis kode JavaScript yang dieksekusi. LLM hanya
   diminta menghasilkan **JSON edit-spec** sesuai format Editly, dari
   prompt yang sudah kamu siapkan (berisi naskah + aturan gaya
   terpilih, misal "stickman").
2. Backend **WAJIB validasi JSON** itu pakai **Zod** (library validasi
   skema TypeScript) sebelum diteruskan ke Editly. Kalau validasi gagal,
   minta LLM generate ulang — **maksimal 3x percobaan**. Kalau tetap
   gagal setelah 3x, hentikan proses dan tampilkan pesan error ke user
   (jangan retry tanpa batas). JANGAN pernah mengeksekusi output LLM
   secara mentah tanpa lolos Zod dulu.
3. Editly (jalan di worker, bukan di function serverless biasa)
   membaca JSON yang sudah divalidasi → render jadi file video via
   ffmpeg.
4. Hasil render masuk ke checkpoint approval final.

**Kenapa ini lebih aman dari pendekatan "LLM generate kode React"
(cara kerja Revideo/Remotion):** JSON adalah data, bukan program yang
jalan — jauh mengurangi risiko kalau LLM berhalusinasi atau terkena
prompt injection dari input user.

**Gaya video (stickman, Roblox-style, dll.) = paket aset + aturan
JSON** yang kamu siapkan sendiri sebagai developer (preset warna,
aset SVG/gambar, urutan transisi standar). LLM hanya mengisi konten
di dalam struktur itu (urutan scene, teks, timing) — bukan menciptakan
visual dari nol.

**Contoh skema Zod** (sesuaikan per gaya video):
```ts
const stickmanEditSpecSchema = z.object({
  scenes: z.array(z.object({
    type: z.enum(["stickman_talk", "stickman_walk", "stickman_point"]),
    duration: z.number().min(1).max(30),
    text: z.string().max(200),
    background: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  })).min(1),
});
```

- Repo referensi: `reference/editly` — clone dari
  https://github.com/mifi/editly

### `caption-hashtag/`
Generate caption & hashtag dari naskah, pakai LLM yang sama.

### `storage-approval/`
Simpan hasil tiap tahap, UI approve/reject/edit di 2 checkpoint utama
(naskah, final). Status: `draft` → `pending_review` → `approved`/`rejected`.

**Penyimpanan file video (setelah approve final):**
- File video disimpan di **Cloudflare R2** (bukan Supabase Storage —
  lihat bagian Storage di Tech Stack untuk alasannya).
- Metadata (lokasi file di R2, waktu generate, status) disimpan di
  tabel Supabase, bukan file-nya sendiri.
- **Retensi 7 hari** sejak video selesai dirender → dihapus otomatis
  via cron job (hapus file di R2 + baris metadata di Supabase).
- **Kuota 500MB per akun** — validasi total ukuran video tersimpan
  sebelum izinkan generate baru; kalau sudah penuh, user diminta
  hapus/download video lama dulu.

**Batas generate harian (anti-overload):**
- Field `max_video_per_day` disimpan di tabel settings (default: 10),
  **bisa diubah admin kapan saja tanpa deploy ulang**.
- Saat limit tercapai: tampilkan pesan jelas + waktu reset ke user.

**Fair-queue untuk render:**
- Prioritas render = akun dengan jumlah generate PALING SEDIKIT hari
  itu didahulukan (bukan FIFO/siapa duluan masuk duluan diproses).
- UI **tidak** menampilkan nomor antrian statis — tampilkan estimasi
  waktu tersisa yang dihitung ulang terus-menerus: *(jumlah video di
  depan dalam antrian) × (rata-rata waktu proses per video)*.
- Implementasi pakai BullMQ (lihat Tech Stack).

### `trend-research/`
Ambil ide dari Google Trends/platform lain sebagai sumber keyword.

## Repo Referensi

Clone repo **apa adanya** (jangan konversi ke markdown) ke `reference/`:
```bash
git clone <url-repo> reference/<nama-repo>
```

| Repo | Fitur yang diambil | Lisensi | Status |
|------|--------------------|---------|--------|
| `reference/editly` (mifi/editly) | Video rendering dari JSON edit-spec | MIT | belum dipelajari |

**Cara pakai:** minta Claude Code pelajari SATU repo untuk SATU fitur,
lalu tulis ulang logikanya ke `src/<modul-terkait>/` — jangan copy-paste
file utuh (masalah lisensi + sulit disesuaikan).

## Tech Stack

| Komponen | Pilihan | Alasan |
|---|---|---|
| Bahasa | TypeScript | Satu bahasa untuk frontend & backend |
| Framework | Next.js (App Router) | Full-stack dalam satu project |
| Database + Auth | Supabase (free tier) | Auth, DB, gratis di awal — database saja, BUKAN untuk file video (lihat Storage di bawah) |
| **Storage file video** | **Cloudflare R2** (free tier, 10GB) | Egress/download GRATIS tanpa batas — penting karena user akan sering download video. Supabase Storage free tier cuma 1GB TOTAL untuk semua user, terlalu kecil untuk kuota 500MB/akun |
| Video rendering | **Editly** (self-hosted di worker, MIT) | Render dari JSON edit-spec, murah, tanpa API video mahal, bebas batasan lisensi ukuran perusahaan |
| Validasi output LLM | **Zod** | Cek skema JSON edit-spec sebelum diproses Editly, maks 3x retry |
| UI Frontend | **Desain custom "Ascend"** (lihat `docs/DESIGN.md`) — landing page dengan planet WebGL (three.js) + Tailwind | Satu desain premium, immersive, bukan template generik. Dipakai juga sebagai shell (kartu kaca) untuk halaman auth/dashboard/admin.
| Enkripsi API key user | library enkripsi di server (jangan plaintext) | Keamanan data sensitif |
| Queue & fair-priority | **BullMQ + Redis** | Antrian render dengan prioritas akun paling sedikit generate hari itu |
| Hosting web | Vercel (free tier) | Auto-deploy dari GitHub, gratis untuk awal |
| Hosting worker render video | VPS murah/Railway free tier | Render video butuh proses lebih berat dari serverless biasa |

> **Catatan biaya:** free tier Vercel/Supabase ada batas (bandwidth,
> waktu eksekusi function). Render video dengan Editly bisa memakan
> waktu/CPU lebih dari limit serverless function biasa — kemungkinan
> besar proses render perlu dipisah ke worker/VPS terpisah, bukan
> jalan di Vercel function langsung. Ini didiskusikan lagi saat masuk
> Fase 4.

### Integrasi Supabase + Cloudflare R2 (storage video)

Supabase (auth+DB) dan R2 (file video) disambungkan lewat tabel
metadata, BUKAN dengan menyimpan file di kedua tempat:

1. Video selesai dirender di worker → upload ke R2 (pakai S3-compatible
   SDK, karena R2 kompatibel dengan API S3).
2. Supabase simpan baris: `{ user_id, r2_file_key, created_at, status }`.
3. Saat user mau download, backend generate **signed URL sementara**
   dari R2 berdasarkan baris itu — jangan expose link publik permanen.
4. Cron job harian cek tabel ini: kalau `created_at` > 7 hari & belum
   didownload → hapus file di R2 + hapus barisnya di Supabase.
5. Validasi juga total ukuran video per akun sebelum izinkan generate
   baru (kuota 500MB per akun).

## UI / Desain

Lihat `docs/DESIGN.md` untuk detail lengkap sistem desain "Ascend"
(token warna, komponen, scene WebGL planet, dan cara ganti aset planet).
Ringkas:
- Token desain global di `src/app/globals.css` (`:root` — warna, radius,
  shadow) + class utilitas (`.btn`, `.card`, `.glass-panel`, dll).
- `src/components/planet/` — scene WebGL (three.js r0.143, port 1:1 dari
  referensi desain). Tampil di `/` (ikut scroll) dan halaman auth (statis).
  Dashboard/admin/account sengaja TANPA planet (hemat GPU).
  Aset (GLB/PNG) di-load dari URL eksternal — override via env
  `NEXT_PUBLIC_PLANET_ASSET_BASE` kalau ingin host sendiri.
- `src/components/landing/` — 4 section landing (`Hero`, `Features`,
  `Showcase`, `CtaFooter`) + `Reveal` (scroll-reveal) + `SmoothScroll` (Lenis).
- `src/config/brand.ts` — nama & tagline produk, satu tempat untuk ganti teks.
- `src/components/auth/ui.tsx` — kartu kaca (`AuthCard`, `Field`, dst) dipakai
  semua halaman login/register/reset/account.
- Semua teks UI berbahasa Indonesia; kode & komentar bahasa Indonesia.

## Environment Variables

```
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Cloudflare R2 (storage video, S3-compatible)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=

# Enkripsi API key LLM milik user (generate random 32-byte key)
ENCRYPTION_SECRET_KEY=

# Redis untuk BullMQ (queue render fair-priority)
REDIS_URL=

# Email admin tunggal (proteksi panel /admin/codes)
ADMIN_EMAIL=
```

Worker render (Editly) butuh variabel yang sama (Supabase, R2, Redis,
`ENCRYPTION_SECRET_KEY`) di environment-nya sendiri.

## Catatan untuk Claude Code

- `reference/` hanya bahan belajar — jangan di-import langsung ke `src/`.
- API key LLM milik user WAJIB dienkripsi sebelum disimpan ke DB, dan
  didekripsi hanya saat dipakai, tidak pernah dikirim balik ke frontend
  dalam bentuk plain text.
- **Output LLM untuk video (JSON edit-spec) WAJIB divalidasi sebelum
  diproses Editly** — jangan pernah proses mentah tanpa validasi skema.
- **Untuk UI frontend, pakai komponen Aceternity UI** (install satu-satu
  via shadcn CLI, lihat https://ui.aceternity.com) alih-alih membuat
  komponen generik dari nol — tujuannya supaya tampilan terasa modern
  dan tidak generik/template AI. Gunakan komponen Aceternity untuk
  bagian yang perlu kesan "wow" (landing page, hero, dashboard utama),
  komponen polos/shadcn biasa untuk bagian fungsional yang mengutamakan
  kecepatan (form, tabel, pengaturan). Jangan copy-paste seluruh source
  Aceternity jadi "library sendiri" — itu melanggar lisensinya.
- Update checklist "Status Project" setiap modul selesai.
- Jalankan alur end-to-end sederhana dulu (naskah → approve → 1 gaya
  video → render) sebelum menambah banyak preset gaya.
- Setiap fitur kecil selesai → commit git, supaya mudah ditelusuri
  kalau ada bug.
