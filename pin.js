// Layar kunci PIN + keypad
const PinLock = (() => {
  const $ = id => document.getElementById(id);
  let pin = '', sibuk = false, pilihNama = false, berhasil;

  const pesan = t => { $('pesan').textContent = t; };

  function gambar() {
    const n = Math.max(4, pin.length);
    $('titik').innerHTML = Array.from({ length: n }, (_, i) =>
      `<i class="${i < pin.length ? 'isi' : ''}"></i>`).join('');
  }

  async function muatNama(paksaPilih) {
    const r = await rpc('rpc_list_names', { p_device: deviceToken() });
    const sel = $('nama');
    sel.replaceChildren(new Option('Pilih nama kamu', ''),
      ...r.users.map(u => new Option(u.name, u.id)));
    pilihNama = paksaPilih || !r.hp_terdaftar;
    sel.hidden = !pilihNama;
    $('ganti-akun').hidden = pilihNama;
    pesan(pilihNama ? 'Pilih nama, lalu masukkan PIN' : 'Masukkan PIN');
  }

  async function kirim() {
    if (sibuk) return;
    if (pilihNama && !$('nama').value) return pesan('Pilih nama dulu');
    if (pin.length !== 4 && pin.length !== 6) return pesan('PIN harus 4 atau 6 angka');
    sibuk = true;
    pesan('Memproses…');
    try {
      const r = await rpc('rpc_login', {
        p_pin: pin, p_device: deviceToken(),
        p_user_id: pilihNama ? $('nama').value : null
      });
      pin = '';
      gambar();
      if (r.ok) return berhasil(r);
      navigator.vibrate?.([80, 60, 80]);
      if (r.code === 'PILIH_NAMA') {
        await muatNama(true);
      } else if (r.code === 'TERKUNCI') {
        pesan('Akun terkunci 15 menit karena 5x salah PIN');
      } else if (r.code === 'HP_PENUH') {
        pesan('Sudah 2 HP terdaftar. Minta Admin reset salah satu.');
      } else {
        pesan(r.sisa != null ? `PIN salah, sisa ${r.sisa} percobaan` : 'PIN salah');
      }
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
    ['1','2','3','4','5','6','7','8','9','⌫','0','✓'].forEach(k => {
      const b = document.createElement('button');
      b.textContent = k;
      if (k === '✓') b.className = 'ok';
      b.onclick = () => tekan(k);
      $('keypad').append(b);
    });
    $('ganti-akun').onclick = () => muatNama(true).catch(() => pesan('Cek internet'));
  }

  async function tampil(teks) {
    pin = '';
    gambar();
    $('lock').hidden = false;
    try {
      await muatNama(false);
      if (teks) pesan(teks);
    } catch (e) {
      pesan('Tidak bisa terhubung. Cek internet lalu buka ulang.');
    }
  }

  return { init, tampil };
})();
