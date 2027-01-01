// Layar kunci PIN: cukup ketik PIN lalu tekan ✓ (akun dikenali dari PIN-nya)
const PinLock = (() => {
  const $ = id => document.getElementById(id);
  let pin = '', sibuk = false, berhasil;

  let panjangLama = 0;
  const pesan = (t, salah) => {
    $('pesan').textContent = t;
    $('pesan').classList.toggle('salah', !!salah);
  };

  function gambar() {
    const n = Math.max(4, pin.length);
    const baru = pin.length > panjangLama ? pin.length - 1 : -1;
    panjangLama = pin.length;
    $('titik').innerHTML = Array.from({ length: n }, (_, i) =>
      `<i class="${i < pin.length ? 'isi' : ''}${i === baru ? ' baru' : ''}"></i>`).join('');
  }

  function goyang() {
    const t = $('titik');
    t.classList.remove('goyang', 'salah');
    void t.offsetWidth;
    t.classList.add('goyang', 'salah');
    setTimeout(() => t.classList.remove('goyang', 'salah'), 450);
  }

  async function kirim() {
    if (sibuk) return;
    if (pin.length !== 4 && pin.length !== 6) { goyang(); return pesan('PIN harus 4 atau 6 angka', true); }
    sibuk = true;
    pesan('Memproses…');
    try {
      const r = await rpc('rpc_login', { p_pin: pin, p_device: deviceToken() });
      pin = '';
      gambar();
      if (r.ok) return berhasil(r);
      navigator.vibrate?.([80, 60, 80]);
      goyang();
      if (r.code === 'TERKUNCI') pesan('Terlalu banyak percobaan salah. Coba lagi 15 menit lagi.', true);
      else if (r.code === 'HP_PENUH') pesan('Akun ini sudah terdaftar di 2 HP. Minta Admin mereset salah satu.', true);
      else if (r.code === 'PIN_GANDA') pesan('PIN ini dipakai lebih dari satu akun. Hubungi Admin untuk mengganti PIN.', true);
      else if (r.code === 'SALAH') pesan(r.sisa != null ? `PIN salah, sisa ${r.sisa} percobaan` : 'PIN salah', true);
      else pesan('Gagal masuk. Coba lagi.', true);
    } catch (e) {
      pesan('Tidak bisa terhubung. Cek internet.', true);
    } finally {
      sibuk = false;
    }
  }

  function tekan(k) {
    if (sibuk) return;
    navigator.vibrate?.(15);
    if ($('pesan').classList.contains('salah')) $('pesan').classList.remove('salah');
    if (k === '⌫') pin = pin.slice(0, -1);
    else if (k === '✓') return kirim();
    else if (pin.length < 6) pin += k;
    gambar();
  }

  function init(onSukses) {
    berhasil = onSukses;
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].forEach(k => {
      const b = document.createElement('button');
      b.textContent = k;
      if (k === '✓') b.className = 'ok';
      if (k === '⌫') b.className = 'hapus';
      b.setAttribute('aria-label', k === '⌫' ? 'Hapus' : k === '✓' ? 'Masuk' : k);
      b.onclick = () => tekan(k);
      $('keypad').append(b);
    });
  }

  async function tampil(teks) {
    pin = '';
    panjangLama = 0;
    gambar();
    $('lock').hidden = false;
    pesan(teks || 'Masukkan PIN');
  }

  return { init, tampil };
})();
