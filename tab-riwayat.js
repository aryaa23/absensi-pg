// Tab Riwayat & Lembur: ringkasan periode, rincian lembur + status bayar, histori absensi
const TabRiwayat = (() => {
  let root, data = null, periode = null, hidup = false, galat = false, memuat = false;

  const STATUS = {
    AKTIF: { teks: 'Bekerja', kelas: 'ok' },
    SELESAI: { teks: 'Selesai', kelas: 'info' },
    LUPA_CHECKOUT: { teks: 'Lupa out', kelas: 'bad' }
  };
  const hari = ts => new Date(ts).toLocaleDateString('id-ID', { timeZone: TZ, day: 'numeric' });
  const bulan = ts => new Date(ts).toLocaleDateString('id-ID', { timeZone: TZ, month: 'short' });
  const hariPendek = ts => new Date(ts).toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'short' });

  async function muat() {
    memuat = true;
    galat = false;
    render();
    try {
      const r = await panggil('rpc_riwayat', { p_periode: periode });
      if (!hidup) return;
      data = r;
      periode = r.periode;
    } catch (e) {
      galat = true;
    } finally {
      memuat = false;
    }
    render();
  }

  const blokTgl = ts => h('div', { class: 'tgl-blok' }, h('b', { text: hari(ts) }), h('span', { text: bulan(ts) }));

  function detail(x) {
    const s = STATUS[x.status] || STATUS.SELESAI;
    const baris = (a, b, kelas) => h('div', { class: 'bagi' }, h('span', { class: 'muted', text: a }), h('b', { class: kelas || '', text: b }));
    Sheet.buka('Detail absensi', h('div', { class: 'ringkas' },
      h('div', { class: 'row-between' }, h('b', { text: F.tglPanjang(x.check_in_at) }), h('span', { class: `chip ${s.kelas}`, text: s.teks })),
      baris('Shift', x.shift),
      baris('Masuk', F.jam(x.check_in_at)),
      baris('Pulang', x.check_out_at ? F.jam(x.check_out_at) : '—'),
      baris('Jam kerja', x.status === 'AKTIF' ? 'Berjalan' : F.menit(x.menit_kerja)),
      baris('Telat', x.menit_telat > 0 ? F.menit(x.menit_telat) : 'Tidak telat', x.menit_telat > 0 ? 't-warn' : ''),
      baris('Lembur', x.menit_lembur > 0 ? '+' + F.menit(x.menit_lembur) : '—', x.menit_lembur > 0 ? 't-teal' : ''),
      x.lembur_ditahan > 0 ? baris('Lembur nonaktif', `${F.menit(x.lembur_ditahan)} tidak dihitung`, 't-warn') : null,
      x.keterangan ? h('p', { class: 'muted', text: 'Keterangan: ' + x.keterangan }) : null,
      x.status === 'LUPA_CHECKOUT'
        ? h('div', { class: 'banner warn' }, ikon('alert'), h('span', { text: 'Kamu lupa Check-Out di sesi ini, jam kerja dihitung 0. Minta Admin mengoreksi jam pulang.' }))
        : null));
  }

  function skeleton() {
    return [h('div', { class: 'skel', style: 'height:150px' }), h('div', { class: 'skel', style: 'height:120px' }), h('div', { class: 'skel', style: 'height:240px' })];
  }

  function render() {
    if (!hidup) return;
    if (!data && memuat) { root.replaceChildren(...skeleton()); return; }
    if (!data) {
      root.replaceChildren(h('div', { class: 'card kosong' }, ikon('alert'), h('p', { text: 'Gagal memuat riwayat.' }),
        h('button', { class: 'btn', type: 'button', text: 'Coba lagi', onclick: muat })));
      return;
    }

    const r = data.ringkasan;
    const pilih = h('select', { class: 'input', 'aria-label': 'Pilih periode', onchange: e => { periode = e.target.value; muat(); } },
      data.daftar_periode.map(p => h('option', { value: p, text: F.periode ? F.periode(p) : p })));
    pilih.value = periode;

    const stat = (label, nilai, kelas) => h('section', { class: 'card stat' },
      h('div', { class: 'label', text: label }), h('div', { class: `nilai ${kelas || ''}`, text: nilai }));

    const lemburList = data.histori.filter(x => x.menit_lembur > 0);
    const dibayar = data.status_bayar === 'SUDAH_DIBAYAR';

    const bagianBawah = memuat ? skeleton().slice(1) : [
      h('section', { class: 'card' },
        h('div', { class: 'row-between' },
          h('h3', { text: 'Rincian Lembur', style: 'margin:0' }),
          r.menit_lembur > 0 ? h('span', { class: `chip ${dibayar ? 'ok' : 'warn'}`, text: dibayar ? 'Sudah dibayar' : 'Belum dibayar' }) : null),
        lemburList.length
          ? h('div', { style: 'margin-top:6px' },
              lemburList.map(x => h('div', { class: 'baris' },
                blokTgl(x.check_in_at),
                h('div', { class: 'isi' }, h('b', { text: `${hariPendek(x.check_in_at)}, ${F.tgl(x.check_in_at).split(', ').pop()}` }), h('span', { class: 'muted small', text: x.shift })),
                h('div', { class: 'kanan' }, h('b', { class: 't-teal', text: '+' + F.menit(x.menit_lembur) }), h('span', { class: 'muted small', text: `${x.menit_lembur} menit` })))),
              h('div', { class: 'bagi' }, h('b', { text: 'Total lembur' }), h('b', { class: 't-teal', text: `${F.menit(r.menit_lembur)} (${r.menit_lembur} menit)` })))
          : h('div', { class: 'kosong' }, h('p', { text: 'Belum ada lembur di periode ini.' }))),
      h('section', { class: 'card' },
        h('h3', { text: 'Histori Absensi' }),
        data.histori.length
          ? data.histori.map(x => {
              const s = STATUS[x.status] || STATUS.SELESAI;
              return h('button', { class: 'baris item', type: 'button', onclick: () => detail(x) },
                blokTgl(x.check_in_at),
                h('div', { class: 'isi' },
                  h('b', { text: x.shift }),
                  h('span', { class: 'muted small', text: `${F.jam(x.check_in_at)} → ${x.check_out_at ? F.jam(x.check_out_at) : '…'}` }),
                  h('div', { class: 'chips', style: 'margin-top:4px' },
                    x.status !== 'SELESAI' ? h('span', { class: `chip ${s.kelas}`, text: s.teks }) : null,
                    x.menit_telat > 0 ? h('span', { class: 'chip warn', text: `Telat ${F.menit(x.menit_telat)}` }) : null,
                    x.menit_lembur > 0 ? h('span', { class: 'chip ok', text: `+${F.menit(x.menit_lembur)}` }) : null,
                    x.lembur_ditahan > 0 ? h('span', { class: 'chip mute', text: 'Lembur nonaktif' }) : null)),
                h('div', { class: 'kanan' }, h('b', { text: x.status === 'AKTIF' ? '…' : F.menit(x.menit_kerja) }), ikon('chevron', 'muted')));
            })
          : h('div', { class: 'kosong' }, ikon('calendar'), h('p', { text: 'Belum ada absensi di periode ini.' })))
    ];

    root.replaceChildren(
      h('div', { class: 'row-between' }, h('h2', { text: 'Riwayat & Lembur' })),
      pilih,
      h('div', { class: 'grid2' },
        stat('Total Hadir', `${r.hadir}x`),
        stat('Menit Telat', F.menit(r.menit_telat), r.menit_telat > 0 ? 't-warn' : ''),
        stat('Jam Kerja', F.menit(r.menit_kerja)),
        stat('Total Lembur', F.menit(r.menit_lembur), r.menit_lembur > 0 ? 't-teal' : '')),
      ...bagianBawah);
  }

  function tampil(el) {
    root = el;
    hidup = true;
    data = null; periode = null;
    muat();
  }
  function tutup() { hidup = false; }
  return { tampil, tutup };
})();

// Nama periode (YYYY-MM -> "Desember 2026")
F.periode = p => {
  const [y, m] = String(p).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('id-ID', { timeZone: 'UTC', month: 'long', year: 'numeric' });
};
