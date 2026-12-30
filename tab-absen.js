// Tab Absen: jam server, GPS real-time, pilih shift, keterangan, Check-In / Check-Out dengan sheet konfirmasi
const TabAbsen = (() => {
  let root, st = null, pos = null, gpsState = 'cari', watchId = null, timer = null;
  let hidup = false, sedangMuat = false, gagalAwal = false, shiftId = null, ket = '', cdKey = '', cdAt = 0;
  const ref = {};
  const RING = 276.46; // keliling lingkaran r=44

  // ---------- util ----------
  const hav = (a, b, c, d) => {
    const rad = x => x * Math.PI / 180;
    const x = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(x)));
  };
  const daftarShift = () => st?.shifts || [];
  const cariShift = id => daftarShift().find(s => s.id === id);
  const targetMenit = s => s?.target_menit || (s?.type === 'TETAP' ? 540 : 480);
  const jamShift = s => !s ? '' : s.type === 'TETAP'
    ? `${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)} · ${targetMenit(s) / 60} jam`
    : `Fleksibel · ${targetMenit(s) / 60} jam`;
  const sama = (a, b) => F.tgl(a) === F.tgl(b);

  // ---------- GPS ----------
  function mulaiGps(reset) {
    if (watchId != null) navigator.geolocation?.clearWatch(watchId);
    watchId = null;
    if (!navigator.geolocation) { gpsState = 'tak_didukung'; return; }
    if (reset) pos = null;
    gpsState = pos ? 'ok' : 'cari';
    watchId = navigator.geolocation.watchPosition(
      p => {
        gpsState = 'ok';
        pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
        renderGps(); renderAksi(Clock.now());
      },
      e => {
        if (e.code === 1) gpsState = 'ditolak'; else if (!pos) gpsState = 'galat';
        renderGps(); renderAksi(Clock.now());
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }

  function ambilPosisi() {
    return new Promise(res => {
      if (!navigator.geolocation) return res({ ok: false, pesan: 'Browser tidak mendukung GPS' });
      navigator.geolocation.getCurrentPosition(
        p => res({ ok: true, lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        e => res({ ok: false, pesan: e.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini.' : 'Lokasi tidak terbaca. Pastikan GPS aktif lalu coba lagi.' }),
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 });
    });
  }

  // urutan cek sama dengan server: akurasi dulu, baru radius
  function nilaiGps() {
    if (gpsState === 'tak_didukung') return { kode: 'galat', teks: 'Browser tidak mendukung GPS' };
    if (gpsState === 'ditolak') return { kode: 'galat', teks: 'Izin lokasi ditolak' };
    if (!pos) return { kode: gpsState === 'galat' ? 'galat' : 'cari', teks: gpsState === 'galat' ? 'GPS tidak aktif / tanpa sinyal' : 'Mencari sinyal GPS…' };
    if (!st) return { kode: 'cari', teks: 'Memuat…' };
    let l = null;
    for (const x of st.locations || []) {
      const d = hav(pos.lat, pos.lng, x.lat, x.lng);
      if (!l || d < l.jarak) l = { ...x, jarak: d };
    }
    if (!l) return { kode: 'galat', teks: 'Lokasi kantor belum diatur' };
    const dasar = { jarak: Math.round(l.jarak), radius: l.radius, acc: Math.round(pos.acc), nama: l.name };
    if (pos.acc > l.max_accuracy) return { ...dasar, kode: 'lemah', teks: 'Sinyal GPS lemah' };
    if (l.jarak > l.radius) return { ...dasar, kode: 'luar', teks: 'Di luar radius kantor' };
    return { ...dasar, kode: 'ok', teks: 'Dalam radius kantor' };
  }

  function alasanGps(g) {
    if (g.kode === 'cari') return 'Menunggu sinyal GPS…';
    if (g.kode === 'lemah') return `GPS lemah (±${g.acc} m), pindah ke area terbuka`;
    if (g.kode === 'luar') return `Di luar radius (${g.jarak} m dari kantor)`;
    return g.teks;
  }

  // ---------- data ----------
  async function muat() {
    if (sedangMuat) return;
    sedangMuat = true;
    try {
      const r = await panggil('rpc_status');
      if (!hidup) return;
      st = r;
      gagalAwal = false;
      Clock.set(r.server_time);
      if (!shiftId || !cariShift(shiftId)) {
        shiftId = cariShift(r.default_shift_id) ? r.default_shift_id : (r.shifts?.[0]?.id ?? null);
      }
    } catch (e) {
      if (!st) gagalAwal = true;
    } finally {
      sedangMuat = false;
    }
    if (hidup) renderSemua();
  }

  // ---------- keadaan tombol utama ----------
  function aksiSekarang(now) {
    if (!st) return { mode: null, aktif: false, label: gagalAwal ? 'Gagal memuat' : 'Memuat…', sub: gagalAwal ? 'Periksa internet lalu tekan Muat ulang' : '' };
    const g = nilaiGps();
    if (!st.sesi || st.lupa_checkout) {
      if (!st.bisa_check_in) {
        const sisa = st.check_in_dibuka ? Date.parse(st.check_in_dibuka) - now : 0;
        return { mode: 'in', aktif: false, label: 'Check-In', sub: sisa > 0 ? `Dibuka lagi dalam ${F.hitung(sisa)}` : 'Memeriksa…', cd: st.check_in_dibuka };
      }
      if (g.kode !== 'ok') return { mode: 'in', aktif: false, label: 'Check-In', sub: alasanGps(g) };
      return { mode: 'in', aktif: true, label: 'Check-In', sub: 'Ketuk untuk konfirmasi' };
    }
    if (!st.bisa_check_out) {
      const sisa = Date.parse(st.check_out_dibuka) - now;
      return { mode: 'out', aktif: false, label: 'Check-Out', sub: sisa > 0 ? `Tunggu ${F.hitung(sisa)}` : 'Memeriksa…', cd: st.check_out_dibuka };
    }
    if (g.kode !== 'ok') return { mode: 'out', aktif: false, label: 'Check-Out', sub: alasanGps(g) };
    return { mode: 'out', aktif: true, label: 'Check-Out', sub: 'Ketuk untuk konfirmasi' };
  }

  // ---------- render ----------
  function renderSemua() { const now = Clock.now(); renderHeroWaktu(now); renderSesi(now); renderGps(); renderAksi(now); }

  function renderHeroWaktu(now) {
    ref.tanggal.textContent = F.tglPanjang(now);
    ref.jam.textContent = F.jamDetik(now);
  }

  function renderSesi(now) {
    if (!st) {
      ref.chip.className = 'chip mute';
      ref.chip.replaceChildren(gagalAwal ? 'Gagal memuat' : 'Memuat…');
      ref.blokSesi.hidden = true; ref.terakhir.hidden = true;
      return;
    }
    const s = st.sesi, t = st.terakhir;
    ref.blokSesi.hidden = !s;
    ref.terakhir.hidden = !!s || !t;

    if (s) {
      const mnt = (now - Date.parse(s.check_in_at)) / 60000;
      const target = targetMenit(cariShift(s.shift_id));
      const min = st.config?.min_lembur_menit ?? 30;
      ref.elapsed.textContent = F.durasi(now - Date.parse(s.check_in_at));
      ref.bar.style.width = Math.min(100, mnt / target * 100) + '%';
      ref.barWrap.classList.toggle('lembur', mnt > target);
      ref.metaSesi.textContent = `${s.shift_name || ''} · Masuk ${F.jam(s.check_in_at)} · Target pulang ${F.jam(s.target_pulang)}`;
      const lebih = Math.floor(mnt - target);
      let extra;
      if (st.lupa_checkout) extra = `Melewati batas wajar pulang (${F.jam(s.batas_lupa)})`;
      else if (lebih > 0) extra = `Lebih ${F.menit(lebih)} dari target${s.lembur_aktif === false ? ' · lembur nonaktif' : lebih < min ? ` · lembur dihitung mulai ${min} menit` : ' · terhitung lembur'}`;
      else extra = `Sisa ${F.menit(Math.ceil(target - mnt))} menuju target`;
      if (s.menit_telat > 0) extra = `Telat ${F.menit(s.menit_telat)} · ${extra}`;
      ref.extra.textContent = extra;
      ref.chip.className = 'chip ' + (st.lupa_checkout ? 'bad' : 'ok');
      ref.chip.replaceChildren(...(st.lupa_checkout ? ['Lupa Check-Out'] : [h('i', { class: 'dot' }), 'Sedang bekerja']));
      return;
    }
    if (t && t.status === 'SELESAI' && t.check_out_at && sama(t.check_out_at, now)) {
      ref.chip.className = 'chip info';
      ref.chip.replaceChildren('Sudah pulang');
    } else {
      ref.chip.className = 'chip mute';
      ref.chip.replaceChildren('Belum check-in');
    }
    ref.terakhir.textContent = t
      ? `Sesi terakhir: ${F.tgl(t.check_in_at)} · ${F.jam(t.check_in_at)} → ${t.check_out_at ? F.jam(t.check_out_at) : '—'}` +
        (t.status === 'LUPA_CHECKOUT' ? ' · Lupa Check-Out' : ` · ${F.menit(t.total_kerja_menit)}` + (t.total_lembur_menit > 0 ? ` · lembur ${F.menit(t.total_lembur_menit)}` : ''))
      : '';
  }

  function renderGps() {
    if (!hidup) return;
    const g = nilaiGps();
    let pct = 0.05;
    if (g.jarak != null) pct = g.jarak <= g.radius ? 1 : Math.max(0.06, g.radius / g.jarak);
    ref.ring.className = 'ring ' + ({ ok: 'ok', lemah: 'warn', luar: 'bad', galat: 'bad' }[g.kode] || '');
    ref.ringIsi.style.strokeDashoffset = String(RING * (1 - pct));
    ref.jarak.textContent = g.jarak != null ? String(g.jarak) : '–';
    ref.jarakSatuan.textContent = g.jarak != null ? 'meter' : '';
    ref.gpsJudul.textContent = g.teks;
    const warnaAcc = g.kode === 'lemah' ? 'warn' : 'mute';
    ref.gpsMeta.replaceChildren(
      ...(g.acc != null ? [h('span', { class: `chip ${warnaAcc}`, text: `Akurasi ±${g.acc} m` })] : []),
      ...(g.radius != null ? [h('span', { class: 'chip mute', text: `Radius ${g.radius} m` })] : []),
      ...(g.nama ? [h('span', { class: 'chip mute', text: g.nama })] : []));
    ref.gpsHint.textContent = {
      galat: 'Aktifkan GPS dan izinkan lokasi untuk situs ini di pengaturan browser, lalu tekan Perbarui.',
      lemah: 'Pindah ke area terbuka dan tunggu sinyal membaik.',
      luar: 'Dekati titik kantor sampai lingkaran berwarna hijau.',
      cari: 'Membaca lokasi…'
    }[g.kode] || '';
    ref.gpsHint.hidden = !ref.gpsHint.textContent;
  }

  function renderAksi(now) {
    if (!hidup) return;
    const a = aksiSekarang(now);
    ref.btn.disabled = !a.aktif;
    ref.btn.className = 'aksi' + (a.mode === 'out' ? ' pulang' : '');
    ref.btnLabel.textContent = a.label;
    ref.btnSub.textContent = a.sub || '';
    ref.btnSub.hidden = !a.sub;
    ref.muatUlang.hidden = !gagalAwal;
    ref.lupa.hidden = !st?.lupa_checkout;

    // tarik status baru begitu hitung mundur habis (ulang tiap 3 detik jika server belum membuka)
    if (a.cd && Date.parse(a.cd) - now <= 0 && (cdKey !== a.cd || now - cdAt > 3000)) {
      cdKey = a.cd; cdAt = now; muat();
    }

    const terkunci = !!st?.sesi && !st.lupa_checkout;
    const s = terkunci ? cariShift(st.sesi.shift_id) : cariShift(shiftId);
    ref.shiftNama.textContent = s?.name || (st ? 'Belum ada shift aktif' : '…');
    ref.shiftJam.textContent = jamShift(s);
    ref.shiftBtn.disabled = terkunci || daftarShift().length < 2;
    ref.shiftPanah.hidden = ref.shiftBtn.disabled;
  }

  function perbarui() {
    if (!hidup) return;
    const now = Clock.now();
    renderHeroWaktu(now); renderSesi(now); renderAksi(now);
  }

  // ---------- aksi ----------
  function bukaPilihShift() {
    const tutup = Sheet.buka('Pilih shift', h('div', {},
      daftarShift().map(s => h('button', {
        class: 'opsi' + (s.id === shiftId ? ' pilih' : ''), type: 'button',
        onclick: () => { shiftId = s.id; renderAksi(Clock.now()); tutup(); }
      },
        h('div', { class: 'isi' }, h('b', { text: s.name }), h('span', { class: 'muted small', text: jamShift(s) })),
        s.id === shiftId ? ikon('check', 't-teal') : null))));
  }

  function petakanGalat(r) {
    switch (r.code) {
      case 'SUDAH_CHECK_IN': muat(); return 'Kamu sudah Check-In';
      case 'BELUM_CHECK_IN': muat(); return 'Kamu belum Check-In';
      case 'COOLDOWN': muat(); return 'Belum bisa, jeda keamanan masih berjalan';
      case 'LUPA_CHECKOUT': muat(); return 'Sesi ini melewati batas wajar. Lakukan Check-In untuk memulai sesi baru.';
      case 'GPS_LEMAH': return `Sinyal GPS lemah (±${Math.round(r.akurasi || 0)} m). Pindah ke area terbuka.`;
      case 'DI_LUAR_RADIUS': return `Kamu di luar radius kantor (${Math.round(r.jarak || 0)} m).`;
      case 'GPS_KOSONG': return 'Lokasi tidak terbaca. Aktifkan GPS lalu coba lagi.';
      case 'LOKASI_BELUM_DIATUR': return 'Lokasi kantor belum diatur. Hubungi Owner.';
      case 'SHIFT_TIDAK_VALID': muat(); return 'Shift tidak valid. Pilih shift lain.';
      default: return 'Gagal: ' + (r.code || 'tidak diketahui');
    }
  }

  // Kirim absen. Gagal jaringan -> {ulang:true} agar sheet tetap terbuka dan bisa dicoba lagi.
  async function kirimAbsen(mode) {
    const p = await ambilPosisi();
    if (!p.ok) return { ok: false, pesan: p.pesan };
    const args = { p_lat: p.lat, p_lng: p.lng, p_accuracy: p.acc, p_keterangan: ket.trim() || null };
    if (mode === 'in') args.p_shift = shiftId;
    let r;
    try {
      r = await panggil(mode === 'in' ? 'rpc_check_in' : 'rpc_check_out', args);
    } catch (e) {
      if (/SESI/.test(e.message)) return { ok: false, pesan: 'Sesi berakhir, silakan masuk lagi' };
      return { ok: false, ulang: true, pesan: 'Tidak bisa terhubung. Cek internet lalu coba lagi.' };
    }
    return r.ok ? { ok: true, data: r } : { ok: false, pesan: petakanGalat(r) };
  }

  function tekanAksi() {
    const a = aksiSekarang(Clock.now());
    if (!a.aktif) return;
    const g = nilaiGps();
    const mode = a.mode;
    const sesiLama = st.sesi;
    const s = mode === 'in' ? cariShift(shiftId) : cariShift(sesiLama.shift_id);
    const label = mode === 'in' ? 'Check-In' : 'Check-Out';
    const baris = (x, y) => h('div', { class: 'bagi' }, h('span', { class: 'muted', text: x }), h('b', { text: y }));
    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const ya = h('button', { class: 'btn lebar', type: 'button', text: `Ya, ${label}` });
    const batal = h('button', { class: 'btn lebar sekunder', type: 'button', text: 'Batal' });
    const kt = ket.trim();
    const rows = [
      baris('Shift', s?.name || '-'),
      baris('Waktu', F.jam(Clock.now()) + ' WIB'),
      baris('Lokasi', g.jarak != null ? `${g.jarak} m dari ${g.nama || 'kantor'}` : '-')
    ];
    if (mode === 'out' && sesiLama?.check_in_at) {
      const kerja = Math.max(0, Math.floor((Clock.now() - Date.parse(sesiLama.check_in_at)) / 60000));
      const lebih = kerja - targetMenit(s);
      const minL = st?.config?.min_lembur_menit ?? 30, maksL = (st?.config?.max_lembur_jam ?? 4) * 60;
      rows.push(baris('Durasi kerja (sementara)', F.menit(kerja)));
      if (lebih >= minL && st?.sesi?.lembur_aktif !== false) rows.push(baris('Estimasi lembur', F.menit(Math.min(lebih, maksL))));
    }
    rows.push(baris('Keterangan', kt || '-'));

    const tutup = Sheet.buka(`Konfirmasi ${label}`, h('div', { class: 'ringkas' },
      h('p', { class: 'tengah', text: `Apakah yakin ingin ${label} sekarang?` }),
      h('div', {}, rows), pesan, ya, batal));
    batal.onclick = () => tutup();
    ya.onclick = async () => {
      ya.disabled = batal.disabled = true;
      ya.textContent = 'Memproses…';
      pesan.textContent = '';
      const r = await kirimAbsen(mode);
      if (r.ok) { tutup(); selesaiAbsen(mode, r.data, sesiLama); return; }
      if (r.ulang) {
        pesan.textContent = r.pesan;
        ya.disabled = batal.disabled = false;
        ya.textContent = `Ya, ${label}`;
        return;
      }
      tutup();
      Toast.tampil(r.pesan, 'bad');
    };
  }

  function selesaiAbsen(mode, r, sesiLama) {
    navigator.vibrate?.([30, 40, 30]);
    ket = '';
    ref.ket.value = '';
    ref.hapusKet.hidden = true;
    if (mode === 'in') {
      Toast.tampil(r.menit_telat > 0 ? `Check-In berhasil · telat ${F.menit(r.menit_telat)}` : 'Check-In berhasil', r.menit_telat > 0 ? 'warn' : 'ok');
      if (r.sesi_lama_lupa_checkout) Toast.tampil('Sesi sebelumnya ditandai Lupa Check-Out. Minta Admin mengoreksinya.', 'warn', { lama: 6000 });
    } else {
      ringkasanPulang(r, targetMenit(cariShift(sesiLama?.shift_id)));
    }
    muat();
  }

  function ringkasanPulang(r, target) {
    const min = st?.config?.min_lembur_menit ?? 30;
    const maks = (st?.config?.max_lembur_jam ?? 4) * 60;
    const lebih = r.total_kerja_menit - target;
    const baris = (a, b, kelas) => h('div', { class: 'bagi' }, h('span', { class: 'muted', text: a }), h('b', { class: kelas, text: b }));
    let catatan = null;
    if (!r.lembur_nonaktif && r.total_lembur_menit === 0 && lebih > 0 && lebih < min) catatan = `Kelebihan ${F.menit(lebih)} belum mencapai batas minimal lembur (${min} menit).`;
    else if (r.total_lembur_menit >= maks && lebih > maks) catatan = `Lembur dibatasi maksimal ${maks / 60} jam per sesi.`;
    const tutup = Sheet.buka('Check-Out berhasil', h('div', { class: 'ringkas' },
      h('div', { class: 'besar-ikon' }, ikon('check')),
      h('p', { class: 'tengah muted', text: 'Terima kasih, hati-hati di jalan!' }),
      baris('Jam kerja', F.menit(r.total_kerja_menit)),
      r.total_lembur_menit > 0 ? baris('Lembur', '+' + F.menit(r.total_lembur_menit), 't-teal') : null,
      r.lembur_nonaktif && lebih > 0 ? baris('Lembur nonaktif', `${F.menit(lebih)} tidak dihitung`, 't-warn') : null,
      r.menit_pulang_cepat > 0 ? baris('Pulang cepat', F.menit(r.menit_pulang_cepat), 't-warn') : null,
      catatan ? h('p', { class: 'muted small', text: catatan }) : null,
      h('button', { class: 'btn lebar', type: 'button', text: 'Selesai', onclick: () => tutup() })));
  }

  // ---------- susun tampilan ----------
  function bangun() {
    ref.tanggal = h('span', { class: 'muted small' });
    ref.chip = h('span', { class: 'chip mute' });
    ref.jam = h('div', { class: 'jam-besar' });
    ref.elapsed = h('div', { class: 'elapsed' });
    ref.bar = h('i');
    ref.barWrap = h('div', { class: 'bar' }, ref.bar);
    ref.metaSesi = h('div', { class: 'muted small' });
    ref.extra = h('div', { class: 'small' });
    ref.blokSesi = h('div', { class: 'blok-sesi', hidden: true },
      h('div', { class: 'row-between' }, h('span', { class: 'muted small', text: 'Durasi kerja' }), ref.elapsed),
      ref.barWrap, ref.metaSesi, ref.extra);
    ref.terakhir = h('div', { class: 'muted small terakhir', hidden: true });
    const hero = h('section', { class: 'card hero' },
      h('div', { class: 'hero-top' }, ref.tanggal, ref.chip), ref.jam, ref.blokSesi, ref.terakhir);

    ref.ring = h('div', { class: 'ring' });
    ref.ring.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="alur" cx="50" cy="50" r="44"/><circle class="isi" cx="50" cy="50" r="44" stroke-dasharray="276.46" stroke-dashoffset="276.46"/></svg>';
    ref.ringIsi = ref.ring.querySelector('.isi');
    ref.jarak = h('b');
    ref.jarakSatuan = h('small');
    ref.ring.append(h('div', { class: 'pusat' }, ref.jarak, ref.jarakSatuan));
    ref.gpsJudul = h('b');
    ref.gpsMeta = h('div', { class: 'chips' });
    ref.gpsHint = h('p', { class: 'hint', hidden: true });
    const gpsCard = h('section', { class: 'card' },
      h('div', { class: 'row-between' },
        h('span', { class: 'muted small', text: 'Lokasi saat ini' }),
        h('button', { class: 'link', type: 'button', onclick: () => mulaiGps(true) }, ikon('refresh'), 'Perbarui')),
      h('div', { class: 'gps' }, ref.ring, h('div', { class: 'gps-info' }, ref.gpsJudul, ref.gpsMeta)),
      ref.gpsHint);

    ref.lupa = h('div', { class: 'banner warn', hidden: true }, ikon('alert'),
      h('span', { text: 'Sesi sebelumnya melewati batas wajar pulang. Check-In sekarang akan menandainya "Lupa Check-Out" (jam kerja 0). Admin bisa mengoreksinya.' }));

    ref.shiftNama = h('b');
    ref.shiftJam = h('span', { class: 'muted small' });
    ref.shiftPanah = ikon('chevron', 'muted');
    ref.shiftBtn = h('button', { class: 'pilih-shift', type: 'button', disabled: true, onclick: bukaPilihShift },
      h('div', { class: 'isi' }, h('span', { class: 'muted small', text: 'Shift' }), ref.shiftNama, ref.shiftJam), ref.shiftPanah);

    ref.hapusKet = h('button', {
      class: 'hapus', type: 'button', 'aria-label': 'Hapus keterangan', hidden: !ket,
      onclick: () => { ket = ''; ref.ket.value = ''; ref.hapusKet.hidden = true; ref.ket.focus(); }
    }, ikon('close'));
    ref.ket = h('input', {
      class: 'input', type: 'text', maxlength: '200', placeholder: 'Keterangan (opsional)', autocomplete: 'off', enterkeyhint: 'done',
      oninput: e => { ket = e.target.value; ref.hapusKet.hidden = !ket; }
    });
    ref.ket.value = ket;
    const cepat = ['Tukar shift', 'Lembur', 'Datang lebih awal'].map(t => h('button', {
      class: 'chip mute', type: 'button', text: t,
      onclick: () => { ket = t; ref.ket.value = t; ref.hapusKet.hidden = false; }
    }));

    ref.btnLabel = h('span');
    ref.btnSub = h('small');
    ref.btn = h('button', { class: 'aksi', type: 'button', disabled: true, onclick: tekanAksi }, ref.btnLabel, ref.btnSub);
    ref.muatUlang = h('button', { class: 'link', type: 'button', hidden: true, text: 'Muat ulang', onclick: () => { gagalAwal = false; muat(); } });

    const aksiCard = h('section', { class: 'card aksi-stack' },
      ref.lupa, ref.shiftBtn,
      h('div', { class: 'field' }, ref.ket, ref.hapusKet),
      h('div', { class: 'chips' }, cepat),
      ref.btn, ref.muatUlang);

    root.replaceChildren(hero, gpsCard, aksiCard);
  }

  const onVis = () => {
    if (document.visibilityState === 'visible' && hidup) { muat(); mulaiGps(false); }
  };

  function tampil(el) {
    root = el;
    hidup = true;
    st = null; gagalAwal = false; cdKey = '';
    bangun();
    renderSemua();
    mulaiGps(false);
    muat();
    timer = setInterval(perbarui, 1000);
    document.addEventListener('visibilitychange', onVis);
  }

  function tutup() {
    hidup = false;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVis);
    if (watchId != null) navigator.geolocation?.clearWatch(watchId);
    watchId = null;
  }

  return { tampil, tutup };
})();
