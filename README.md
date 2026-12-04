# PRD: PROGO Absensi V4 (Supabase + Cloudflare Pages PWA)

## 1. Ringkasan Proyek & Kendala Pengembangan
- **Nama Aplikasi:** PROGO Absensi
- **Tujuan:** Aplikasi absensi karyawan berbasis web (*mobile-first* Progressive Web App) dengan pengalaman layaknya aplikasi Android native, perhitungan jam kerja/telat/lembur otomatis, dan pengelolaan penuh langsung dari web tanpa spreadsheet manual.
- **Tech Stack:**
  - **Backend & Database:** Supabase Free Tier (PostgreSQL, RPC / Postgres Functions, `pgcrypto`, Row Level Security).
  - **Frontend Hosting:** Cloudflare Pages (Static HTML, Vanilla CSS/JS — tanpa *build tools* / `npm`).
  - **Source Control & Maintenance:** GitHub + GitHub Actions (*scheduled ping* tiap 3 hari untuk mencegah *auto-pause* Supabase Free Tier).
- **Kendala Workflow:** Seluruh pengerjaan kode, pengelolaan Supabase, dan manajemen GitHub dilakukan **100% melalui smartphone Android** (tanpa PC/laptop). Kode wajib modular, rapi per file, dan siap *copy-paste*.
- **Branding & Logo Sementara:**
  - **Logo:** Dilewati dulu karena belum dibuat. Gunakan placeholder ikon SVG geometris + tipografi tegas di UI, serta ikon monogram huruf sederhana pada `manifest.json` agar fitur *Install App* PWA tetap aktif (dibuat dalam 1 komponen terpisah agar mudah diganti nanti).
  - **Footer:** Tampil konsisten di layar kunci PIN dan bagian bawah halaman utama: `Made with ☕ by RyaaGoods` (tautan ke `https://linktr.ee/ryaagoods`).

---

## 2. Alur Masuk Satu Pintu (Single-Gate PIN) & Hak Akses

**Sistem tidak menggunakan role `EMPLOYEE` dan tidak memiliki halaman login email/password terpisah.** Semua orang masuk lewat **1 Layar Kunci PIN** di awal sesi, lalu tampilan tab otomatis menyesuaikan level akses dari server:

### 2.1 Level Akses
1. **`USER` (Pengguna / Karyawan Biasa — PIN 4 Digit):**
   - Sekali memasukkan PIN yang valid, langsung bisa mengakses **4 Tab:** `Absen`, `Publik`, `Riwayat & Lembur`, dan `Profil`.
   - Tab `Admin` **dihilangkan / tidak dirender sama sekali** di tampilan `USER`.
2. **`ADMIN` (PIN 6 Digit):**
   - Masuk lewat layar PIN yang sama, otomatis memunculkan **Tab ke-5 (`Admin`)**.
   - Hak di tab `Admin`: Koreksi absensi & sesi lupa check-out, manajemen data user/karyawan (CRUD), manajemen shift (CRUD), rekap & export laporan (CSV/XLSX/WA).
3. **`OWNER` (PIN 6 Digit):**
   - Masuk lewat layar PIN yang sama, memunculkan **Tab `Admin`** dengan hak akses penuh.
   - Hak tambahan khusus `OWNER`: Cek & pencairan/tandai bayar lembur, pengaturan sistem (`Config` + ambil lokasi GPS kantor otomatis), melihat penuh `Audit Log`, dan unduh `Full Backup`.

### 2.2 Keamanan Server (Zero-Trust Frontend)
- **Waktu Server:** Wajib memakai `now() AT TIME ZONE 'Asia/Jakarta'` dari database PostgreSQL. Jam HP tidak pernah dipercaya.
- **Sesi & Konfirmasi Absen:**
  - Login PIN menerbitkan `session_token` sementara (berlaku 12 jam atau sampai tombol *Keluar* ditekan / *idle timeout*).
  - Saat menekan tombol **Check-In** atau **Check-Out**, pengguna tetap diminta **konfirmasi ulang PIN** satu kali agar HP yang tertinggal dalam keadaan terbuka tidak bisa disalahgunakan orang lain.
- **Anti Brute-Force (Rate Limit):** Salah memasukkan PIN **5 kali berturut-turut** otomatis mengunci percobaan login selama **15 menit** di sisi server.
- **Row Level Security (RLS):**
  - Akses langsung (`SELECT/INSERT/UPDATE/DELETE`) dari `anon` ke seluruh tabel inti **ditutup total**.
  - Seluruh pembacaan dan perubahan data wajib melalui **Postgres RPC Functions (`SECURITY DEFINER`)** yang memvalidasi `session_token`, `device_token`, dan level akses (`USER` / `ADMIN` / `OWNER`).

---

## 3. Aturan Bisnis & Logika Operasional

### 3.1 Validasi GPS & Radius Lokasi
- Mendukung tabel `locations` (siap skala multi-lokasi/cabang di masa depan) dengan parameter: `lat`, `lng`, `radius_meter` (default `50`), dan `max_accuracy_meter` (default `100`).
- **Validasi Server:** Jika akurasi GPS buruk (`accuracy_m > max_accuracy_meter`) atau jarak Haversine melebihi `radius_meter`, absensi otomatis ditolak.
- **Indikator UI:** Sebelum menekan absen, layar menampilkan status GPS *real-time* (jarak meter ke kantor & akurasi sinyal HP).
- **Bukti Log:** Koordinat aktual (`lat`, `lng`), jarak (`distance_m`), dan akurasi (`accuracy_m`) saat check-in dan check-out disimpan permanen di log.

### 3.2 Batas Perangkat (Maksimal 2 HP)
- Browser HP otomatis membuat UUID `device_token` di `localStorage`.
- Setiap user maksimal dapat terhubung ke **2 perangkat** secara otomatis tanpa perlu *approval* awal Admin.
- Perangkat ke-3 ditolak otomatis sampai Admin/Owner menghapus/mereset salah satu slot perangkat.
- Di tab `Profil`, user bisa melihat daftar perangkat terdaftar miliknya dan memberi label nama (misal *"HP Utama"*), namun **tidak bisa menghapus slot perangkat sendiri**.

### 3.3 Sistem Shift (Fleksibel & Jam Tetap Lintas Tengah Malam)
- **Shift Fleksibel (contoh: PROBOX):** Jam masuk bebas, **tidak ada perhitungan telat**, target kerja **8 jam**.
- **Shift Jam Tetap (contoh: GOKU Pagi `08:00–17:00`, Siang, Malam Lintas Hari):** Target kerja **9 jam**, mendukung shift melewati pukul `00:00`.
- **Pilih Shift Saat Check-In:** Otomatis memilih `default_shift_id` milik user, tetapi tetap menyediakan pilihan dropdown shift aktif lain jika sedang tukar jadwal (*rolling*).

### 3.4 Keterlambatan, Pulang Cepat, Jam Kerja & Lembur Otomatis
- **Keterlambatan (`menit_telat`):** Khusus shift jam tetap, **tanpa grace period** (telat 1 menit tetap dihitung telat).
- **Jam Kerja Aktual (`total_kerja_menit`):** Selisih waktu server check-out dikurangi check-in.
- **Pulang Cepat (`menit_pulang_cepat`):** Dihitung jika durasi kerja aktual lebih pendek dari target shift.
- **Lembur Otomatis (`total_lembur_menit`):**
  - Kelebihan jam kerja di atas target shift baru dihitung lembur jika mencapai ambang minimal **`min_lembur_menit`** (konfigurabel, default `30` menit).
  - Maksimal lembur dibatasi **`max_lembur_jam`** (default `4` jam / `240` menit per sesi).

### 3.5 Jeda Keamanan (Cooldown)
1. **Jeda Setelah Check-In (`cooldown_pulang_menit`, default `5` menit):** Mengunci tombol Check-Out sesaat setelah masuk untuk mencegah *double-tap* tidak sengaja.
2. **Jeda Setelah Check-Out (`cooldown_masuk_jam`, konfigurabel, misal `2–4` jam):** Mengunci tombol Check-In selama beberapa jam setelah absen pulang berhasil sebelum user bisa memulai sesi baru.

### 3.6 Penanganan Lupa Check-Out (Langsung Check-In, Tanpa Auto-Close Cron)
- **Batas Wajar Sesi:** **`Target Jam Pulang Shift + 5 Jam`** (mengamankan shift normal 8–9 jam dan shift malam lintas tengah malam agar tidak salah dianggap lupa pulang).
- **Di bawah batas wajar:** User menekan tombol Check-Out normal dan jam kerja/lembur dihitung otomatis.
- **Melewati batas wajar (lupa check-out):**
  1. User **tidak perlu absen pulang dulu**. Saat datang dan langsung menekan **Check-In** untuk sesi berikutnya, server otomatis menutup sesi sebelumnya dengan status **`LUPA_CHECKOUT`** dan mengunci **jam kerja = `0` serta lembur = `0`**, lalu langsung mencatat Check-In yang baru.
  2. Di tab `Admin`, sesi berstatus `LUPA_CHECKOUT` ditandai khusus agar mudah dicari. Admin/Owner dapat mengedit jam pulang sebenarnya, lalu sistem otomatis menghitung ulang jam kerja & lembur sekaligus mencatat koreksi ke `audit_logs`.

### 3.7 Pergantian Bulan & Siklus Cutoff
- Data bulan sebelumnya **tidak pernah dihapus/di-reset**. Setiap log diberi label **`periode` (`YYYY-MM`)** berdasarkan pengaturan **`tanggal_cutoff`** (1–28).
- Shift malam yang melintasi pergantian bulan (masuk tgl 31 malam, pulang tgl 1 pagi) masuk ke periode **tanggal Check-In**.
- Begitu masuk tanggal cutoff bulan baru, hitungan tampilan otomatis mulai dari `0` untuk periode berjalan, sementara arsip bulan-bulan sebelumnya tetap bisa diakses melalui dropdown filter periode.

### 3.8 Cek & Pembayaran Lembur (User & Owner)
- **Sisi User (`Riwayat & Lembur`):** Menampilkan rincian tanggal lembur pada periode cutoff berjalan, durasi per tanggal (menit & jam), total akumulasi lembur, serta status pembayaran (**`BELUM_DIBAYAR`** / **`SUDAH_DIBAYAR`**).
- **Sisi Owner (`Admin > Rekap Lembur`):**
  - Menampilkan rekap total menit & jam lembur per user per periode cutoff.
  - Menyediakan pengaturan opsional **`tarif_lembur_per_jam`** (Rupiah) untuk menghitung estimasi nominal yang harus dibayarkan.
  - Menyediakan tombol **"Tandai Sudah Dibayar"** per user per periode (otomatis memperbarui status di tab user dan tercatat di `audit_logs` agar tidak terbayar ganda).

---

## 4. Rincian Fitur Per Tab (Full CRUD di Web)

1. **Tab `Absen`:**
   - Status GPS *real-time* (jarak meter & akurasi), dropdown pilihan shift, kolom **Keterangan Opsional** (dilengkapi tombol cepat `✕` hapus teks), tombol Check-In / Check-Out + timer *cooldown*, dan modal konfirmasi PIN.
   - *(Tidak ada pengajuan formal Alpa/Izin/Sakit/Cuti; catatan cukup ditulis di kolom keterangan opsional).*
2. **Tab `Publik`:**
   - Papan kehadiran hari ini: ringkasan jumlah hadir vs belum absen, daftar nama user aktif, divisi, shift, jam masuk, jam pulang, dan status hari ini.
   - **Privasi:** Tidak menampilkan PIN, token HP, titik koordinat GPS, menit telat, maupun nominal lembur.
3. **Tab `Riwayat & Lembur`:**
   - Filter periode cutoff, kartu ringkasan pribadi (Total Hadir, Menit Telat, Jam Kerja, Total Lembur), daftar rincian lembur + status pembayaran (`BELUM_DIBAYAR` / `SUDAH_DIBAYAR`), dan histori absensi harian pribadi.
4. **Tab `Profil`:**
   - Ganti PIN pribadi (wajib masukkan PIN lama + PIN baru 2x).
   - Melihat daftar slot HP terdaftar (maks 2) dan mengganti label nama perangkat.
5. **Tab `Admin` (Hanya muncul untuk `ADMIN` & `OWNER`):**
   - **Koreksi Absensi & Lupa Check-Out:** Filter sesi bermasalah, edit jam masuk/pulang/shift/status dengan alasan wajib (tersimpan ke `audit_logs`).
   - **Kelola User/Karyawan (CRUD):** Tambah user, edit nama/divisi/shift default/level akses, reset PIN lupa, cabut/reset slot HP, dan **hapus user** (*hard delete* jika belum pernah ada histori log; *soft delete*/nonaktif jika sudah punya histori absen/lembur).
   - **Kelola Shift (CRUD):** Tambah, ubah jam/target, atau nonaktifkan shift.
   - **Rekap & Laporan:** Filter periode cutoff, **Export CSV/XLSX**, dan tombol **Salin Ringkasan WhatsApp**.
   - **Khusus `OWNER`:** Rekap & Tandai Bayar Lembur + Tarif Lembur/Jam, Pengaturan Sistem (`Config` + tombol **"Ambil Lokasi Kantor Saat Ini"** via GPS), lihat **Audit Log** (tidak bisa dihapus), dan **Export Full Backup (JSON/CSV)**.

---

## 5. Konsep UI Ala Aplikasi Native & Spesifikasi PWA
- **App-Like Layout:** `display: standalone`, mendukung `env(safe-area-inset-top/bottom)`, mengunci *pinch-to-zoom* dan *overscroll bounce* agar tidak terasa seperti halaman browser.
- **Navigasi & Interaksi Jempol:**
  - *Sticky Glass Header* (nama aplikasi, jam server live, toggle **Dark / Light Mode**, tombol Keluar).
  - *Bottom Navigation Bar* (4 tab untuk `USER`, 5 tab untuk `ADMIN`/`OWNER`).
  - *Slide-Up Bottom Sheet* untuk detail modal, pilihan shift, dan konfirmasi.
  - *Custom On-Screen Numeric Keypad* untuk input PIN 4/6 digit + efek getar halus (`navigator.vibrate`) + *skeleton loader*.
- **Service Worker (`sw.js`):**
  - **Cache-First / Stale-While-Revalidate:** Khusus aset statis tampilan (`index.html`, CSS, JS, ikon).
  - **Network-Only (Wajib):** Untuk seluruh panggilan API ke Supabase agar jam server, status absen, dan *cooldown* tidak pernah menampilkan data basi.
  - Dilengkapi tombol **"Install Aplikasi"** (`beforeinstallprompt`).

---

## 6. Struktur Tabel Database & Pembagian 7 Fase Pengerjaan

### Daftar Tabel Inti (Supabase PostgreSQL)
`locations`, `shifts`, `users`, `user_devices`, `sessions`, `attendance_logs`, `overtime_payouts`, `audit_logs`, `app_config`.

### Pembagian Fase (1 Fase = 1 Chat Baru agar Hemat Limit AI)
- **Fase 1 (SQL):** Pembuatan seluruh tabel inti, ekstensi `pgcrypto`, indeks, dan data awal (*seed* lokasi, 3 shift dasar, config default, dan 1 akun `OWNER` PIN 6 digit).
- **Fase 2 (SQL):** RPC Login PIN 4/6 digit, *device binding* maks 2 HP, *rate limit* salah PIN 5x, penguncian RLS ketat, dan RPC Tab Publik.
- **Fase 3 (SQL):** RPC Check-In, Check-Out, validasi GPS & akurasi, logika `LUPA_CHECKOUT` (target pulang + 5 jam), *cooldown* masuk & pulang, perhitungan telat/lembur, dan cutoff bulanan.
- **Fase 4 (SQL):** RPC Tab Riwayat & Lembur, Tab Profil (ganti PIN & label HP), serta RPC Admin/Owner (CRUD user & shift, koreksi + `audit_logs`, tandai bayar lembur, config, full backup).
- **Fase 5 (Frontend):** Kerangka PWA (`index.html`, `manifest.json`, `sw.js`), desain CSS ala aplikasi native (Dark/Light mode), `config.js`, client Supabase, dan Layar Kunci PIN Keypad.
- **Fase 6 (Frontend):** Implementasi penuh 4 tab utama: `Absen`, `Publik`, `Riwayat & Lembur`, dan `Profil`.
- **Fase 7 (Frontend + CI):** Implementasi Tab `Admin` (khusus `ADMIN` & `OWNER`), export CSV/XLSX/WA, tombol ambil GPS kantor, serta `.github/workflows/keep-alive.yml` untuk anti-pause Supabase.
