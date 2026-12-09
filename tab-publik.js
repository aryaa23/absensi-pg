// Tab Publik: papan kehadiran hari ini (tanpa PIN, GPS, telat, maupun lembur)
const TabPublik = (() => {
  let root, data = null, filter = 'semua', timer = null, hidup = false, galat = false, memuat = false;

  const STATUS = {
    AKTIF: { teks: 'Bekerja', kelas: 'ok', urut: 0 },
    SELESAI: { teks: 'Pulang', kelas: 'info', urut: 1 },
    LUPA_CHECKOUT: { teks: 'Lupa out', kelas: 'warn', urut: 2 },
    BELUM_ABSEN: { teks: 'Belum absen', kelas: 'mute', urut: 3 }
  };

  async function muat() {
    if (memuat) return;
    memuat = true;
    try {
      const r = await panggil('rpc_publik');
      if (!hidup) return;
      data = r;
      galat = false;
    } catch (e) {
      if (!data) galat = true;
    } finally {
      memuat = false;
    }
    render();
  }

  const waktu = x => {
    if (x.status === 'BELUM_ABSEN' || !x.jam_masuk) return '—';
    if (x.status === 'AKTIF') return `${x.jam_masuk} → …`;
    return `${x.jam_masuk} → ${x.jam_pulang || '?'}`;
  };

  function skeleton() {
    return h('div', { class: 'tab' },
      h('div', { class: 'skel', style: 'height:64px' }),
      h('div', { class: 'skel', style: 'height:110px' }),
      h('div', { class: 'skel', style: 'height:56px' }),
      h('div', { class: 'skel', style: 'height:260px' }));
  }

  function render() {
    if (!hidup) return;
    if (!data) {
      root.replaceChildren(galat
        ? h('div', { class: 'card kosong' }, ikon('alert'), h('p', { text: 'Gagal memuat papan kehadiran.' }),
            h('button', { class: 'btn', type: 'button', text: 'Coba lagi', onclick: () => { galat = false; render(); muat(); } }))
        : skeleton());
      return;
    }

    const me = penggunaIni();
    const total = data.hadir + data.belum;
    const pct = total ? Math.round(data.hadir / total * 100) : 0;
    const urut = [...data.daftar].sort((a, b) =>
      (STATUS[a.status]?.urut ?? 9) - (STATUS[b.status]?.urut ?? 9) || a.name.localeCompare(b.name, 'id'));
    const tampilan = urut.filter(x =>
      filter === 'semua' ? true : filter === 'hadir' ? x.status === 'AKTIF' : x.status === 'SELESAI');
    const nKerja = data.daftar.filter(x => x.status === 'AKTIF').length;
    const nPulang = data.daftar.filter(x => x.status === 'SELESAI').length;

    const stat = (label, nilai, kelas) => h('div', { class: 'stat' },
      h('div', { class: 'label', text: label }), h('div', { class: `nilai ${kelas}`, text: String(nilai) }));
    const tab = (id, label, n) => h('button', {
      type: 'button', class: filter === id ? 'aktif' : '', text: `${label} (${n})`,
      onclick: () => { filter = id; render(); }
    });

    const baris = tampilan.map(x => {
      const s = STATUS[x.status] || STATUS.BELUM_ABSEN;
      return h('div', { class: 'baris' },
        h('div', { class: 'avatar', style: `--h:${F.hue(x.name)}`, text: F.inisial(x.name) }),
        h('div', { class: 'isi' },
          h('b', { text: x.name + (x.name === me?.name ? ' (Kamu)' : '') }),
          h('span', { class: 'muted small', text: [x.division, x.shift].filter(Boolean).join(' · ') || '—' })),
        h('div', { class: 'kanan' },
          h('span', { class: `chip ${s.kelas}` }, x.status === 'AKTIF' ? h('i', { class: 'dot' }) : null, s.teks),
          h('span', { class: 'muted small', text: waktu(x) })));
    });

    root.replaceChildren(
      h('div', { class: 'row-between' },
        h('div', {}, h('h2', { text: 'Papan Kehadiran' }),
          h('span', { class: 'muted small', text: F.tglPanjang(Date.parse(data.tanggal + 'T12:00:00+07:00')) })),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Segarkan', onclick: muat }, ikon('refresh'))),
      h('section', { class: 'card' },
        h('div', { class: 'grid2' }, stat('Sudah hadir', data.hadir, 't-ok'), stat('Belum absen', data.belum, '')),
        h('div', { class: 'bar', style: 'margin-top:14px' }, h('i', { style: `width:${pct}%` })),
        h('p', { class: 'muted small', style: 'margin-top:8px', text: `${pct}% sudah hadir hari ini` })),
      h('div', { class: 'seg' }, tab('semua', 'Semua', data.daftar.length), tab('hadir', 'Hadir', nKerja), tab('pulang', 'Pulang', nPulang)),
      h('section', { class: 'card' },
        baris.length ? baris : h('div', { class: 'kosong' }, ikon('users'), h('p', { text: 'Tidak ada data untuk filter ini.' }))));
  }

  const onVis = () => { if (document.visibilityState === 'visible' && hidup) muat(); };

  function tampil(el) {
    root = el;
    hidup = true;
    data = null; galat = false;
    root.classList.add('tab');
    render();
    muat();
    timer = setInterval(muat, 60000);
    document.addEventListener('visibilitychange', onVis);
  }

  function tutup() {
    hidup = false;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVis);
  }

  return { tampil, tutup };
})();
