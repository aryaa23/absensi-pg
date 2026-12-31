// Tab Admin (Tahap 7A): Koreksi Absensi, Kelola User, Kelola Shift.
// Tahap 7B: Laporan, Lembur, Pengaturan, Audit & Backup.
const TabAdmin = (() => {
  let root, bar, isi, hidup = false, menu = 'koreksi', D = null;
  const me = () => penggunaIni();
  const owner = () => me().role === 'OWNER';

  const MENU = [
    { id: 'koreksi', label: 'Koreksi' },
    { id: 'user', label: 'User' },
    { id: 'shift', label: 'Shift' },
    { id: 'laporan', label: 'Laporan' },
    { id: 'lembur', label: 'Lembur', owner: true },
    { id: 'config', label: 'Pengaturan', owner: true },
    { id: 'audit', label: 'Audit & Backup', owner: true }
  ];

  const GALAT = {
    ALASAN_WAJIB: 'Alasan wajib diisi',
    DATA_TIDAK_VALID: 'Data tidak valid, periksa isian',
    PERIODE_SUDAH_DIBAYAR: 'Lembur periode ini sudah ditandai dibayar, data dikunci',
    SUDAH_ADA_SESI_AKTIF: 'User ini masih punya sesi aktif lain',
    AKSES_DITOLAK: 'Kamu tidak punya akses untuk data ini',
    TIDAK_DITEMUKAN: 'Data tidak ditemukan',
    PIN_WAJIB: 'PIN wajib diisi (jumlah digit mengikuti level akses)',
    FORMAT_PIN: 'Format PIN salah (User 4 digit, Admin/Owner 6 digit)',
    NAMA_SUDAH_ADA: 'Nama sudah dipakai',
    PIN_SUDAH_DIPAKAI: 'PIN sudah dipakai akun lain, pilih PIN lain',
    TIDAK_BOLEH_UBAH_DIRI: 'Level dan status akunmu sendiri tidak bisa diubah',
    PERIODE_BELUM_SELESAI: 'Belum waktunya. Bayar dibuka mulai hari terakhir periode',
    MASIH_ADA_SESI_AKTIF: 'Karyawan ini masih punya sesi belum Check-Out. Tunggu pulang atau koreksi dulu',
    TIDAK_ADA_LEMBUR: 'Tidak ada lembur untuk dibayar',
    SUDAH_DIBAYAR: 'Sudah ditandai dibayar sebelumnya'
  };
  const pesanGalat = r => GALAT[r.code] || ('Gagal: ' + (r.code || 'tidak diketahui'));
  const STATUS = {
    AKTIF: { teks: 'Aktif', kelas: 'ok' },
    SELESAI: { teks: 'Selesai', kelas: 'info' },
    LUPA_CHECKOUT: { teks: 'Lupa out', kelas: 'bad' }
  };
  const ROLE = { USER: 'mute', ADMIN: 'info', OWNER: 'ok' };

  // ---------- util ----------
  const keLokal = ts => (ts ? new Date(ts).toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(' ', 'T') : '');
  const dariLokal = v => (v ? v + ':00+07:00' : null);
  const skel = (n = 3) => Array.from({ length: n }, () => h('div', { class: 'skel', style: 'height:72px' }));
  const kosong = (ik, teks) => h('div', { class: 'kosong' }, ikon(ik), h('p', { text: teks }));
  const kartuGalat = (teks, ulang) => h('div', { class: 'card kosong' }, ikon('alert'), h('p', { text: teks }),
    h('button', { class: 'btn', type: 'button', text: 'Coba lagi', onclick: ulang }));
  const baris = (label, el, hint) => h('label', { class: 'form-baris' },
    h('span', { class: 'muted small', text: label }), el, hint ? h('span', { class: 'muted small', text: hint }) : null);
  const pilihan = (opsi, nilai) => {
    const s = h('select', { class: 'input' }, opsi.map(([v, t]) => h('option', { value: v, text: t })));
    s.value = nilai ?? '';
    return s;
  };
  const teksInput = (nilai, ph, maks) => {
    const i = h('input', { class: 'input', type: 'text', placeholder: ph || '', maxlength: String(maks || 60), autocomplete: 'off' });
    i.value = nilai || '';
    return i;
  };
  const sakelar = (label, nilai) => {
    const c = h('input', { type: 'checkbox' });
    c.checked = !!nilai;
    return { el: h('label', { class: 'sakelar' }, h('span', { text: label }), c), c };
  };
  const dataAdmin = async paksa => {
    if (D && !paksa) return D;
    D = await panggil('rpc_admin_data');
    return D;
  };

  // kirim ke server; tombol dikunci selama proses. Mengembalikan null jika gagal terhubung.
  async function kirim(nama, args, tombol, teksAwal) {
    tombol.disabled = true;
    tombol.textContent = 'Menyimpan…';
    try {
      return await panggil(nama, args);
    } catch (e) {
      const m = String(e.message);
      Toast.tampil(/AKSES_DITOLAK/.test(m) ? 'Akses ditolak' : /SESI/.test(m) ? 'Sesi berakhir' : 'Tidak bisa terhubung. Coba lagi.', 'bad');
      return null;
    } finally {
      tombol.disabled = false;
      tombol.textContent = teksAwal;
    }
  }

  function konfirmasi(judul, pesan, ya, bahaya) {
    return new Promise(res => {
      let hasil = false;
      const tutup = Sheet.buka(judul, h('div', { class: 'ringkas' },
        h('p', { text: pesan }),
        h('button', { class: 'btn lebar' + (bahaya ? ' bahaya' : ''), type: 'button', text: ya, onclick: () => { hasil = true; tutup(); } }),
        h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Batal', onclick: () => tutup() })),
        { onTutup: () => res(hasil) });
    });
  }

  // konfirmasi berbahaya: harus mengetik kata tertentu dulu
  function konfirmasiKetik(judul, pesan, kata, ya) {
    return new Promise(res => {
      let hasil = false;
      const i = h('input', { class: 'input', type: 'text', placeholder: `Ketik: ${kata}`, autocomplete: 'off' });
      const btn = h('button', { class: 'btn lebar bahaya', type: 'button', text: ya, disabled: true, onclick: () => { hasil = true; tutup(); } });
      i.addEventListener('input', () => { btn.disabled = i.value.trim().toLowerCase() !== kata.toLowerCase(); });
      const tutup = Sheet.buka(judul, h('div', { class: 'ringkas' }, h('p', { text: pesan }), i, btn,
        h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Batal', onclick: () => tutup() })),
        { onTutup: () => res(hasil) });
    });
  }

  // replaceChildren() mengubah null menjadi teks "null", jadi buang dulu anak yang kosong
  const ganti = (el, ...k) => el.replaceChildren(...k.filter(x => x != null && x !== false));
  const aktifIni = nama => hidup && menu === nama && isi?.isConnected;

  // =====================================================
  // KOREKSI ABSENSI
  // =====================================================
  const K = { periode: null, filter: 'bermasalah', cari: '', data: null, belum: null, memuat: false, galat: false };

  async function muatKoreksi() {
    K.memuat = true; K.galat = false;
    tampilKoreksi();
    try {
      await dataAdmin();
      const [lg, bl] = await Promise.all([
        panggil('rpc_admin_logs', { p_periode: K.periode, p_bermasalah: K.filter === 'bermasalah' }),
        panggil('rpc_admin_belum_pulang')
      ]);
      K.data = lg;
      K.periode = lg.periode;
      K.belum = bl.logs;
    } catch (e) {
      K.galat = true;
    }
    K.memuat = false;
    if (aktifIni('koreksi')) tampilKoreksi();
  }

  function tampilKoreksi() {
    if (!aktifIni('koreksi')) return;
    if (K.galat) return ganti(isi, kartuGalat('Gagal memuat data absensi.', muatKoreksi));

    const pilihPeriode = h('select', { class: 'input', 'aria-label': 'Periode', onchange: e => { K.periode = e.target.value; muatKoreksi(); } },
      (K.data?.daftar_periode || (K.periode ? [K.periode] : [])).map(p => h('option', { value: p, text: F.periode ? F.periode(p) : p })));
    if (K.periode) pilihPeriode.value = K.periode;
    const filter = h('div', { class: 'seg' },
      [['bermasalah', 'Bermasalah'], ['semua', 'Semua sesi']].map(([id, t]) => h('button', {
        type: 'button', class: K.filter === id ? 'aktif' : '', text: t,
        onclick: () => { K.filter = id; muatKoreksi(); }
      })));
    const cari = h('input', { class: 'input', type: 'search', placeholder: 'Cari nama…', autocomplete: 'off', 'aria-label': 'Cari nama' });
    cari.value = K.cari;
    const nb = K.belum ? K.belum.length : 0;
    const belumEl = K.belum ? h('section', { class: 'card' },
      h('div', { class: 'row-between', style: 'padding:14px 16px 4px' },
        h('b', { text: 'Belum Check-Out' }), h('span', { class: `chip ${nb ? 'bad' : 'ok'}`, text: String(nb) })),
      nb ? K.belum.map(x => h('div', { class: 'baris' },
          h('div', { class: 'avatar', style: `--h:${F.hue(x.name)}`, text: F.inisial(x.name) }),
          h('div', { class: 'isi' },
            h('b', { text: x.name }),
            h('span', { class: 'muted small', text: `${F.tgl(x.check_in_at)} · ${F.jam(x.check_in_at)} · ${x.shift}` }),
            h('div', { class: 'chips', style: 'margin-top:4px' },
              h('span', { class: `chip ${x.status === 'AKTIF' ? 'ok' : 'bad'}`, text: x.status === 'AKTIF' ? 'Belum pulang' : 'Lupa out' }))),
          h('button', { class: 'btn kecil', type: 'button', text: 'Custom Pulang', onclick: () => customPulang(x) })))
        : h('p', { class: 'muted small', style: 'padding:0 16px 14px;margin:0', text: 'Semua karyawan sudah Check-Out.' })) : null;
    const daftar = h('div');

    const isiDaftar = () => {
      if (K.memuat || !K.data) return ganti(daftar, ...skel(4));
      const q = K.cari.trim().toLowerCase();
      const rows = K.data.logs.filter(x => !q || x.name.toLowerCase().includes(q));
      if (!rows.length) {
        return ganti(daftar, K.filter === 'bermasalah' && !q
          ? kosong('check', 'Tidak ada sesi bermasalah di periode ini.')
          : kosong('calendar', 'Tidak ada data.'));
      }
      ganti(daftar, h('section', { class: 'card' }, rows.map(x => {
        const s = STATUS[x.status] || STATUS.SELESAI;
        return h('button', { class: 'baris item', type: 'button', onclick: () => editLog(x) },
          h('div', { class: 'avatar', style: `--h:${F.hue(x.name)}`, text: F.inisial(x.name) }),
          h('div', { class: 'isi' },
            h('b', { text: x.name }),
            h('span', { class: 'muted small', text: `${F.tgl(x.check_in_at)} · ${x.shift}` }),
            h('span', { class: 'muted small', text: `${F.jam(x.check_in_at)} → ${x.check_out_at ? F.jam(x.check_out_at) : '…'}` }),
            h('div', { class: 'chips', style: 'margin-top:4px' },
              x.status !== 'SELESAI' ? h('span', { class: `chip ${s.kelas}`, text: s.teks }) : null,
              x.menit_telat > 0 ? h('span', { class: 'chip warn', text: `Telat ${F.menit(x.menit_telat)}` }) : null,
              x.menit_lembur > 0 ? h('span', { class: 'chip ok', text: `+${F.menit(x.menit_lembur)}` }) : null)),
          h('div', { class: 'kanan' }, ikon('edit', 'muted')));
      })), K.data.logs.length >= 500 ? h('p', { class: 'muted small tengah', text: 'Menampilkan 500 data terbaru. Persempit dengan pencarian.' }) : null);
    };
    cari.addEventListener('input', () => { K.cari = cari.value; isiDaftar(); });
    ganti(isi, belumEl, 
      h('p', { class: 'muted small', text: 'Ketuk sesi untuk mengoreksi. Telat, jam kerja, dan lembur dihitung ulang otomatis, semua perubahan tercatat di Audit Log.' }),
      pilihPeriode, filter, cari, daftar);
    isiDaftar();
  }

  function editLog(x) {
    const shifts = D.shifts;
    const target = (shifts.find(s => s.id === x.shift_id)?.target_menit) || 540;
    const statusSel = pilihan([['SELESAI', 'Selesai (sudah pulang)'], ['LUPA_CHECKOUT', 'Lupa check-out'], ['AKTIF', 'Masih aktif']],
      'SELESAI');
    const shiftSel = pilihan(shifts.map(s => [s.id, s.name + (s.is_active ? '' : ' (nonaktif)')]), x.shift_id);
    const masuk = h('input', { class: 'input', type: 'datetime-local' });
    masuk.value = keLokal(x.check_in_at);
    const pulang = h('input', { class: 'input', type: 'datetime-local' });
    pulang.value = x.check_out_at ? keLokal(x.check_out_at) : keLokal(Math.min(Date.parse(x.check_in_at) + target * 60000, Clock.now()));
    const barisPulang = baris('Jam pulang sebenarnya', pulang,
      x.check_out_at ? null : 'Terisi otomatis sesuai target shift. Ubah ke jam pulang yang benar.');
    statusSel.addEventListener('change', () => { barisPulang.hidden = statusSel.value !== 'SELESAI'; });
    barisPulang.hidden = statusSel.value !== 'SELESAI';
    const alasan = h('textarea', { class: 'input', rows: '3', maxlength: '200', placeholder: 'Alasan koreksi (wajib)' });
    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: 'Simpan koreksi' });

    simpan.onclick = async () => {
      const st = statusSel.value;
      pesan.textContent = '';
      if (!masuk.value) return (pesan.textContent = 'Jam masuk wajib diisi');
      if (st === 'SELESAI') {
        if (!pulang.value) return (pesan.textContent = 'Jam pulang wajib diisi');
        if (pulang.value <= masuk.value) return (pesan.textContent = 'Jam pulang harus setelah jam masuk');
      }
      if (alasan.value.trim().length < 3) return (pesan.textContent = 'Alasan wajib diisi');
      const r = await kirim('rpc_admin_koreksi', {
        p_log: x.id, p_masuk: dariLokal(masuk.value), p_pulang: st === 'SELESAI' ? dariLokal(pulang.value) : null,
        p_shift: shiftSel.value, p_status: st, p_alasan: alasan.value.trim()
      }, simpan, 'Simpan koreksi');
      if (!r) return;
      if (!r.ok) return (pesan.textContent = pesanGalat(r));
      tutup();
      if (st === 'SELESAI') Toast.tampil(`Tersimpan · kerja ${F.menit(r.menit_kerja)}` + (r.menit_lembur > 0 ? ` · lembur ${F.menit(r.menit_lembur)}` : ''), 'ok');
      else Toast.tampil(st === 'AKTIF' ? 'Tersimpan, sesi masih berstatus Aktif (belum pulang)' : 'Tersimpan sebagai Lupa check-out', 'warn');
      muatKoreksi();
    };

    const tutup = Sheet.buka('Koreksi absensi', h('div', { class: 'form' },
      h('div', { class: 'row-between' }, h('b', { text: x.name }), h('span', { class: 'muted small', text: F.tgl(x.check_in_at) })),
      baris('Status sesi', statusSel), baris('Shift', shiftSel),
      baris('Jam masuk', masuk), barisPulang,
      baris('Alasan', alasan), pesan, simpan));
  }

  function customPulang(x) {
    const target = (D.shifts.find(s => s.id === x.shift_id)?.target_menit) || 540;
    const akhir = Math.min(Date.parse(x.check_in_at) + target * 60000, Clock.now());
    const pulang = h('input', { class: 'input', type: 'datetime-local' });
    pulang.value = keLokal(akhir);
    const shiftSel = pilihan(D.shifts.map(s => [s.id, s.name + (s.is_active ? '' : ' (nonaktif)')]), x.shift_id);
    const alasan = h('textarea', { class: 'input', rows: '3', maxlength: '200', placeholder: 'Alasan (wajib)' });
    const PRESET = ['Lupa check-out saat pulang, sudah di rumah', 'Check-out terhalang radius GPS kantor', 'HP bermasalah saat pulang'];
    const preset = h('div', { class: 'chips' }, PRESET.map(p => h('button', { class: 'chip mute', type: 'button', text: p, onclick: () => { alasan.value = p; } })));
    const info = h('p', { class: 'muted small' });
    const hitung = () => {
      if (!pulang.value) { info.textContent = ''; return; }
      const mnt = Math.floor((Date.parse(dariLokal(pulang.value)) - Date.parse(x.check_in_at)) / 60000);
      info.textContent = mnt > 0 ? `Durasi kerja ${F.menit(mnt)}. Telat, pulang cepat, dan lembur dihitung otomatis.` : 'Jam pulang harus setelah jam masuk.';
    };
    pulang.addEventListener('input', hitung);
    hitung();
    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: 'Selesaikan sesi' });
    simpan.onclick = async () => {
      pesan.textContent = '';
      if (!pulang.value) return (pesan.textContent = 'Jam pulang wajib diisi');
      const p = Date.parse(dariLokal(pulang.value));
      if (p <= Date.parse(x.check_in_at)) return (pesan.textContent = 'Jam pulang harus setelah jam masuk');
      if (p > Clock.now()) return (pesan.textContent = 'Jam pulang tidak boleh di masa depan');
      if (alasan.value.trim().length < 3) return (pesan.textContent = 'Alasan wajib diisi');
      const r = await kirim('rpc_admin_koreksi', {
        p_log: x.id, p_masuk: x.check_in_at, p_pulang: dariLokal(pulang.value), p_shift: shiftSel.value,
        p_status: 'SELESAI', p_alasan: alasan.value.trim()
      }, simpan, 'Selesaikan sesi');
      if (!r) return;
      if (!r.ok) return (pesan.textContent = pesanGalat(r));
      tutup();
      Toast.tampil(`Sesi diselesaikan · kerja ${F.menit(r.menit_kerja)}` + (r.menit_lembur > 0 ? ` · lembur ${F.menit(r.menit_lembur)}` : ''), 'ok');
      muatKoreksi();
    };
    const tutup = Sheet.buka('Custom Pulang', h('div', { class: 'form' },
      h('div', { class: 'row-between' }, h('b', { text: x.name }), h('span', { class: 'muted small', text: `Masuk ${F.tgl(x.check_in_at)} ${F.jam(x.check_in_at)}` })),
      baris('Tanggal dan jam pulang sebenarnya', pulang), info,
      baris('Shift', shiftSel),
      baris('Alasan', alasan), preset, pesan, simpan));
  }

  // =====================================================
  // KELOLA USER
  // =====================================================
  const U = { cari: '', memuat: false, galat: false };

  async function muatUser() {
    U.memuat = true; U.galat = false;
    tampilUser();
    try { await dataAdmin(true); } catch (e) { U.galat = true; }
    U.memuat = false;
    if (aktifIni('user')) tampilUser();
  }

  const bolehKelola = u => owner() || u.role === 'USER';

  function tampilUser() {
    if (!aktifIni('user')) return;
    if (U.galat) return ganti(isi, kartuGalat('Gagal memuat data user.', muatUser));
    if (U.memuat || !D) return ganti(isi, ...skel(5));

    const cari = h('input', { class: 'input', type: 'search', placeholder: 'Cari nama…', autocomplete: 'off', 'aria-label': 'Cari user' });
    cari.value = U.cari;
    const daftar = h('div');
    const shiftNama = id => D.shifts.find(s => s.id === id)?.name;

    const isiDaftar = () => {
      const q = U.cari.trim().toLowerCase();
      const rows = D.users.filter(u => !q || u.name.toLowerCase().includes(q));
      if (!rows.length) return ganti(daftar, kosong('users', 'User tidak ditemukan.'));
      ganti(daftar, h('section', { class: 'card' }, rows.map(u =>
        h('button', { class: 'baris item', type: 'button', style: u.is_active ? '' : 'opacity:.6', onclick: () => {
          if (!bolehKelola(u)) return Toast.tampil('Akun Admin/Owner hanya bisa dikelola Owner', 'warn');
          formUser(u);
        } },
          h('div', { class: 'avatar', style: `--h:${F.hue(u.name)}`, text: F.inisial(u.name) }),
          h('div', { class: 'isi' },
            h('b', { text: u.name + (u.id === me().id ? ' (Kamu)' : '') }),
            h('span', { class: 'muted small', text: [u.division, shiftNama(u.default_shift_id)].filter(Boolean).join(' · ') || 'Tanpa divisi/shift default' }),
            h('div', { class: 'chips', style: 'margin-top:4px' },
              h('span', { class: `chip ${ROLE[u.role] || 'mute'}`, text: u.role }),
              !u.is_active ? h('span', { class: 'chip bad', text: 'Nonaktif' }) : null,
              u.terkunci ? h('span', { class: 'chip warn', text: 'Terkunci' }) : null,
              h('span', { class: 'chip mute', text: `${u.perangkat.length} HP` }))),
          h('div', { class: 'kanan' }, ikon(bolehKelola(u) ? 'chevron' : 'lock', 'muted'))))));
    };
    cari.addEventListener('input', () => { U.cari = cari.value; isiDaftar(); });
    ganti(isi, 
      h('div', { class: 'row-between' },
        h('span', { class: 'muted small', text: `${D.users.length} akun` }),
        h('button', { class: 'btn kecil', type: 'button', text: '+ Tambah user', onclick: () => formUser(null) })),
      cari, daftar);
    isiDaftar();
  }

  function formUser(u) {
    const baru = !u;
    const dirisendiri = u?.id === me().id;
    const nama = teksInput(u?.name, 'Nama lengkap', 40);
    const divisi = teksInput(u?.division, 'Divisi (opsional)', 30);
    const shiftSel = pilihan([['', '— Tanpa shift default —'],
      ...D.shifts.filter(s => s.is_active || s.id === u?.default_shift_id).map(s => [s.id, s.name])], u?.default_shift_id || '');
    const roleOps = owner()
      ? [['USER', 'User (PIN 4 digit)'], ['ADMIN', 'Admin (PIN 6 digit)'], ['OWNER', 'Owner (PIN 6 digit)']]
      : [['USER', 'User (PIN 4 digit)']];
    const roleSel = pilihan(roleOps, u?.role || 'USER');
    const aktif = sakelar('Akun aktif', baru ? true : u.is_active);
    if (dirisendiri) { roleSel.disabled = true; aktif.c.disabled = true; }
    const pin = h('input', { class: 'input', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off' });
    const n = () => (roleSel.value === 'USER' ? 4 : 6);
    const atur = () => {
      pin.maxLength = n();
      pin.placeholder = baru ? `PIN ${n()} digit` : `Kosongkan jika tidak diubah (${n()} digit)`;
      pin.value = pin.value.replace(/\D/g, '').slice(0, n());
    };
    roleSel.addEventListener('change', atur);
    pin.addEventListener('input', atur);
    atur();

    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: baru ? 'Tambah user' : 'Simpan perubahan' });
    simpan.onclick = async () => {
      pesan.textContent = '';
      if (!nama.value.trim()) return (pesan.textContent = 'Nama wajib diisi');
      const re = new RegExp(`^\\d{${n()}}$`);
      if (baru && !re.test(pin.value)) return (pesan.textContent = `PIN wajib ${n()} angka`);
      if (!baru && pin.value && !re.test(pin.value)) return (pesan.textContent = `PIN harus ${n()} angka`);
      const r = await kirim('rpc_admin_simpan_user', {
        p_id: u?.id ?? null, p_name: nama.value.trim(), p_division: divisi.value.trim() || null,
        p_role: roleSel.value, p_shift: shiftSel.value || null, p_active: aktif.c.checked, p_pin: pin.value || null
      }, simpan, baru ? 'Tambah user' : 'Simpan perubahan');
      if (!r) return;
      if (!r.ok) return (pesan.textContent = pesanGalat(r));
      tutup();
      Toast.tampil(baru ? 'User ditambahkan' : (pin.value ? 'Perubahan dan PIN baru tersimpan' : 'Perubahan tersimpan'), 'ok');
      muatUser();
    };

    // slot HP (hanya saat edit)
    const wadahHp = h('div');
    const gambarHp = () => {
      wadahHp.replaceChildren(...(u.perangkat.length
        ? u.perangkat.map((d, i) => h('div', { class: 'baris' },
            h('div', { class: 'avatar', style: '--h:190' }, ikon('phone')),
            h('div', { class: 'isi' },
              h('b', { text: d.label || `HP ${i + 1} (tanpa nama)` }),
              h('span', { class: 'muted small', text: `Aktif ${F.tgl(d.terakhir)} · ${F.jam(d.terakhir)}` })),
            h('button', { class: 'btn kecil garis-bahaya', type: 'button', text: 'Cabut', onclick: async () => {
              if (!(await konfirmasi('Cabut perangkat', `HP "${d.label || 'tanpa nama'}" milik ${u.name} akan dikeluarkan dan slotnya kosong kembali.`, 'Ya, cabut', true))) return;
              try {
                const r = await panggil('rpc_admin_hapus_hp', { p_id: d.id });
                if (!r.ok) return Toast.tampil(pesanGalat(r), 'bad');
                u.perangkat = u.perangkat.filter(z => z.id !== d.id);
                gambarHp();
                Toast.tampil('Perangkat dicabut', 'ok');
              } catch (e) { Toast.tampil('Gagal mencabut perangkat', 'bad'); }
            } })))
        : [h('p', { class: 'muted small', text: 'Belum ada HP terdaftar.' })]));
    };
    if (!baru) gambarHp();

    const hapus = h('button', { class: 'btn lebar garis-bahaya', type: 'button', text: 'Hapus user', onclick: async () => {
      const teks = u.ada_riwayat
        ? `${u.name} sudah punya riwayat absensi/lembur, jadi akunnya akan DINONAKTIFKAN (data riwayat tetap tersimpan). Untuk menghapus beserta riwayat, pakai tombol "Hapus permanen" (khusus Owner).`
        : `${u.name} belum punya riwayat apa pun, akunnya akan DIHAPUS PERMANEN.`;
      if (!(await konfirmasi('Hapus user', teks, 'Ya, lanjutkan', true))) return;
      try {
        const r = await panggil('rpc_admin_hapus_user', { p_id: u.id });
        if (!r.ok) return Toast.tampil(pesanGalat(r), 'bad');
        tutup();
        Toast.tampil(r.nonaktif ? 'User dinonaktifkan' : 'User dihapus', 'ok');
        muatUser();
      } catch (e) { Toast.tampil('Gagal menghapus user', 'bad'); }
    } });

    const hapusPermanen = h('button', { class: 'btn lebar bahaya', type: 'button', text: 'Hapus permanen beserta riwayat', onclick: async () => {
      const teks = `${u.name} akan DIHAPUS PERMANEN bersama SELURUH riwayat absensi dan catatan lembur/pembayarannya. Ini tidak bisa dibatalkan, dan laporan periode lama akan berubah. Disarankan unduh backup dulu di menu Audit & Backup.`;
      if (!(await konfirmasiKetik('Hapus permanen', teks, u.name, 'Hapus permanen'))) return;
      try {
        const r = await panggil('rpc_admin_hapus_user', { p_id: u.id, p_permanen: true });
        if (!r.ok) return Toast.tampil(pesanGalat(r), 'bad');
        tutup();
        Toast.tampil(`Dihapus permanen · ${r.riwayat_dihapus} riwayat absen ikut terhapus`, 'ok');
        muatUser();
      } catch (e) { Toast.tampil('Gagal menghapus user', 'bad'); }
    } });

    const tutup = Sheet.buka(baru ? 'Tambah user' : 'Edit user', h('div', { class: 'form' },
      baris('Nama', nama), baris('Divisi', divisi), baris('Shift default', shiftSel),
      baris('Level akses', roleSel, dirisendiri ? 'Level akunmu sendiri tidak bisa diubah.' : null),
      baris(baru ? 'PIN' : 'Reset PIN (opsional)', pin, 'PIN harus unik, tidak boleh sama dengan akun lain.'),
      aktif.el,
      pesan, simpan,
      baru ? null : h('div', {}, h('h3', { text: 'Perangkat terdaftar (maks 2)', style: 'margin:8px 0 0' }), wadahHp),
      baru || dirisendiri ? null : hapus,
      !baru && !dirisendiri && u.ada_riwayat && owner() ? hapusPermanen : null));
  }

  // =====================================================
  // KELOLA SHIFT
  // =====================================================
  const S = { memuat: false, galat: false };

  async function muatShift() {
    S.memuat = true; S.galat = false;
    tampilShift();
    try { await dataAdmin(true); } catch (e) { S.galat = true; }
    S.memuat = false;
    if (aktifIni('shift')) tampilShift();
  }

  const jamTeks = s => (s.type === 'TETAP' ? `${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}` : 'Jam bebas');

  function tampilShift() {
    if (!aktifIni('shift')) return;
    if (S.galat) return ganti(isi, kartuGalat('Gagal memuat data shift.', muatShift));
    if (S.memuat || !D) return ganti(isi, ...skel(4));
    ganti(isi, 
      h('div', { class: 'row-between' },
        h('span', { class: 'muted small', text: `${D.shifts.length} shift` }),
        h('button', { class: 'btn kecil', type: 'button', text: '+ Tambah shift', onclick: () => formShift(null) })),
      h('section', { class: 'card' }, D.shifts.map(s =>
        h('button', { class: 'baris item', type: 'button', style: s.is_active ? '' : 'opacity:.6', onclick: () => formShift(s) },
          h('div', { class: 'avatar', style: `--h:${F.hue(s.name)}` }, ikon('clock')),
          h('div', { class: 'isi' },
            h('b', { text: s.name }),
            h('span', { class: 'muted small', text: `${jamTeks(s)} · target ${s.target_menit / 60} jam` }),
            h('div', { class: 'chips', style: 'margin-top:4px' },
              h('span', { class: 'chip mute', text: s.type === 'TETAP' ? 'Jam tetap' : 'Fleksibel' }),
              h('span', { class: `chip ${s.is_active ? 'ok' : 'bad'}`, text: s.is_active ? 'Aktif' : 'Nonaktif' }))),
          h('div', { class: 'kanan' }, ikon('chevron', 'muted'))))));
  }

  function formShift(s) {
    const baru = !s;
    const nama = teksInput(s?.name, 'Contoh: GOKU Pagi', 30);
    const tipe = pilihan([['TETAP', 'Jam tetap (ada telat)'], ['FLEKSIBEL', 'Fleksibel (tanpa telat)']], s?.type || 'TETAP');
    const grup = pilihan([['PROBOX', 'PROBOX'], ['GOKU', 'GOKU']], s?.grup || 'PROBOX');
    const mulai = h('input', { class: 'input', type: 'time' });
    mulai.value = s?.start_time ? s.start_time.slice(0, 5) : '08:00';
    const selesai = h('input', { class: 'input', type: 'time' });
    selesai.value = s?.end_time ? s.end_time.slice(0, 5) : '17:00';
    const target = h('input', { class: 'input', type: 'number', inputmode: 'decimal', step: '0.25', min: '0.25', max: '24' });
    target.value = s ? String(s.target_menit / 60) : '9';
    const aktif = sakelar('Shift aktif', baru ? true : s.is_active);
    const barisJam = h('div', { class: 'grid2' }, baris('Jam mulai', mulai), baris('Jam selesai', selesai));
    const info = h('p', { class: 'muted small' });
    const atur = () => {
      barisJam.hidden = tipe.value !== 'TETAP';
      if (tipe.value !== 'TETAP' || !mulai.value || !selesai.value) { info.textContent = ''; return; }
      const [a, b] = mulai.value.split(':').map(Number), [c, d] = selesai.value.split(':').map(Number);
      let mnt = (c * 60 + d) - (a * 60 + b);
      if (mnt <= 0) mnt += 1440;
      info.textContent = `Durasi jadwal ${F.menit(mnt)}${c * 60 + d <= a * 60 + b ? ' (lintas tengah malam)' : ''}.`;
    };
    [tipe, mulai, selesai].forEach(el => el.addEventListener('change', atur));
    atur();

    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: baru ? 'Tambah shift' : 'Simpan perubahan' });
    simpan.onclick = async () => {
      pesan.textContent = '';
      const jam = parseFloat(String(target.value).replace(',', '.'));
      const menit = Math.round(jam * 60);
      if (!nama.value.trim()) return (pesan.textContent = 'Nama shift wajib diisi');
      if (!(menit >= 1 && menit <= 1440)) return (pesan.textContent = 'Target kerja harus antara 0,25 sampai 24 jam');
      if (tipe.value === 'TETAP' && (!mulai.value || !selesai.value)) return (pesan.textContent = 'Jam mulai dan selesai wajib diisi');
      const r = await kirim('rpc_admin_simpan_shift', {
        p_id: s?.id ?? null, p_name: nama.value.trim(), p_type: tipe.value,
        p_start: tipe.value === 'TETAP' ? mulai.value : null, p_end: tipe.value === 'TETAP' ? selesai.value : null,
        p_target: menit, p_active: aktif.c.checked, p_grup: grup.value
      }, simpan, baru ? 'Tambah shift' : 'Simpan perubahan');
      if (!r) return;
      if (!r.ok) return (pesan.textContent = pesanGalat(r));
      tutup();
      Toast.tampil(baru ? 'Shift ditambahkan' : 'Shift disimpan', 'ok');
      muatShift();
    };

    const tutup = Sheet.buka(baru ? 'Tambah shift' : 'Edit shift', h('div', { class: 'form' },
      baris('Nama shift', nama), baris('Tipe', tipe),
      baris('Grup lembur', grup, 'Sakelar lembur di Pengaturan berlaku per grup.'), barisJam, info,
      baris('Target kerja (jam)', target, 'Dipakai untuk menghitung pulang cepat dan lembur.'),
      aktif.el,
      baru ? null : h('p', { class: 'muted small', text: 'Perubahan jam berlaku untuk absensi berikutnya. Riwayat yang sudah tercatat tidak berubah.' }),
      pesan, simpan));
  }

  // =====================================================
  // UTIL TAHAP 7B
  // =====================================================
  const rp = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const labelPeriode = p => (F.periode ? F.periode(p) : p);
  const stat = (t, v) => h('div', { class: 'card', style: 'padding:12px 14px' },
    h('span', { class: 'muted small', text: t }), h('b', { style: 'display:block;font-size:20px;margin-top:2px', text: v }));
  const csvSel = c => {
    let s = String(c ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const bikinCsv = rows => rows.map(r => r.map(csvSel).join(',')).join('\r\n');
  function unduh(nama, teks, mime, bom) {
    const url = URL.createObjectURL(new Blob([(bom ? '﻿' : '') + teks], { type: mime }));
    const a = h('a', { href: url, download: nama });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  let P = null;
  async function daftarPeriode() {
    if (P) return P;
    const r = await panggil('rpc_admin_logs', { p_periode: null, p_bermasalah: false });
    P = r.daftar_periode?.length ? r.daftar_periode : [r.periode];
    return P;
  }
  function pilihPeriode(list, nilai, onPilih) {
    const s = h('select', { class: 'input', 'aria-label': 'Periode', onchange: e => onPilih(e.target.value) },
      list.map(p => h('option', { value: p, text: labelPeriode(p) })));
    s.value = nilai;
    return s;
  }
  const tglStamp = () => new Date().toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(/[-: ]/g, '').replace(/^(\d{8})/, '$1-');

  // =====================================================
  // LAPORAN
  // =====================================================
  const L = { periode: null, list: [], data: null, memuat: false, galat: false };

  async function muatLaporan() {
    L.memuat = true; L.galat = false;
    tampilLaporan();
    try {
      L.list = await daftarPeriode();
      L.periode = L.periode || L.list[0];
      L.data = await panggil('rpc_admin_rekap', { p_periode: L.periode });
    } catch (e) { L.galat = true; }
    L.memuat = false;
    if (aktifIni('laporan')) tampilLaporan();
  }

  function teksWa() {
    const rows = L.data.rekap.filter(x => x.hadir > 0 || x.lupa > 0);
    const baris = rows.map((x, i) =>
      `${i + 1}. ${x.name} - hadir ${x.hadir}x, telat ${x.telat}x, kerja ${F.menit(x.menit_kerja)}, lembur ${F.menit(x.menit_lembur)}` + (x.lupa ? `, lupa out ${x.lupa}x` : ''));
    return `*Rekap Absensi ${labelPeriode(L.periode)}*\n\n` + (baris.join('\n') || 'Belum ada data.');
  }

  async function unduhRincian(tombol) {
    tombol.disabled = true;
    try {
      const r = await panggil('rpc_admin_logs', { p_periode: L.periode, p_bermasalah: false });
      const rows = [['Nama', 'Divisi', 'Shift', 'Status', 'Tanggal', 'Masuk', 'Pulang', 'Telat (menit)', 'Kerja (menit)', 'Lembur (menit)', 'Keterangan']];
      r.logs.slice().reverse().forEach(x => rows.push([x.name, x.division || '', x.shift, x.status, F.tgl(x.check_in_at),
        F.jam(x.check_in_at), x.check_out_at ? F.jam(x.check_out_at) : '', x.menit_telat, x.menit_kerja, x.menit_lembur, x.keterangan || '']));
      unduh(`rincian-absensi-${L.periode}.csv`, bikinCsv(rows), 'text/csv;charset=utf-8', true);
      Toast.tampil(r.logs.length >= 500 ? 'Terunduh (dibatasi 500 sesi terbaru)' : 'Rincian terunduh', r.logs.length >= 500 ? 'warn' : 'ok');
    } catch (e) { Toast.tampil('Gagal mengunduh', 'bad'); }
    tombol.disabled = false;
  }

  function tampilLaporan() {
    if (!aktifIni('laporan')) return;
    if (L.galat) return ganti(isi, kartuGalat('Gagal memuat laporan.', muatLaporan));
    if (L.memuat || !L.data) return ganti(isi, ...skel(4));
    const rek = L.data.rekap;
    const jml = k => rek.reduce((a, x) => a + (Number(x[k]) || 0), 0);
    const aktifRows = rek.filter(x => x.hadir > 0 || x.lupa > 0);
    const btnWa = h('button', { class: 'btn lebar', type: 'button', text: 'Kirim rekap ke WhatsApp', onclick: () => window.open('https://wa.me/?text=' + encodeURIComponent(teksWa()), '_blank', 'noopener') });
    const btnSalin = h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Salin teks rekap', onclick: async () => {
      try { await navigator.clipboard.writeText(teksWa()); Toast.tampil('Teks rekap disalin', 'ok'); } catch (e) { Toast.tampil('Gagal menyalin', 'bad'); }
    } });
    const btnCsv = h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Unduh rekap (CSV, bisa dibuka di Excel)', onclick: () => {
      const rows = [['Nama', 'Divisi', 'Hadir', 'Telat (kali)', 'Telat (menit)', 'Kerja (menit)', 'Lembur (menit)', 'Lupa check-out', 'Lembur sudah dibayar']];
      rek.forEach(x => rows.push([x.name, x.division || '', x.hadir, x.telat, x.menit_telat, x.menit_kerja, x.menit_lembur, x.lupa, x.dibayar ? 'Ya' : 'Belum']));
      unduh(`rekap-absensi-${L.periode}.csv`, bikinCsv(rows), 'text/csv;charset=utf-8', true);
      Toast.tampil('Rekap terunduh', 'ok');
    } });
    const btnRinci = h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Unduh rincian sesi (CSV)' });
    btnRinci.onclick = () => unduhRincian(btnRinci);

    ganti(isi, 
      pilihPeriode(L.list, L.periode, p => { L.periode = p; muatLaporan(); }),
      h('div', { class: 'grid2' }, stat('Total hadir', jml('hadir') + 'x'), stat('Telat', jml('telat') + 'x'),
        stat('Jam kerja', F.menit(jml('menit_kerja'))), stat('Lembur', F.menit(jml('menit_lembur')))),
      aktifRows.length
        ? h('section', { class: 'card' }, aktifRows.map(x => h('div', { class: 'baris' },
            h('div', { class: 'avatar', style: `--h:${F.hue(x.name)}`, text: F.inisial(x.name) }),
            h('div', { class: 'isi' },
              h('b', { text: x.name }),
              h('span', { class: 'muted small', text: `Kerja ${F.menit(x.menit_kerja)}` }),
              h('div', { class: 'chips', style: 'margin-top:4px' },
                h('span', { class: 'chip ok', text: `Hadir ${x.hadir}x` }),
                x.telat ? h('span', { class: 'chip warn', text: `Telat ${x.telat}x` }) : null,
                x.menit_lembur ? h('span', { class: 'chip info', text: `Lembur ${F.menit(x.menit_lembur)}` }) : null,
                x.lupa ? h('span', { class: 'chip bad', text: `Lupa out ${x.lupa}x` }) : null)))))
        : kosong('calendar', 'Belum ada absensi di periode ini.'),
      btnWa, btnSalin, btnCsv, btnRinci);
  }

  // =====================================================
  // LEMBUR (OWNER)
  // =====================================================
  const M = { periode: null, list: [], data: null, memuat: false, galat: false };

  async function muatLembur() {
    M.memuat = true; M.galat = false;
    tampilLembur();
    try {
      M.list = await daftarPeriode();
      M.periode = M.periode || M.list[0];
      M.data = await panggil('rpc_owner_lembur', { p_periode: M.periode });
    } catch (e) { M.galat = true; }
    M.memuat = false;
    if (aktifIni('lembur')) tampilLembur();
  }

  function tampilLembur() {
    if (!aktifIni('lembur')) return;
    if (M.galat) return ganti(isi, kartuGalat('Gagal memuat data lembur.', muatLembur));
    if (M.memuat || !M.data) return ganti(isi, ...skel(4));
    const d = M.data;
    const bisa = d.bisa_dibayar && d.tarif > 0;
    const total = d.rekap.reduce((a, x) => a + Number(x.nominal), 0);
    const catatan = !d.bisa_dibayar ? 'Periode ini masih berjalan. Lembur bisa ditandai dibayar mulai hari terakhir periode (akhir bulan).'
      : d.tarif <= 0 ? 'Tarif lembur masih Rp 0. Atur dulu di menu Pengaturan sebelum menandai pembayaran.' : null;

    const bayar = async x => {
      if (!(await konfirmasi('Tandai dibayar', `Lembur ${x.name} periode ${labelPeriode(d.periode)}: ${F.menit(x.menit)} = ${rp(x.nominal)}. Setelah ditandai, absensi periode ini terkunci dan tidak bisa dikoreksi lagi.`, 'Ya, tandai dibayar'))) return;
      try {
        const r = await panggil('rpc_owner_bayar', { p_user: x.user_id, p_periode: d.periode });
        if (!r.ok) return Toast.tampil(pesanGalat(r), 'bad');
        Toast.tampil(`Tercatat dibayar ${rp(r.nominal)}`, 'ok');
        muatLembur();
      } catch (e) { Toast.tampil('Gagal menyimpan. Cek internet.', 'bad'); }
    };

    const bannerMati = ['PROBOX', 'GOKU'].filter(g => d.lembur_aktif && d.lembur_aktif[g] === false).map(g => {
      const w = d.waktu && d.waktu['lembur_' + g.toLowerCase()];
      return h('div', { class: 'banner warn' }, ikon('alert'),
        h('span', { text: `Lembur ${g} nonaktif${w ? ' sejak ' + F.tgl(w) + ' ' + F.jam(w) : ''}. Lembur yang sudah tercatat tetap bisa dibayar.` }));
    });

    ganti(isi,
      ...bannerMati,
      pilihPeriode(M.list, M.periode, p => { M.periode = p; muatLembur(); }),
      h('div', { class: 'grid2' }, stat('Tarif per jam', rp(d.tarif)), stat('Total lembur', rp(total))),
      catatan ? h('p', { class: 'muted small', text: catatan }) : null,
      d.rekap.length
        ? h('section', { class: 'card' }, d.rekap.map(x => h('div', { class: 'baris' },
            h('div', { class: 'avatar', style: `--h:${F.hue(x.name)}`, text: F.inisial(x.name) }),
            h('div', { class: 'isi' },
              h('b', { text: x.name }),
              h('span', { class: 'muted small', text: `${F.menit(x.menit)} · ${rp(x.nominal)}` }),
              h('div', { class: 'chips', style: 'margin-top:4px' },
                h('span', { class: `chip ${x.status === 'SUDAH_DIBAYAR' ? 'ok' : 'warn'}`, text: x.status === 'SUDAH_DIBAYAR' ? 'Sudah dibayar' : 'Belum dibayar' }),
                x.dibayar_pada ? h('span', { class: 'chip mute', text: F.tgl(x.dibayar_pada) }) : null)),
            x.status === 'BELUM_DIBAYAR' && bisa
              ? h('button', { class: 'btn kecil', type: 'button', text: 'Bayar', onclick: () => bayar(x) }) : null)))
        : kosong('clock', 'Tidak ada lembur di periode ini.'));
  }

  // =====================================================
  // PENGATURAN (OWNER)
  // =====================================================
  const C = { data: null, memuat: false, galat: false };
  const FIELD = [
    ['tarif_lembur_per_jam', 'Tarif lembur per jam (Rp)', 'Dipakai saat lembur ditandai dibayar.'],
    ['min_lembur_menit', 'Minimal lembur (menit)', 'Kelebihan kerja di bawah ini tidak dihitung lembur.'],
    ['max_lembur_jam', 'Maksimal lembur per sesi (jam)', null],
    ['cooldown_pulang_menit', 'Jeda Check-Out setelah Check-In (menit)', null],
    ['cooldown_masuk_jam', 'Jeda Check-In setelah Check-Out (jam)', null],
    ['tanggal_cutoff', 'Tanggal cut-off periode (1 sampai 28)', 'Mengubah ini menggeser pembagian periode berikutnya.']
  ];

  async function muatConfig() {
    C.memuat = true; C.galat = false;
    tampilConfig();
    try { C.data = await panggil('rpc_owner_config'); } catch (e) { C.galat = true; }
    C.memuat = false;
    if (aktifIni('config')) tampilConfig();
  }

  function tampilConfig() {
    if (!aktifIni('config')) return;
    if (C.galat) return ganti(isi, kartuGalat('Gagal memuat pengaturan.', muatConfig));
    if (C.memuat || !C.data) return ganti(isi, ...skel(4));
    const cfg = C.data.config || {};
    const inputs = {};
    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: 'Simpan pengaturan' });
    const form = h('div', { class: 'form' }, FIELD.map(([k, label, hint]) => {
      const i = h('input', { class: 'input', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '7' });
      i.value = cfg[k] ?? '';
      inputs[k] = i;
      return baris(label, i, hint);
    }));
    simpan.onclick = async () => {
      pesan.textContent = '';
      const ubah = {};
      for (const [k, label] of FIELD) {
        const v = inputs[k].value.trim();
        if (!/^[0-9]{1,7}$/.test(v)) return (pesan.textContent = `${label}: isi angka bulat`);
        if (k === 'tanggal_cutoff' && (+v < 1 || +v > 28)) return (pesan.textContent = 'Tanggal cut-off harus 1 sampai 28');
        if (v !== String(cfg[k])) ubah[k] = v;
      }
      if (!Object.keys(ubah).length) return (pesan.textContent = 'Tidak ada yang diubah');
      const r = await kirim('rpc_owner_config', { p_config: ubah }, simpan, 'Simpan pengaturan');
      if (!r) return;
      if (!r.ok) return (pesan.textContent = pesanGalat(r));
      C.data = r;
      Toast.tampil('Pengaturan tersimpan', 'ok');
      tampilConfig();
    };
    const lokasi = C.data.locations || [];

    const ubahLembur = async (g, aktifSekarang) => {
      const mau = !aktifSekarang;
      const ok = await konfirmasi(mau ? `Nyalakan lembur ${g}?` : `Matikan lembur ${g}?`,
        mau ? 'Berlaku untuk absensi setelah ini.'
            : 'Berlaku untuk absensi setelah ini. Lembur yang sudah tercatat tidak berubah.',
        mau ? 'Ya, nyalakan' : 'Ya, matikan');
      if (!ok) return;
      try {
        const r = await panggil('rpc_owner_config', { p_config: { ['lembur_' + g.toLowerCase()]: mau ? '1' : '0' } });
        if (!r.ok) return Toast.tampil(pesanGalat(r), 'bad');
        C.data = r;
        Toast.tampil(`Lembur ${g} ${mau ? 'dinyalakan' : 'dimatikan'}`, 'ok');
        tampilConfig();
      } catch (e) { Toast.tampil('Gagal menyimpan. Cek internet.', 'bad'); }
    };
    const kartuLembur = g => {
      const key = 'lembur_' + g.toLowerCase();
      const on = String(cfg[key] ?? '1') !== '0';
      const w = C.data.waktu && C.data.waktu[key];
      const daftar = (C.data.shifts || []).filter(x => x.grup === g).map(x => x.name).join(', ') || '-';
      const tombol = h('button', {
        type: 'button', 'aria-label': `Lembur ${g} ${on ? 'aktif' : 'nonaktif'}`, 'aria-pressed': String(on),
        style: `width:48px;height:48px;border-radius:50%;border:0;flex:none;cursor:pointer;color:#fff;display:grid;place-items:center;background:${on ? '#16a34a' : '#9ca3af'}`,
        onclick: () => ubahLembur(g, on)
      });
      tombol.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v8"/><path d="M6.6 6.8a8 8 0 1 0 10.8 0"/></svg>';
      return h('div', { class: 'baris' },
        h('div', { class: 'isi' },
          h('b', { text: g }),
          h('span', { class: 'muted small', text: daftar }),
          h('span', { class: `small ${on ? 't-teal' : 't-warn'}`, text: on ? 'Lembur aktif' : `Dimatikan${w ? ' ' + F.tgl(w) + ' ' + F.jam(w) : ''}` })),
        tombol);
    };

    ganti(isi,
      h('h3', { text: 'Lembur per grup', style: 'margin:0' }),
      h('section', { class: 'card' }, kartuLembur('PROBOX'), kartuLembur('GOKU')),
      h('h3', { text: 'Aturan absensi', style: 'margin:12px 0 0' }), form, pesan, simpan,
      h('h3', { text: 'Lokasi kantor', style: 'margin:12px 0 0' }),
      lokasi.length
        ? h('section', { class: 'card' }, lokasi.map(l => h('button', { class: 'baris item', type: 'button', onclick: () => formLokasi(l) },
            h('div', { class: 'avatar', style: '--h:170' }, ikon('pin')),
            h('div', { class: 'isi' },
              h('b', { text: l.name }),
              h('span', { class: 'muted small', text: `${Number(l.lat).toFixed(5)}, ${Number(l.lng).toFixed(5)}` }),
              h('span', { class: 'muted small', text: `Radius ${l.radius_meter} m · akurasi maks ${l.max_accuracy_meter} m` })),
            h('div', { class: 'kanan' }, ikon('edit', 'muted')))))
        : kosong('pin', 'Belum ada lokasi kantor.'));
  }

  function formLokasi(l) {
    const lat = teksInput(String(l.lat), 'Latitude', 20);
    const lng = teksInput(String(l.lng), 'Longitude', 20);
    lat.inputMode = lng.inputMode = 'decimal';
    const rad = teksInput(String(l.radius_meter), 'Radius (meter)', 5);
    const akur = teksInput(String(l.max_accuracy_meter), 'Akurasi maksimal (meter)', 4);
    rad.inputMode = akur.inputMode = 'numeric';
    const info = h('p', { class: 'muted small', text: 'Berdiri di titik tengah kantor lalu ketuk "Ambil lokasi saya sekarang".' });
    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const ambil = h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Ambil lokasi saya sekarang' });
    ambil.onclick = () => {
      if (!navigator.geolocation) return (pesan.textContent = 'Browser tidak mendukung GPS');
      ambil.disabled = true; ambil.textContent = 'Mencari sinyal GPS…'; pesan.textContent = '';
      navigator.geolocation.getCurrentPosition(p => {
        lat.value = p.coords.latitude.toFixed(7);
        lng.value = p.coords.longitude.toFixed(7);
        info.textContent = `Terambil dengan akurasi ±${Math.round(p.coords.accuracy)} m.` + (p.coords.accuracy > 30 ? ' Kurang akurat, coba di area terbuka.' : '');
        ambil.disabled = false; ambil.textContent = 'Ambil lokasi saya sekarang';
      }, e => {
        pesan.textContent = e.code === 1 ? 'Izin lokasi ditolak' : 'Lokasi tidak terbaca, pastikan GPS aktif';
        ambil.disabled = false; ambil.textContent = 'Ambil lokasi saya sekarang';
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    };
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: 'Simpan lokasi' });
    simpan.onclick = async () => {
      pesan.textContent = '';
      const la = parseFloat(lat.value.replace(',', '.')), ln = parseFloat(lng.value.replace(',', '.'));
      const rd = parseInt(rad.value, 10), ak = parseInt(akur.value, 10);
      if (!(la >= -90 && la <= 90) || !(ln >= -180 && ln <= 180)) return (pesan.textContent = 'Koordinat tidak valid');
      if (!(rd > 0) || !(ak > 0)) return (pesan.textContent = 'Radius dan akurasi harus lebih dari 0');
      const r = await kirim('rpc_owner_lokasi', { p_id: l.id, p_lat: la, p_lng: ln, p_radius: rd, p_max_akurasi: ak }, simpan, 'Simpan lokasi');
      if (!r) return;
      if (!r.ok) return (pesan.textContent = pesanGalat(r));
      tutup();
      Toast.tampil('Lokasi tersimpan', 'ok');
      muatConfig();
    };
    const tutup = Sheet.buka('Lokasi: ' + l.name, h('div', { class: 'form' },
      ambil, info, h('div', { class: 'grid2' }, baris('Latitude', lat), baris('Longitude', lng)),
      h('div', { class: 'grid2' }, baris('Radius (m)', rad), baris('Akurasi maks (m)', akur)), pesan, simpan));
  }

  // =====================================================
  // AUDIT LOG & BACKUP (OWNER)
  // =====================================================
  const A = { logs: [], offset: 0, habis: false, memuat: false, galat: false };
  const AKSI = {
    KOREKSI_ABSEN: 'Koreksi absensi', TAMBAH_USER: 'Tambah user', UBAH_USER: 'Ubah user', HAPUS_USER: 'Hapus user',
    NONAKTIFKAN_USER: 'Nonaktifkan user', HAPUS_HP: 'Cabut perangkat', SIMPAN_SHIFT: 'Simpan shift', GANTI_PIN: 'Ganti PIN',
    UBAH_CONFIG: 'Ubah pengaturan', UBAH_LOKASI: 'Ubah lokasi', BAYAR_LEMBUR: 'Bayar lembur', FULL_BACKUP: 'Backup lengkap',
    AUTO_LUPA_CHECKOUT: 'Otomatis: lupa check-out'
  };

  async function muatAudit(reset) {
    if (reset) { A.logs = []; A.offset = 0; A.habis = false; }
    A.memuat = true; A.galat = false;
    tampilAudit();
    try {
      const r = await panggil('rpc_owner_audit', { p_offset: A.offset });
      A.logs.push(...r.logs);
      A.offset += r.logs.length;
      A.habis = r.logs.length < 100;
    } catch (e) { A.galat = true; }
    A.memuat = false;
    if (aktifIni('audit')) tampilAudit();
  }

  async function backup(tombol) {
    tombol.disabled = true; tombol.textContent = 'Menyiapkan…';
    try {
      const r = await panggil('rpc_owner_backup');
      if (!r.ok) throw new Error('gagal');
      unduh(`progo-backup-${tglStamp()}.json`, JSON.stringify(r, null, 2), 'application/json');
      Toast.tampil('Backup terunduh', 'ok');
      A.logs = []; A.offset = 0;
    } catch (e) { Toast.tampil('Gagal membuat backup', 'bad'); }
    tombol.disabled = false; tombol.textContent = 'Unduh backup lengkap (JSON)';
  }

  function detailAudit(x) {
    const blok = (judul, v) => v == null ? null : h('div', {}, h('b', { class: 'small', text: judul }),
      h('pre', { style: 'white-space:pre-wrap;word-break:break-word;font-size:12px;background:var(--card2);padding:10px;border-radius:12px;margin:4px 0 0', text: JSON.stringify(v, null, 2) }));
    Sheet.buka(AKSI[x.action] || x.action, h('div', { class: 'form' },
      h('div', { class: 'bagi' }, h('span', { class: 'muted', text: 'Oleh' }), h('b', { text: x.actor || 'Sistem' })),
      h('div', { class: 'bagi' }, h('span', { class: 'muted', text: 'Waktu' }), h('b', { text: `${F.tgl(x.created_at)} ${F.jam(x.created_at)}` })),
      x.target_table ? h('div', { class: 'bagi' }, h('span', { class: 'muted', text: 'Data' }), h('b', { text: x.target_table })) : null,
      x.reason ? h('div', {}, h('b', { class: 'small', text: 'Alasan' }), h('p', { text: x.reason, style: 'margin:4px 0 0' })) : null,
      blok('Sebelum', x.old_data), blok('Sesudah', x.new_data)));
  }

  function tampilAudit() {
    if (!aktifIni('audit')) return;
    const btn = h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Unduh backup lengkap (JSON)' });
    btn.onclick = () => backup(btn);
    const kepala = [h('p', { class: 'muted small', text: 'Backup berisi semua data kecuali PIN dan token perangkat. Simpan di tempat aman.' }), btn,
      h('h3', { text: 'Audit log', style: 'margin:12px 0 0' })];
    if (A.galat) return ganti(isi, ...kepala, kartuGalat('Gagal memuat audit log.', () => muatAudit(false)));
    if (!A.logs.length && A.memuat) return ganti(isi, ...kepala, ...skel(4));
    ganti(isi, ...kepala,
      A.logs.length
        ? h('section', { class: 'card' }, A.logs.map(x => h('button', { class: 'baris item', type: 'button', onclick: () => detailAudit(x) },
            h('div', { class: 'isi' },
              h('b', { text: AKSI[x.action] || x.action }),
              h('span', { class: 'muted small', text: `${x.actor || 'Sistem'} · ${F.tgl(x.created_at)} ${F.jam(x.created_at)}` }),
              x.reason ? h('span', { class: 'muted small', text: x.reason }) : null),
            h('div', { class: 'kanan' }, ikon('chevron', 'muted')))))
        : kosong('shield', 'Belum ada catatan.'),
      !A.habis && A.logs.length ? h('button', { class: 'btn lebar sekunder', type: 'button', text: A.memuat ? 'Memuat…' : 'Muat lebih banyak', disabled: A.memuat, onclick: () => muatAudit(false) }) : null);
  }

  // =====================================================
  // KERANGKA
  // =====================================================
  function tampilMenu() {
    bar.replaceChildren(...MENU.filter(m => !m.owner || owner()).map(m => h('button', {
      type: 'button', class: m.id === menu ? 'aktif' : '',
      onclick: () => { menu = m.id; tampilMenu(); }
    }, m.owner ? ikon('lock') : null, m.label)));
    bar.querySelector('.aktif')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    ganti(isi, ...skel(1));
    if (menu === 'koreksi') muatKoreksi();
    else if (menu === 'user') muatUser();
    else if (menu === 'shift') muatShift();
    else if (menu === 'laporan') muatLaporan();
    else if (menu === 'lembur') muatLembur();
    else if (menu === 'config') muatConfig();
    else if (menu === 'audit') muatAudit(true);
  }

  function tampil(el) {
    root = el;
    hidup = true;
    D = null;
    bar = h('div', { class: 'submenu' });
    isi = h('div', { class: 'tab' });
    root.replaceChildren(
      h('div', {}, h('h2', { text: 'Panel Admin' }),
        h('span', { class: 'muted small', text: `Masuk sebagai ${owner() ? 'Owner' : 'Admin'}` })),
      bar, isi);
    tampilMenu();
  }
  function tutup() { hidup = false; }

  return { tampil, tutup };
})();
