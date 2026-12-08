// Kerangka aplikasi: sesi, navigasi tab, jam server, tema, idle, install, pembaruan
(() => {
  const $ = id => document.getElementById(id);
  let sesi = null, aktif = null, terakhir = Date.now();

  // Tab yang belum dibuat (Tahap 6B dan Fase 7)
  const segera = (judul, isi, ik) => ({
    tampil(el) {
      el.replaceChildren(h('div', { class: 'card kosong' }, ikon(ik), h('h3', { text: judul }), h('p', { text: isi })));
    },
    tutup() {}
  });
  // File tab yang tidak termuat (belum ter-upload ke GitHub) tampil jelas, bukan layar kosong
  const hilang = file => segera('File belum termuat', `${file} belum ada di GitHub atau gagal dimuat. Upload file itu ke halaman utama repo, tunggu deploy selesai, lalu muat ulang.`, 'alert');
  const TAB = [
    { id: 'Absen', label: 'Absen', ikon: 'clock', modul: () => (typeof TabAbsen !== 'undefined' ? TabAbsen : hilang('tab-absen.js')) },
    { id: 'Publik', label: 'Publik', ikon: 'users', modul: () => (typeof TabPublik !== 'undefined' ? TabPublik : hilang('tab-publik.js')) },
    { id: 'Riwayat & Lembur', label: 'Riwayat', ikon: 'calendar', modul: () => (typeof TabRiwayat !== 'undefined' ? TabRiwayat : hilang('tab-riwayat.js')) },
    { id: 'Profil', label: 'Profil', ikon: 'user', modul: () => (typeof TabProfil !== 'undefined' ? TabProfil : hilang('tab-profil.js')) },
    { id: 'Admin', label: 'Admin', ikon: 'shield', modul: () => (typeof TabAdmin !== 'undefined' ? TabAdmin : segera('Panel Admin', 'Dikerjakan di Fase 7: koreksi absensi, kelola user & shift, laporan.', 'shield')) }
  ];

  // ---------- tema ----------
  function tema(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('progo_tema', t);
    document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0f172a' : '#f1f5f9';
  }
  tema(localStorage.getItem('progo_tema') || 'dark');
  $('tema').onclick = () => tema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

  // ---------- navigasi ----------
  function bukaTab(id) {
    const tab = TAB.find(t => t.id === id);
    if (!tab) return;
    aktif?.modul().tutup?.();
    aktif = tab;
    [...$('nav').children].forEach(b => {
      const on = b.dataset.id === id;
      b.classList.toggle('aktif', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
    });
    const wadah = h('div', { class: 'tab fade-in' });
    $('isi').replaceChildren(wadah);
    window.scrollTo(0, 0);
    try {
      tab.modul().tampil(wadah);
    } catch (e) {
      wadah.replaceChildren(h('div', { class: 'card kosong' }, ikon('alert'),
        h('h3', { text: 'Gagal membuka tab' }), h('p', { text: String(e.message || e) })));
    }
    sessionStorage.setItem('progo_tab', id);
  }

  // ---------- jam server ----------
  async function sinkron() {
    const r = await panggil('rpc_status');
    Clock.set(r.server_time);
  }

  setInterval(() => {
    if (!sesi) return;
    if (Date.now() - terakhir > CONFIG.IDLE_MENIT * 60000) return keluar('Keluar otomatis karena tidak aktif');
    $('jam').textContent = F.jamDetik(Clock.now()) + ' WIB';
  }, 1000);

  document.addEventListener('pointerdown', () => {
    // cek dulu sebelum memperbarui, agar sesi basi tidak hidup lagi
    if (sesi && Date.now() - terakhir > CONFIG.IDLE_MENIT * 60000) keluar('Keluar otomatis karena tidak aktif');
    terakhir = Date.now();
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && sesi) sinkron().catch(() => {});
  });
  window.addEventListener('sesi-habis', () => { if (sesi) keluar('Sesi berakhir, masukkan PIN lagi'); });

  // ---------- masuk / keluar ----------
  async function masuk(data) {
    sesi = data;
    setSesi(data);
    terakhir = Date.now();
    sessionStorage.setItem('progo_sesi', JSON.stringify(data));
    try {
      await sinkron();
    } catch (e) {
      return keluar('Sesi berakhir, masukkan PIN lagi');
    }
    const daftar = data.user.role === 'USER' ? TAB.slice(0, 4) : TAB;
    $('nav').replaceChildren(...daftar.map(t => h('button', {
      type: 'button', 'data-id': t.id, onclick: () => bukaTab(t.id)
    }, ikon(t.ikon), h('span', { text: t.label }))));
    $('lock').hidden = true;
    $('main').hidden = false;
    const terakhirTab = sessionStorage.getItem('progo_tab');
    aktif = null;
    bukaTab(daftar.some(t => t.id === terakhirTab) ? terakhirTab : 'Absen');
  }

  function keluar(teks) {
    if (sesi) rpc('rpc_logout', { p_token: sesi.token, p_device: deviceToken() }).catch(() => {});
    Sheet.tutupSemua();
    aktif?.modul().tutup?.();
    aktif = null;
    sesi = null;
    setSesi(null);
    sessionStorage.removeItem('progo_sesi');
    sessionStorage.removeItem('progo_tab');
    $('isi').replaceChildren();
    $('nav').replaceChildren();
    $('main').hidden = true;
    PinLock.tampil(teks);
  }
  $('keluar').onclick = () => keluar();

  // ---------- install PWA ----------
  let promptInstall;
  const tombol = document.querySelectorAll('.install');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    promptInstall = e;
    tombol.forEach(b => { b.hidden = false; });
  });
  tombol.forEach(b => {
    b.onclick = async () => {
      await promptInstall?.prompt();
      tombol.forEach(x => { x.hidden = true; });
    };
  });

  // ---------- service worker + info pembaruan ----------
  if ('serviceWorker' in navigator) {
    const adaPengendali = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js');
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (adaPengendali) Toast.tampil('Versi baru tersedia', 'info', { tetap: true, aksi: { label: 'Muat ulang', fn: () => location.reload() } });
    });
  }

  PinLock.init(masuk);
  const lama = sessionStorage.getItem('progo_sesi');
  (lama ? masuk(JSON.parse(lama)) : PinLock.tampil()).finally(() => { $('loading').hidden = true; });
})();
