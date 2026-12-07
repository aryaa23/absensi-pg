// Alat bantu UI: pembuat elemen aman, format WIB, ikon, jam server, toast, bottom sheet, keypad, konfirmasi PIN

// Pembuat elemen: teks selalu lewat textContent (aman dari XSS)
const h = (tag, attr, ...anak) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const a of anak.flat(Infinity)) if (a != null && a !== false) el.append(a);
  return el;
};

const IKON = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.8 20c.5-3.7 3-5.6 6.2-5.6s5.7 1.9 6.2 5.6"/><path d="M16.2 4.7a3.5 3.5 0 010 6.6M18.2 14.6c1.9.6 3.1 2.3 3.4 5.4"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10.5h17"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.7-4.2 3.7-6.5 7.5-6.5s6.8 2.3 7.5 6.5"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.7-8 9-4.8-1.3-8-4.5-8-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  pin: '<path d="M12 21s7-6 7-11.5a7 7 0 10-14 0C5 15 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  refresh: '<path d="M20 11a8 8 0 10-2.2 5.6"/><path d="M20 4.5V11h-6.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.8"/><path d="M11 18.5h2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 00-3-3L5 17z"/><path d="M14.5 6.5l3 3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>',
  tools: '<path d="M14.5 6.5a4 4 0 005 5L20 12l-8 8a2.1 2.1 0 01-3-3l8-8z"/>'
};
const ikon = (nama, kelas = '') => {
  const s = document.createElement('span');
  s.className = ('ikon ' + kelas).trim();
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[nama] || ''}</svg>`;
  return s;
};

// Format waktu selalu WIB
const TZ = 'Asia/Jakarta';
const pad2 = n => String(n).padStart(2, '0');
const F = {
  jam: ts => ts ? new Date(ts).toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace('.', ':') : '--:--',
  jamDetik: ts => new Date(ts).toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).replace(/\./g, ':'),
  tgl: ts => new Date(ts).toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' }),
  tglPanjang: ts => new Date(ts).toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  menit(m) {
    m = Math.max(0, Math.round(m || 0));
    const j = Math.floor(m / 60), s = m % 60;
    return j ? `${j}j ${pad2(s)}m` : `${s}m`;
  },
  hitung(ms) { // hitung mundur: MM:SS atau H:MM:SS
    const t = Math.max(0, Math.ceil(ms / 1000));
    const j = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), d = t % 60;
    return j ? `${j}:${pad2(m)}:${pad2(d)}` : `${pad2(m)}:${pad2(d)}`;
  },
  durasi(ms) { // durasi berjalan: HH:MM:SS
    const t = Math.max(0, Math.floor(ms / 1000));
    return `${pad2(Math.floor(t / 3600))}:${pad2(Math.floor(t % 3600 / 60))}:${pad2(t % 60)}`;
  },
  inisial: nama => String(nama || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase(),
  hue(nama) { let x = 0; for (const c of String(nama)) x = (x * 31 + c.charCodeAt(0)) % 360; return x; }
};

// Jam server: selisih dihitung dari server_time, jam HP hanya dipakai untuk menjalankan detik
const Clock = (() => {
  let selisih = 0;
  return {
    set(iso) { selisih = Date.parse(iso) - Date.now(); },
    now() { return Date.now() + selisih; }
  };
})();

// Toast
const Toast = {
  tampil(teks, jenis = 'info', opsi = {}) {
    let w = document.getElementById('toast');
    if (!w) { w = h('div', { id: 'toast', 'aria-live': 'polite' }); document.body.append(w); }
    const tutup = () => { t.classList.add('keluar'); setTimeout(() => t.remove(), 250); };
    const t = h('div', { class: 'toast ' + jenis },
      h('span', { text: teks }),
      opsi.aksi ? h('button', { class: 'link', type: 'button', text: opsi.aksi.label, onclick: () => { opsi.aksi.fn(); tutup(); } }) : null);
    w.append(t);
    if (!opsi.tetap) setTimeout(tutup, opsi.lama || 3500);
  }
};

// Bottom sheet. Tombol Back HP menutup sheet teratas (bukan keluar dari aplikasi).
const Sheet = (() => {
  const tumpukan = [];
  const antri = [];
  let menunggu = 0; // jumlah history.back() buatan sendiri yang belum selesai

  window.addEventListener('popstate', () => {
    if (menunggu > 0) {
      menunggu--;
      while (!menunggu && antri.length) antri.shift()();
      return;
    }
    const e = tumpukan.pop();
    if (e && !e.mati) { e.mati = true; e.lepas(); }
  });

  function buka(judul, isi, opsi = {}) {
    const e = { mati: false, nyata: false, lepas() {}, tutup() {} };
    const bangun = () => {
      if (e.mati) return;
      const bd = h('div', { class: 'backdrop' });
      const sh = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': judul },
        h('div', { class: 'grip' }),
        h('div', { class: 'sheet-head' },
          h('strong', { text: judul }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Tutup', onclick: () => e.tutup() }, ikon('close'))),
        isi);
      e.lepas = () => {
        sh.classList.add('turun');
        bd.classList.add('pudar');
        setTimeout(() => {
          bd.remove();
          if (!document.querySelector('.backdrop')) document.body.classList.remove('kunci');
        }, 200);
        opsi.onTutup?.();
      };
      bd.addEventListener('pointerdown', ev => { if (ev.target === bd) e.tutup(); });
      bd.append(sh);
      document.body.append(bd);
      document.body.classList.add('kunci');
      history.pushState({ sheet: true }, '');
      tumpukan.push(e);
      e.nyata = true;
    };
    e.tutup = () => {
      if (e.mati) return;
      e.mati = true;
      if (!e.nyata) return;
      if (tumpukan[tumpukan.length - 1] === e) {
        tumpukan.pop();
        e.lepas();
        menunggu++;
        history.back();
      } else {
        e.lepas();
      }
    };
    if (menunggu > 0) antri.push(bangun); else bangun();
    return () => e.tutup();
  }

  function tutupSemua() { [...tumpukan].reverse().forEach(e => e.tutup()); }
  return { buka, tutupSemua };
})();

// Keypad angka untuk sheet
function buatKeypad(onKey) {
  const w = h('div', { class: 'keypad sheetpad' });
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].forEach(k => {
    if (!k) return w.append(h('span'));
    w.append(h('button', {
      type: 'button',
      'aria-label': k === '⌫' ? 'Hapus' : k,
      onclick: () => { navigator.vibrate?.(15); onKey(k); }
    }, k));
  });
  return w;
}

// Sheet konfirmasi PIN. kirim(pin) mengembalikan {ok:true,data} | {ok:false,pesan,tutup?}.
// Promise selesai dengan data jika berhasil, null jika dibatalkan.
function bukaPin({ judul, sub, digit, kirim }) {
  return new Promise(resolve => {
    let pin = '', sibuk = false, selesai = false;
    const titik = h('div', { class: 'titik besar' });
    const pesan = h('p', { class: 'pesan', 'aria-live': 'polite', text: 'Masukkan PIN kamu' });
    const gambar = () => titik.replaceChildren(
      ...Array.from({ length: digit }, (_, i) => h('i', { class: i < pin.length ? 'isi' : '' })));

    const pad = buatKeypad(k => {
      if (sibuk) return;
      if (k === '⌫') pin = pin.slice(0, -1);
      else if (pin.length < digit) pin += k;
      pesan.classList.remove('salah');
      gambar();
      if (pin.length === digit) kirimPin();
    });

    async function kirimPin() {
      sibuk = true;
      pad.classList.add('sibuk');
      pesan.textContent = 'Memproses…';
      let r;
      try { r = await kirim(pin); } catch (e) { r = { ok: false, pesan: 'Terjadi kesalahan. Coba lagi.' }; }
      sibuk = false;
      pad.classList.remove('sibuk');
      if (r.ok) { selesai = true; resolve(r.data ?? true); tutup(); return; }
      pin = '';
      gambar();
      if (r.tutup) { Toast.tampil(r.pesan, 'bad', { lama: 5000 }); tutup(); return; }
      pesan.textContent = r.pesan;
      pesan.classList.add('salah');
      titik.classList.add('goyang');
      setTimeout(() => titik.classList.remove('goyang'), 400);
      navigator.vibrate?.([80, 60, 80]);
    }

    const tutup = Sheet.buka(judul,
      h('div', { class: 'pin-sheet' },
        sub ? h('p', { class: 'muted small tengah', text: sub }) : null,
        titik, pesan, pad),
      { onTutup: () => { if (!selesai) resolve(null); } });
    gambar();
  });
}
