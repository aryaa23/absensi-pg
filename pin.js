// Layar kunci PIN: cukup ketik PIN lalu tekan ✓ (akun dikenali dari PIN-nya)
const PinLock = (() => {
  const $ = id => document.getElementById(id);
  let pin = '', sibuk = false, berhasil;

  const pesan = t => { $('pesan').textContent = t; };

  function gambar() {
    const n = Math.max(4, pin.length);
    $('titik').innerHTML = Array.from({ length: n }, (_, i) =>
      `<i class="${i < pin.length ? 'isi' : ''}"></i>`).join('');
  }

  async function kirim() {
    if (sibuk) return;
    if (pin.length !== 4 && pin.length !== 6) return pesan('PIN harus 4 atau 6 angka');
    sibuk = true;
    pesan('Memproses…');
    try {
      const r = await rpc('rpc_login', { p_pin: pin, p_device: deviceToken() });
      pin = '';
      gambar();
      if (r.ok) return berhasil(r);
      navigator.vibrate?.([80, 60, 80]);
      if (r.code === 'TERKUNCI') pesan('Terlalu banyak percobaan salah. Coba lagi 15 menit lagi.');
      else if (r.code === 'HP_PENUH') pesan('Akun ini sudah terdaftar di 2 HP. Minta Admin mereset salah satu.');
      else if (r.code === 'PIN_GANDA') pesan('PIN ini dipakai lebih dari satu akun. Hubungi Admin untuk mengganti PIN.');
      else if (r.code === 'SALAH') pesan(r.sisa != null ? `PIN salah, sisa ${r.sisa} percobaan` : 'PIN salah');
      else pesan('Gagal masuk. Coba lagi.');
    } catch (e) {
      pesan('Tidak bisa terhubung. Cek internet.');
    } finally {
      sibuk = false;
    }
  }

  function tekan(k) {
    if (sibuk) return;
    navigator.vibrate?.(15);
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
      b.onclick = () => tekan(k);
      $('keypad').append(b);
    });
  }

  async function tampil(teks) {
    pin = '';
    gambar();
    $('lock').hidden = false;
    pesan(teks || 'Masukkan PIN');
  }

  return { init, tampil };
})();
