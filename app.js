// Kerangka aplikasi: sesi, tab, jam server, tema, idle, install
(() => {
  const $ = id => document.getElementById(id);
  const TAB = ['Absen', 'Publik', 'Riwayat & Lembur', 'Profil'];
  let sesi = null, selisih = 0, terakhir = Date.now();

  function tema(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('progo_tema', t);
    document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#0f172a' : '#f1f5f9';
  }
  tema(localStorage.getItem('progo_tema') || 'dark');
  $('tema').onclick = () => tema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

  function bukaTab(nama) {
    [...$('nav').children].forEach(b => b.classList.toggle('aktif', b.textContent === nama));
    const kartu = document.createElement('div');
    kartu.className = 'card';
    const h = document.createElement('h2');
    h.textContent = nama;
    const p = document.createElement('p');
    p.textContent = `Halo, ${sesi.user.name}. Isi tab ini dibuat di fase berikutnya.`;
    kartu.append(h, p);
    $('isi').replaceChildren(kartu);
  }

  // Ambil jam server sekali, lalu tampilkan berjalan (jam HP tidak dipakai sebagai acuan)
  async function sinkron() {
    const r = await rpc('rpc_status', { p_token: sesi.token, p_device: deviceToken() });
    selisih = Date.parse(r.server_time) - performance.now();
  }

  setInterval(() => {
    if (!sesi) return;
    if (Date.now() - terakhir > CONFIG.IDLE_MENIT * 60000) return keluar('Keluar otomatis karena tidak aktif');
    if (selisih) $('jam').textContent = new Date(performance.now() + selisih)
      .toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false }) + ' WIB';
  }, 1000);
  document.addEventListener('pointerdown', () => {
    // cek dulu sebelum memperbarui, agar sesi basi tidak hidup lagi
    if (sesi && Date.now() - terakhir > CONFIG.IDLE_MENIT * 60000) keluar('Keluar otomatis karena tidak aktif');
    terakhir = Date.now();
  }, true);

  async function masuk(data) {
    sesi = data;
    terakhir = Date.now();
    sessionStorage.setItem('progo_sesi', JSON.stringify(data));
    try {
      await sinkron();
    } catch (e) {
      return keluar('Sesi berakhir, masukkan PIN lagi');
    }
    const tab = data.user.role === 'USER' ? TAB : [...TAB, 'Admin'];
    $('nav').replaceChildren(...tab.map(nama => {
      const b = document.createElement('button');
      b.textContent = nama;
      b.onclick = () => bukaTab(nama);
      return b;
    }));
    $('lock').hidden = true;
    $('main').hidden = false;
    bukaTab('Absen');
  }

  function keluar(teks) {
    if (sesi) rpc('rpc_logout', { p_token: sesi.token, p_device: deviceToken() }).catch(() => {});
    sesi = null;
    selisih = 0;
    sessionStorage.removeItem('progo_sesi');
    $('isi').replaceChildren();
    $('nav').replaceChildren();
    $('main').hidden = true;
    PinLock.tampil(teks);
  }
  $('keluar').onclick = () => keluar();

  // Tombol install PWA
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

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

  PinLock.init(masuk);
  const lama = sessionStorage.getItem('progo_sesi');
  (lama ? masuk(JSON.parse(lama)) : PinLock.tampil()).finally(() => { $('loading').hidden = true; });
})();
