# PRD: PROGO Absensi V4 (Supabase + Cloudflare Pages PWA)

## 1. Ringkasan Proyek & Kendala Pengembangan
- **Nama Aplikasi:** PROGO Absensi
- **Tujuan:** Sistem absensi karyawan berbasis web (*mobile-first* Progressive Web App) yang cepat, ringan, aman, dan memiliki perhitungan jam kerja, keterlambatan, serta lembur otomatis tanpa bergantung pada spreadsheet manual.
- **Tech Stack:**
  - **Backend & Database:** Supabase Free Tier (PostgreSQL, RPC / Postgres Functions, `pgcrypto`, Row Level Security).
  - **Frontend Hosting:** Cloudflare Pages (Static HTML, Vanilla CSS/JS — tanpa *build tools* / `npm` agar bisa diedit langsung dari browser HP).
  - **Source Control & Automation:** GitHub + GitHub Actions (untuk *keep-alive ping* pencegah *auto-pause* Supabase).
- **Kendala Workflow:** Seluruh proses pengembangan, penyalinan kode, manajemen database Supabase, dan pengelolaan GitHub dilakukan **100% melalui smartphone Android**. Struktur file harus modular, ringkas per file, dan mudah di-*copy-paste*.
- **Branding & Kredit:**
  - Footer wajib tampil konsisten di layar kunci PIN dan bagian bawah halaman utama: `Made with ☕ by RyaaGoods` (tautan ke `https://linktr.ee/ryaagoods`).
  - **Logo Sementara:** Gunakan ikon SVG geometris + tipografi tegas di UI, serta ikon monogram sederhana pada `manifest.json` agar fitur *Install App* PWA aktif (mudah diganti saat logo resmi tersedia).

---

## 2. Arsitektur Keamanan & Autentikasi Satu Pintu (Single-Gate PIN)

### 2.1 Konsep Akses & Role
Tidak ada halaman login email/password terpisah. Seluruh pengguna masuk melalui **1 Layar Kunci PIN** dengan membaca `device_token` otomatis dari `localStorage` browser:
1. **`EMPLOYEE` (Karyawan):**
   - Masuk menggunakan **PIN 4 digit** (disimpan dalam bentuk *hash* `bcrypt` via `pgcrypto` di Postgres).
   - Membuka **4 Tab:** `Absen`, `Publik`, `Riwayat & Lembur`, `Profil`.
   - Kode menu/komponen `Admin` tidak dirender sama sekali di tampilan karyawan.
2. **`ADMIN`:**
   - Masuk menggunakan **PIN 6 digit** (di-*hash*).
   - Membuka **5 Tab:** `Absen`, `Publik`, `Riwayat & Lembur`, `Profil`, `Admin` (Akses Koreksi Absensi, Manajemen Karyawan & Shift, Export Laporan).
3. **`OWNER`:**
   - Masuk menggunakan **PIN 6 digit** (di-*hash*).
   - Membuka **5 Tab** dengan hak tertinggi di tab `Admin` (seluruh fitur Admin + Pencairan/Tandai Bayar Lembur, Pengaturan Sistem/Config, Audit Log penuh, dan Full Backup Database).

### 2.2 Aturan Keamanan Server (Zero-Trust Frontend)
- **Waktu Server:** Wajib menggunakan `now() AT TIME ZONE 'Asia/Jakarta'` dari database PostgreSQL. Jam perangkat HP tidak pernah dipercaya.
- **Session & Konfirmasi Absen:**
  - Login PIN menghasilkan `session_token` sementara (berlaku 12 jam atau hingga tombol *Keluar* ditekan).
  - Saat menekan tombol **Check-In** atau **Check-Out**, pengguna tetap diminta **konfirmasi ulang PIN** satu kali agar HP yang tertinggal dalam kondisi terbuka di meja tidak bisa disalahgunakan orang lain.
- **Anti Brute-Force (Rate Limit):** Jika salah memasukkan PIN sebanyak **5 kali berturut-turut**, server mengunci percobaan login selama **15 menit** untuk perangkat/akun tersebut.
- **Row Level Security (RLS):**
  - Akses langsung (`SELECT/INSERT/UPDATE/DELETE`) dari publik (`anon`) ke tabel utama (`employees`, `attendance_logs`, `audit_logs`, `app_config`) **ditutup total**.
  - Seluruh interaksi data wajib melewati **Postgres RPC Functions (`SECURITY DEFINER`)** yang memvalidasi `session_token`, `device_token`, dan hak akses role di sisi server.

---

## 3. Aturan Bisnis & Logika Operasional

### 3.1 Validasi GPS & Radius Lokasi
- Parameter disimpan di konfigurasi database (siap mendukung multi-lokasi di masa depan): `lat_kantor`, `lng_kantor`, `radius_meter` (default `50`), dan `max_accuracy_meter` (default `100`).
- **Validasi Server:** Jika `accuracy_m > max_accuracy_meter` atau jarak Haversine dari titik kantor `> radius_meter`, transaksi absensi **otomatis ditolak**.
- **UI Indikator:** Sebelum menekan absen, layar menampilkan status GPS *real-time* (jarak meter ke kantor & akurasi sinyal HP).
- **Bukti Log:** Koordinat aktual (`lat`, `lng`), jarak (`distance_m`), dan akurasi (`accuracy_m`) saat check-in dan check-out disimpan permanen di log absensi.

### 3.2 Batas Perangkat (Maksimal 2 Device)
- Setiap HP menghasilkan UUID `device_token` otomatis di `localStorage`.
- Karyawan dapat login maksimal di **2 perangkat** secara otomatis tanpa perlu *approval* awal Admin.
- Perangkat ke-3 otomatis ditolak oleh server hingga Admin/Owner menghapus salah satu slot perangkat di menu manajemen karyawan.
- Di tab `Profil`, karyawan dapat melihat status slot perangkat miliknya dan memberi label nama (misal *"HP Utama"*), namun **tidak bisa menghapus slot perangkat sendiri** (mencegah penyalahgunaan jika PIN diketahui orang lain).

### 3.3 Sistem Shift (Fleksibel & Jam Tetap Lintas Tengah Malam)
- **Shift Fleksibel (contoh: PROBOX):** Jam masuk bebas, **tidak ada perhitungan telat**, target kerja **8 jam**.
- **Shift Jam Tetap (contoh: GOKU Pagi `08:00–17:00`, Siang, Malam Lintas Hari):** Target kerja **9 jam**, mendukung shift yang melewati pukul `00:00`.
- **Pilih Shift Saat Check-In:** Secara default otomatis memilih `default_shift_id` karyawan, namun tersedia dropdown untuk memilih shift aktif lain jika karyawan sedang tukar jadwal (*rolling*).

### 3.4 Keterlambatan, Pulang Cepat, Jam Kerja & Lembur
- **Keterlambatan (`menit_telat`):** Berlaku khusus shift jam tetap. **Tanpa grace period** (telat 1 menit tetap dihitung telat 1 menit).
- **Jam Kerja Aktual (`total_kerja_menit`):** Dihitung dari selisih waktu server `check_out` dikurangi `check_in`.
- **Pulang Cepat (`menit_pulang_cepat`):** Dihitung jika `total_kerja_menit` kurang dari target durasi shift.
- **Lembur Otomatis (`total_lembur_menit`):**
  - Kelebihan menit kerja di atas target durasi shift baru dihitung lembur apabila mencapai ambang minimal **`min_lembur_menit`** (konfigurabel, default `30` menit).
  - Maksimal lembur dibatasi **`max_lembur_jam`** (default `4` jam / `240` menit per sesi).

### 3.5 Jeda Keamanan (Cooldown)
1. **Jeda Setelah Check-In (`cooldown_pulang_menit`, default `5` menit):** Mengunci tombol Check-Out sesaat setelah masuk agar tidak tidak sengaja tertekan (*double-tap*).
2. **Jeda Setelah Check-Out (`cooldown_masuk_jam`, default `3` jam):** Setelah absen pulang berhasil, tombol Check-In dikunci selama X jam sebelum karyawan bisa memulai sesi baru.

### 3.6 Penanganan Lupa Check-Out (Tanpa Auto-Close Cron)
- **Batas Wajar Sesi:** `Target Jam Pulang Shift + 5 Jam` (atau maksimal `14–15 jam` sejak Check-In).
- **Selama masih di bawah batas wajar (termasuk shift malam lintas hari):** Karyawan menekan tombol Check-Out seperti biasa dan durasi kerja/lembur dihitung normal.
- **Jika melewati batas wajar (lupa check-out sampai keesokan harinya):**
  1. Karyawan **tidak perlu** menekan Check-Out terlebih dahulu. Saat datang esok hari dan menekan **Check-In**, server otomatis menutup sesi kemarin dengan status **`LUPA_CHECKOUT`** dan mencatat **jam kerja = `0` serta lembur = `0`**, lalu langsung membuka sesi Check-In hari ini.
  2. Di tab `Admin`, sesi berstatus `LUPA_CHECKOUT` diberi tanda khusus agar mudah difilter. Setelah Admin mengisikan jam pulang sebenarnya, sistem otomatis menghitung ulang jam kerja/lembur dan mencatat perubahan ke `audit_logs`.

### 3.7 Pergantian Bulan & Siklus Cutoff
- Data lama tidak pernah dihapus atau di-reset. Setiap log diberi label **`periode` (`YYYY-MM`)** berdasarkan pengaturan **`tanggal_cutoff`** (1–28).
- Shift lintas pergantian bulan (masuk tgl 31 malam, pulang tgl 1 pagi) mengikuti **tanggal Check-In**.
- Memasuki tanggal cutoff bulan baru, tampilan riwayat & rekap otomatis menampilkan periode berjalan dari angka `0`, sementara arsip bulan-bulan sebelumnya tetap tersimpan rapi dan dapat dipilih lewat filter periode.

### 3.8 Fitur Cek & Pembayaran Lembur
- **Sisi Karyawan (`Riwayat & Lembur`):** Menampilkan rincian tanggal lembur pada periode berjalan, durasi menit & jam per tanggal, total akumulasi, serta status pembayaran (**`BELUM_DIBAYAR`** atau **`SUDAH_DIBAYAR`**).
- **Sisi Owner (`Admin > Rekap Lembur`):**
  - Menampilkan rekap total menit & jam lembur per karyawan per periode cutoff.
  - Mendukung pengaturan opsional **`tarif_lembur_per_jam`** (Rupiah) untuk menghitung estimasi nominal bayaran lembur otomatis.
  - Menyediakan tombol **"Tandai Sudah Dibayar"** per karyawan per periode (mengubah status di sisi karyawan dan mencatat aksi ke `audit_logs` agar tidak terjadi pembayaran ganda).

---

## 4. Rincian Fitur Per Tab & Pengaturan Sistem

1. **Tab `Absen`:**
   - Kartu status GPS *real-time* (jarak & akurasi), dropdown pilihan shift, kolom **Keterangan Opsional** (dilengkapi tombol cepat `✕` hapus teks), tombol utama Check-In / Check-Out + timer hitung mundur *cooldown*, serta modal konfirmasi PIN.
   - *(Tidak ada pengajuan formal Sakit/Izin/Cuti; informasi cukup ditulis di keterangan opsional).*
2. **Tab `Publik`:**
   - Papan kehadiran hari ini: ringkasan jumlah hadir vs belum absen, daftar nama karyawan aktif, divisi, shift, jam masuk, jam pulang, dan status hari ini.
   - **Privasi Ketat:** Tidak menampilkan PIN, token HP, koordinat GPS, menit telat, maupun nominal lembur.
3. **Tab `Riwayat & Lembur`:**
   - Filter periode cutoff, kartu ringkasan pribadi (Total Hadir, Menit Telat, Jam Kerja, Total Lembur), daftar rincian tanggal lembur + status bayar (`BELUM_DIBAYAR` / `SUDAH_DIBAYAR`), dan daftar histori absensi harian.
4. **Tab `Profil`:**
   - **Semua Role:** Ganti PIN pribadi (wajib input PIN lama) dan lihat daftar slot HP terdaftar (bisa edit label nama perangkat).
5. **Tab `Admin` (Khusus `ADMIN` & `OWNER`):**
   - **Koreksi Absensi & Lupa Check-Out:** Edit jam masuk, jam pulang, shift, atau status sesi dengan alasan wajib (tersimpan di `audit_logs`).
   - **Manajemen Karyawan (CRUD):** Tambah karyawan, edit profil/divisi/shift default, reset PIN lupa, cabut/reset slot device, dan hapus karyawan (*hard delete* jika belum ada histori log, *soft delete* / nonaktif jika sudah memiliki histori absensi/lembur).
   - **Manajemen Shift (CRUD):** Tambah, edit jam/target, atau nonaktifkan shift.
   - **Rekap & Laporan:** Filter per periode cutoff, **Export CSV/XLSX**, dan tombol **Salin Ringkasan WhatsApp**.
   - **Khusus `OWNER`:** Pencairan/Tandai Bayar Lembur + Tarif Lembur/Jam, Pengaturan Sistem (`Config` + tombol **"Ambil Lokasi Kantor Saat Ini"** via GPS), lihat **Audit Log**, dan **Export Full Backup (JSON/CSV)**.

---

## 5. Konsep UI & Spesifikasi PWA (Native App Feel)
- **Tampilan Native Mobile:** `display: standalone`, dukungan `env(safe-area-inset-top/bottom)`, mengunci *pinch-to-zoom* dan *overscroll bounce*.
- **Navigasi Ergonomis:**
  - *Sticky Glass Header* (nama aplikasi, jam server live, tombol toggle **Dark / Light Mode**, tombol Keluar).
  - *Bottom Navigation Bar* (4 tab untuk Karyawan, 5 tab untuk Admin/Owner).
  - *Slide-Up Bottom Sheet* untuk detail modal & konfirmasi.
  - *Custom On-Screen Numeric Keypad* khusus input PIN (4/6 digit) + efek getar halus (`navigator.vibrate`) + *skeleton loader*.
- **Service Worker (`sw.js`):**
  - **Cache-First / Stale-While-Revalidate:** Hanya untuk aset statis UI (`index.html`, CSS, JS, ikon).
  - **Network-Only (Wajib):** Untuk semua panggilan API ke Supabase agar jam server, status absen, dan cooldown tidak pernah menampilkan data basi.
  - Dilengkapi tombol **"Install Aplikasi"** di layar depan (`beforeinstallprompt`).
