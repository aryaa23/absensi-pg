<div align="center">

<img src="logo.png" alt="PROGO Absensi" width="120">

# PROGO Absensi

**Aplikasi absensi karyawan berbasis PWA, rasa aplikasi native.**
Login cukup PIN, absen berbasis GPS, lembur dihitung otomatis.

![PWA](https://img.shields.io/badge/PWA-installable-red?style=flat-square)
![Frontend](https://img.shields.io/badge/frontend-vanilla%20JS-black?style=flat-square)
![Backend](https://img.shields.io/badge/backend-Supabase%20Postgres-3ECF8E?style=flat-square)
![Hosting](https://img.shields.io/badge/hosting-Cloudflare%20Pages-F38020?style=flat-square)
![Biaya](https://img.shields.io/badge/biaya-Rp%200-brightgreen?style=flat-square)

</div>

---

## Isi

- [Fitur](#-fitur)
- [Cara kerja singkat](#-cara-kerja-singkat)
- [Level akses](#-level-akses)
- [Aturan absensi dan lembur](#-aturan-absensi-dan-lembur)
- [Struktur file](#-struktur-file)
- [Pasang dari nol](#-pasang-dari-nol)
- [Update aplikasi](#-update-aplikasi)
- [Perawatan rutin](#-perawatan-rutin)
- [Kalau ada masalah](#-kalau-ada-masalah)

---

## ✨ Fitur

**Untuk semua karyawan**
- 🔐 Login cukup **ketik PIN lalu ✓**, tanpa pilih nama
- 📍 Check-In / Check-Out dengan **GPS** dan batas radius kantor
- ✅ Konfirmasi singkat sebelum absen (shift, waktu, jarak, keterangan), tanpa ketik PIN ulang
- 👥 Papan kehadiran hari ini: Semua, Hadir, Pulang
- 📅 Riwayat per periode, ringkasan telat, jam kerja, lembur, dan status pembayaran
- 👤 Ganti PIN, beri nama HP, tema terang atau gelap

**Untuk Admin**
- ✏️ Koreksi absensi (alasan wajib, hitung ulang otomatis, filter *Lupa Check-Out*)
- 🧑‍💼 Kelola user: tambah, ubah, reset PIN, cabut HP, nonaktifkan atau hapus
- 🕒 Kelola shift: jam, target, aktif atau nonaktif
- 📊 Laporan per periode, kirim ke WhatsApp, unduh CSV

**Khusus Owner**
- 💰 Lembur: nominal per orang dan tandai sudah dibayar
- ⚙️ Pengaturan: tarif, batas lembur, jeda absen, cut-off, lokasi kantor
- 🧾 Audit Log lengkap dan unduh backup JSON
- 🗑️ Hapus user permanen beserta riwayatnya (dengan konfirmasi ketik nama)

**Teknis**
- 📲 Bisa dipasang ke layar utama HP, dibuka layar penuh seperti aplikasi
- ⚡ Service worker: cepat dan hemat data, update otomatis
- 🌗 Tema terang dan gelap, tombol Back HP berfungsi di semua panel
- 🔄 Keep-alive otomatis supaya Supabase Free tidak tertidur

---

## 🧠 Cara kerja singkat

```
 HP karyawan (PWA)            Cloudflare Pages            Supabase (Postgres)
┌────────────────┐  muat file ┌────────────────┐         ┌──────────────────────┐
│ HTML/CSS/JS    │◄───────────│ file statis    │         │ tabel (terkunci RLS) │
│ tanpa data     │            └────────────────┘         │ fungsi rpc_* (aman)  │
│ rahasia        │──── panggil fungsi rpc_* + token ────►│ semua aturan bisnis  │
└────────────────┘                                       └──────────────────────┘
        ▲
        └── GitHub: upload file → Cloudflare otomatis deploy
```

- **Tampilan tidak dipercaya.** Semua aturan (GPS, jeda, shift, hak akses, hitungan lembur) dicek **di server**.
- **Tabel tidak bisa dibaca langsung** dari aplikasi. Yang bisa dipanggil hanya fungsi `rpc_*`.
- **Sesi 12 jam**: token acak disimpan sebagai hash di database. Keluar otomatis setelah 30 menit tidak aktif.
- **Maksimal 2 HP per akun.** Satu HP fisik boleh dipakai bergantian beberapa akun.
- **PIN harus unik** antar akun. Anti tebak: 5 kali salah dalam 15 menit mengunci IP atau HP tersebut.

---

## 🔑 Level akses

| Fitur | USER | ADMIN | OWNER |
|---|:-:|:-:|:-:|
| Absen, Publik, Riwayat, Profil | ✅ | ✅ | ✅ |
| Koreksi absensi, Laporan | | ✅ | ✅ |
| Kelola user (role USER) dan shift | | ✅ | ✅ |
| Kelola Admin dan Owner | | | ✅ |
| Lembur dan bayar, Pengaturan, Audit, Backup | | | ✅ |
| Hapus permanen beserta riwayat | | | ✅ |

PIN: **User 4 digit**, **Admin dan Owner 6 digit**.

---

## ⏱️ Aturan absensi dan lembur

| Aturan | Nilai bawaan |
|---|---|
| Akurasi GPS maksimal | 100 m |
| Radius kantor | 50 m |
| Jeda Check-Out setelah Check-In | 5 menit |
| Jeda Check-In setelah Check-Out | 2 jam |
| Minimal lembur | 30 menit |
| Maksimal lembur per sesi | 4 jam |
| Lupa Check-Out | 5 jam setelah jam pulang jadwal |
| Cut-off periode | Tanggal 1 |

- **Menit kerja** = jam pulang dikurangi jam masuk.
- **Telat** = jam masuk dikurangi jam mulai shift (khusus shift jam tetap). Telat otomatis mengurangi lembur karena menit kerja berkurang.
- **Lembur** = menit kerja dikurangi target shift, jika sudah mencapai minimal lembur, dengan batas maksimal per sesi.
- **Lupa Check-Out**: sesi ditutup otomatis saat Check-In berikutnya dengan kerja dan lembur 0. Admin yang membetulkannya lewat Koreksi.
- **Pembayaran lembur** hanya untuk periode yang sudah selesai. Setelah dibayar, absensi periode itu **terkunci**.

Angka di atas bisa diubah Owner di **Admin → Pengaturan**.

---

## 📁 Struktur file

```
.
├── index.html              kerangka halaman
├── style.css               seluruh tampilan (tema terang dan gelap)
├── config.js               alamat dan kunci publishable Supabase, batas idle
├── api.js                  pemanggil fungsi server, device token, sesi
├── ui.js                   komponen: toast, bottom sheet, keypad, format waktu
├── pin.js                  layar kunci PIN
├── app.js                  navigasi tab, sesi, idle, tema, install, update
├── tab-absen.js            Check-In / Check-Out dan GPS
├── tab-publik.js           papan kehadiran
├── tab-riwayat.js          riwayat dan lembur pribadi
├── tab-profil.js           ganti PIN, HP, tema
├── tab-admin.js            panel Admin dan Owner
├── logo.js, logo.png       logo di dalam aplikasi
├── icon-192.png, icon-512.png   ikon aplikasi
├── manifest.json           pengaturan PWA
├── sw.js                   service worker
└── .github/workflows/
    └── keep-alive.yml      ping Supabase tiap 3 hari
```

Tidak ada `npm`, tidak ada proses build. File di repo adalah file yang dilayani apa adanya.

---

## 🚀 Pasang dari nol

1. **Supabase** (gratis): buat project, jalankan skema dan fungsi database, lalu isi data awal (lokasi kantor, shift, akun Owner).
2. **Isi `config.js`** dengan `SUPABASE_URL` dan kunci **publishable**. ⚠️ Jangan pernah menaruh kunci `service_role` atau secret di sini.
3. **GitHub**: upload semua file ke satu repo.
4. **Cloudflare Pages**: Workers & Pages → Create → Pages → hubungkan repo → tanpa build command, output directory dikosongkan atau `/`.
5. **Keep-alive**: pastikan `.github/workflows/keep-alive.yml` ada, lalu di tab Actions jalankan **Run workflow** sekali.
6. Buka alamat `*.pages.dev` di Chrome HP → ⋮ → **Instal aplikasi**.

---

## 🔄 Update aplikasi

1. GitHub → **Add file → Upload files**, pilih file yang berubah (nama harus persis sama, otomatis menimpa).
2. **Commit changes**. Cloudflare deploy otomatis (1 sampai 2 menit).
3. Buka aplikasi dua kali supaya versi baru aktif. Kalau muncul pesan "Versi baru tersedia", ketuk saja.
4. Kalau mengubah file yang di-cache, naikkan nomor versi `CACHE` di `sw.js` (misalnya `progo-v9` ke `progo-v10`).

Perubahan aturan di database (SQL) cukup dijalankan di Supabase, tanpa upload apa pun.

---

## 🧰 Perawatan rutin

| Kapan | Apa |
|---|---|
| Tiap akhir periode | Owner unduh **backup JSON** di Admin → Audit & Backup |
| Sesekali | Cek GitHub → Actions: *Keep Supabase Alive* harus hijau |
| Saat lembur dibayar | Admin → Lembur → **Bayar** (hanya periode yang sudah selesai) |
| Saat ada karyawan keluar | Admin → User → **Nonaktifkan** (riwayat aman), atau hapus permanen |

Supabase Free **tidak punya backup otomatis** dan project bisa dijeda setelah 1 minggu tanpa aktivitas. Karena itu dua kebiasaan pertama di atas penting.

---

## 🩺 Kalau ada masalah

| Gejala | Kemungkinan penyebab | Cek |
|---|---|---|
| Tab kosong, atau muncul "File belum termuat" | File belum ter-upload atau cache lama | Cek commit di GitHub, buka aplikasi dua kali |
| "Tidak bisa terhubung" | Jaringan, atau Supabase tertidur | Cek internet, lalu status project di dashboard Supabase |
| Tiba-tiba kembali ke layar PIN | Idle 30 menit, sesi 12 jam habis, atau akun diubah Admin | Login ulang |
| "HP penuh" | Akun sudah di 2 HP | Admin → User → cabut salah satu HP |
| "PIN dipakai lebih dari satu akun" | Dua akun punya PIN sama | Admin ganti salah satu PIN |
| "GPS lemah" atau "di luar radius" | Sinyal buruk atau jauh dari kantor | Pindah ke area terbuka, cek lokasi di Pengaturan |
| Lembur atau telat terasa salah | Aturan, shift, atau cut-off | Cek Pengaturan, Shift, lalu Audit Log |
| Ikon atau logo tidak berubah | Cache browser | Hapus data situs, pasang ulang aplikasi |

---

<div align="center">

Made with ☕ by **RyaaGoods**

</div>
