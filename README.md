<div align="center">

<img src="logo.png" alt="PROGO Absensi" width="130">

# PROGO Absensi

### Absensi karyawan, sesederhana ketuk PIN. 📍

Aplikasi absensi berbasis PWA dengan rasa aplikasi native —
login cukup PIN, absen berbasis GPS, lembur dihitung otomatis.

[![Typing SVG](https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=20&duration=2600&pause=900&color=E11D48&center=true&vCenter=true&width=620&lines=Login+cukup+PIN+%F0%9F%94%90;Check-In+%2F+Check-Out+pakai+GPS+%F0%9F%93%8D;Lembur+dihitung+otomatis+%E2%8F%B1%EF%B8%8F;Ringan%2C+cepat%2C+tanpa+ribet)](https://github.com/aryaa23/absensi-pg)

![PWA](https://img.shields.io/badge/PWA-installable-E11D48?style=for-the-badge)
![Frontend](https://img.shields.io/badge/frontend-vanilla_JS-black?style=for-the-badge&logo=javascript&logoColor=F7DF1E)
![Backend](https://img.shields.io/badge/backend-Supabase_Postgres-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)
![Hosting](https://img.shields.io/badge/hosting-Cloudflare_Pages-F38020?style=for-the-badge&logo=cloudflarepages&logoColor=white)
![Biaya](https://img.shields.io/badge/biaya-Rp_0-brightgreen?style=for-the-badge)

> 🔒 **Alat internal** — aplikasi ini dipakai untuk kebutuhan tim sendiri,
> bukan produk publik. Repo ini dokumentasi dan riwayat pengembangannya.

</div>

---

## 🌟 Kenalan dulu

PROGO Absensi lahir dari kebutuhan sederhana: absensi karyawan yang **cepat,
jujur, dan nggak bikin admin pusing**. Karyawan cukup ketik PIN, aplikasi
memastikan dia benar-benar di area kantor lewat GPS, lalu semua hitungan —
telat, jam kerja, lembur — beres sendiri di server.

Tanpa install dari Play Store, tanpa server mahal, tanpa ribet.
Dipasang ke layar utama HP, dibuka layar penuh seperti aplikasi biasa.

---

## ✨ Fitur

### 👥 Untuk semua karyawan

| | |
| --- | --- |
| 🔐 **Login PIN** | Ketik PIN lalu ✓, tanpa pilih nama |
| 📍 **Absen GPS** | Check-In / Check-Out dengan batas radius kantor |
| ✅ **Konfirmasi singkat** | Shift, waktu, jarak, keterangan — tanpa PIN ulang |
| 👥 **Papan kehadiran** | Siapa saja yang hadir dan sudah pulang hari ini |
| 📅 **Riwayat pribadi** | Per periode: telat, jam kerja, lembur, status bayar |
| 👤 **Profil** | Ganti PIN, beri nama HP, tema terang/gelap |

### 🧑‍💼 Untuk Admin

- ✏️ **Koreksi absensi** — alasan wajib, hitung ulang otomatis, filter *Lupa Check-Out*
- 👤 **Kelola user** — tambah, ubah, reset PIN, cabut HP, nonaktifkan
- 🕒 **Kelola shift** — jam, target kerja, aktif/nonaktif
- 📊 **Laporan** per periode, kirim ke WhatsApp, unduh CSV

### 👑 Khusus Owner

- 💰 **Lembur** — nominal per orang, tandai sudah dibayar
- ⚙️ **Pengaturan** — tarif, batas lembur, jeda absen, cut-off, lokasi kantor
- 🧾 **Audit Log** lengkap + unduh backup JSON
- 🗑️ **Hapus permanen** user beserta riwayatnya, dengan konfirmasi ketik nama

### ⚙️ Di balik layar

- 📲 **PWA** — pasang ke layar utama, layar penuh, update otomatis
- 🌗 Tema terang & gelap, tombol Back HP berfungsi di semua panel
- 🔄 Keep-alive otomatis supaya Supabase Free tidak tertidur
- 🚫 Tanpa `npm`, tanpa proses build — file di repo adalah file yang dilayani

---

## 🧠 Cara kerjanya

```mermaid
flowchart LR
    A["📱 HP karyawan<br/>(PWA)"] -->|"muat file"| B["☁️ Cloudflare Pages<br/>file statis"]
    A -->|"panggil rpc_* + token"| C["🗄️ Supabase Postgres<br/>tabel terkunci RLS<br/>semua aturan bisnis"]
    D["🐙 GitHub"] -->|"push = deploy otomatis"| B
```

- **Tampilan tidak dipercaya.** Semua aturan — GPS, jeda, shift, hak akses,
  hitungan lembur — dicek **di server**.
- **Tabel tidak bisa dibaca langsung** dari aplikasi. Yang bisa dipanggil
  hanya fungsi `rpc_*`.
- **Sesi 12 jam**, token acak disimpan sebagai hash. Keluar otomatis
  setelah 30 menit tidak aktif.
- **Maksimal 2 HP per akun.** Satu HP fisik boleh dipakai bergantian.
- **PIN unik** antar akun. Anti tebak: 5 kali salah dalam 15 menit
  mengunci IP/HP tersebut.

---

## 🔑 Level akses

| Fitur | USER | ADMIN | OWNER |
| --- | :-: | :-: | :-: |
| Absen, Publik, Riwayat, Profil | ✅ | ✅ | ✅ |
| Koreksi absensi, Laporan | | ✅ | ✅ |
| Kelola user (role USER) dan shift | | ✅ | ✅ |
| Kelola Admin dan Owner | | | ✅ |
| Lembur & bayar, Pengaturan, Audit, Backup | | | ✅ |
| Hapus permanen beserta riwayat | | | ✅ |

PIN: **User 4 digit** · **Admin & Owner 6 digit**

---

## ⏱️ Aturan absensi & lembur

| Aturan | Nilai bawaan |
| --- | --- |
| Akurasi GPS maksimal | 100 m |
| Radius kantor | 50 m |
| Jeda Check-Out setelah Check-In | 5 menit |
| Jeda Check-In setelah Check-Out | 2 jam |
| Minimal lembur | 30 menit |
| Maksimal lembur per sesi | 4 jam |
| Lupa Check-Out | 5 jam setelah jam pulang jadwal |
| Cut-off periode | Tanggal 1 |

- **Menit kerja** = jam pulang − jam masuk
- **Telat** = jam masuk − jam mulai shift, otomatis mengurangi lembur
- **Lembur** = menit kerja − target shift, bila mencapai minimal lembur,
  dengan batas maksimal per sesi
- **Lupa Check-Out** ditutup otomatis saat Check-In berikutnya
  (kerja & lembur 0), Admin membetulkannya lewat Koreksi
- **Pembayaran lembur** hanya untuk periode selesai; setelah dibayar,
  absensi periode itu **terkunci**

Semua angka bisa diubah Owner di **Admin → Pengaturan**.

---

## 📁 Struktur file

```
.
├── index.html          kerangka halaman
├── style.css           seluruh tampilan (tema terang & gelap)
├── config.js           alamat & kunci publishable Supabase, batas idle
├── api.js              pemanggil fungsi server, device token, sesi
├── ui.js               toast, bottom sheet, keypad, format waktu
├── pin.js              layar kunci PIN
├── app.js              navigasi tab, sesi, idle, tema, install, update
├── tab-absen.js        Check-In / Check-Out & GPS
├── tab-publik.js       papan kehadiran
├── tab-riwayat.js      riwayat & lembur pribadi
├── tab-profil.js       ganti PIN, HP, tema
├── tab-admin.js        panel Admin & Owner
├── logo.js, logo.png   logo di dalam aplikasi
├── icon-192/512.png    ikon aplikasi
├── manifest.json       pengaturan PWA
├── sw.js               service worker
└── .github/workflows/
    └── keep-alive.yml  ping Supabase tiap 3 hari
```

---

## 🚀 Pasang dari nol

1. **Supabase** (gratis): buat project, jalankan skema & fungsi database,
   isi data awal (lokasi kantor, shift, akun Owner).
2. **Isi `config.js`** dengan `SUPABASE_URL` dan kunci **publishable**.
   ⚠️ Jangan pernah menaruh kunci `service_role` atau secret di sini.
3. **GitHub**: upload semua file ke satu repo.
4. **Cloudflare Pages**: Workers & Pages → Create → Pages → hubungkan repo
   → tanpa build command, output directory dikosongkan atau `/`.
5. **Keep-alive**: pastikan `.github/workflows/keep-alive.yml` ada,
   jalankan **Run workflow** sekali di tab Actions.
6. Buka alamat `*.pages.dev` di Chrome HP → ⋮ → **Instal aplikasi**.

## 🔄 Update aplikasi

1. GitHub → **Add file → Upload files**, pilih file yang berubah
   (nama persis sama, otomatis menimpa).
2. **Commit changes** — Cloudflare deploy otomatis (1–2 menit).
3. Buka aplikasi dua kali supaya versi baru aktif, atau ketuk
   pesan "Versi baru tersedia".
4. Ubah file yang di-cache? Naikkan versi `CACHE` di `sw.js`
   (mis. `progo-v9` → `progo-v10`).

Perubahan aturan database (SQL) cukup dijalankan di Supabase,
tanpa upload apa pun.

---

## 🧰 Perawatan rutin

| Kapan | Apa |
| --- | --- |
| Tiap akhir periode | Owner unduh **backup JSON** di Admin → Audit & Backup |
| Sesekali | Cek GitHub Actions: *Keep Supabase Alive* harus hijau |
| Saat lembur dibayar | Admin → Lembur → **Bayar** (periode selesai saja) |
| Karyawan keluar | Admin → User → **Nonaktifkan**, riwayat tetap aman |

> Supabase Free tidak punya backup otomatis dan project bisa dijeda
> setelah 1 minggu tanpa aktivitas — dua kebiasaan pertama itu penting.

## 🩺 Kalau ada masalah

| Gejala | Kemungkinan penyebab | Cek |
| --- | --- | --- |
| Tab kosong / "File belum termuat" | File belum ter-upload atau cache lama | Commit di GitHub, buka aplikasi dua kali |
| "Tidak bisa terhubung" | Jaringan, atau Supabase tertidur | Internet, status project di dashboard Supabase |
| Kembali ke layar PIN | Idle 30 menit / sesi 12 jam habis / akun diubah Admin | Login ulang |
| "HP penuh" | Akun sudah di 2 HP | Admin → User → cabut salah satu HP |
| "PIN dipakai lebih dari satu akun" | Dua akun PIN-nya sama | Admin ganti salah satu PIN |
| "GPS lemah" / "di luar radius" | Sinyal buruk atau jauh dari kantor | Area terbuka, cek lokasi di Pengaturan |
| Lembur/telat terasa salah | Aturan, shift, atau cut-off | Pengaturan, Shift, lalu Audit Log |
| Ikon/logo tidak berubah | Cache browser | Hapus data situs, pasang ulang aplikasi |

---

<div align="center">

Dibangun pelan-pelan, dipakai tiap hari. ☕

**RyaaGoods** · East Java, Indonesia

</div>
