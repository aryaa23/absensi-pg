// Tab Profil: info akun, ganti PIN, daftar HP (maks 2) + label, tampilan, keluar
const TabProfil = (() => {
  let root, data = null, hidup = false, galat = false;
  const ROLE = { USER: { teks: 'User', kelas: 'mute' }, ADMIN: { teks: 'Admin', kelas: 'info' }, OWNER: { teks: 'Owner', kelas: 'ok' } };

  async function muat() {
    try {
      const r = await panggil('rpc_profil');
      if (!hidup) return;
      data = r; galat = false;
    } catch (e) {
      if (!data) galat = true;
    }
    render();
  }

  const digitPin = () => (penggunaIni().role === 'USER' ? 4 : 6);

  // PIN terlalu mudah: semua angka sama atau berurutan (1234, 4321)
  function pinLemah(p) {
    if (/^(\d)\1+$/.test(p)) return true;
    const d = [...p].map(Number);
    return d.every((x, i) => i === 0 || x - d[i - 1] === 1) || d.every((x, i) => i === 0 || d[i - 1] - x === 1);
  }

  function bukaGantiPin() {
    const n = digitPin();
    const buatInput = label => {
      const i = h('input', { class: 'input', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: String(n), autocomplete: 'off', placeholder: `${n} digit`, 'aria-label': label });
      i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, n); });
      return i;
    };
    const lama = buatInput('PIN lama'), baru = buatInput('PIN baru'), ulang = buatInput('Ulangi PIN baru');
    const pesan = h('p', { class: 'pesan salah', 'aria-live': 'polite' });
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: 'Simpan PIN baru' });
    const baris = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:6px' }, h('span', { class: 'muted small', text: label }), el);
    const tampilPesan = t => { pesan.textContent = t; };

    simpan.onclick = async () => {
      const re = new RegExp(`^\\d{${n}}$`);
      if (!re.test(lama.value)) return tampilPesan(`PIN lama harus ${n} angka`);
      if (!re.test(baru.value)) return tampilPesan(`PIN baru harus ${n} angka`);
      if (baru.value !== ulang.value) return tampilPesan('PIN baru dan ulangannya tidak sama');
      if (baru.value === lama.value) return tampilPesan('PIN baru harus berbeda dari PIN lama');
      if (pinLemah(baru.value)) return tampilPesan('PIN terlalu mudah ditebak (angka sama atau berurutan)');
      simpan.disabled = true; simpan.textContent = 'Menyimpan…'; tampilPesan('');
      let r;
      try {
        r = await panggil('rpc_ganti_pin', { p_lama: lama.value, p_baru: baru.value, p_ulang: ulang.value });
      } catch (e) {
        simpan.disabled = false; simpan.textContent = 'Simpan PIN baru';
        return tampilPesan('Tidak bisa terhubung. Cek internet.');
      }
      simpan.disabled = false; simpan.textContent = 'Simpan PIN baru';
      if (r.ok) {
        tutup();
        navigator.vibrate?.([30, 40, 30]);
        return Toast.tampil('PIN berhasil diganti. HP lain perlu masuk ulang.', 'ok', { lama: 5000 });
      }
      lama.value = '';
      tampilPesan({
        SALAH: r.sisa != null ? `PIN lama salah, sisa ${r.sisa} percobaan` : 'PIN lama salah',
        TERKUNCI: 'Akun terkunci 15 menit karena 5x salah PIN',
        PIN_TIDAK_SAMA: 'PIN baru dan ulangannya tidak sama',
        FORMAT_PIN: `PIN baru harus ${r.digit || n} angka`,
        PIN_SUDAH_DIPAKAI: 'PIN itu tidak bisa dipakai, pilih PIN lain'
      }[r.code] || 'Gagal mengganti PIN');
    };

    const tutup = Sheet.buka('Ganti PIN', h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
      baris('PIN lama', lama), baris('PIN baru', baru), baris('Ulangi PIN baru', ulang), pesan, simpan));
    setTimeout(() => lama.focus(), 300);
  }

  function bukaLabel(d) {
    const input = h('input', { class: 'input', type: 'text', maxlength: '30', placeholder: 'Contoh: HP Utama', autocomplete: 'off', 'aria-label': 'Nama perangkat' });
    input.value = d.label || '';
    const simpan = h('button', { class: 'btn lebar', type: 'button', text: 'Simpan' });
    simpan.onclick = async () => {
      simpan.disabled = true; simpan.textContent = 'Menyimpan…';
      try {
        const r = await panggil('rpc_label_hp', { p_id: d.id, p_label: input.value });
        if (!r.ok) throw new Error('gagal');
        tutup();
        Toast.tampil('Nama perangkat disimpan', 'ok');
        muat();
      } catch (e) {
        simpan.disabled = false; simpan.textContent = 'Simpan';
        Toast.tampil('Gagal menyimpan. Coba lagi.', 'bad');
      }
    };
    const tutup = Sheet.buka('Nama perangkat', h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, input, simpan));
    setTimeout(() => input.focus(), 300);
  }

  function render() {
    if (!hidup) return;
    const me = penggunaIni();
    if (!data) {
      root.replaceChildren(galat
        ? h('div', { class: 'card kosong' }, ikon('alert'), h('p', { text: 'Gagal memuat profil.' }),
            h('button', { class: 'btn', type: 'button', text: 'Coba lagi', onclick: () => { galat = false; render(); muat(); } }))
        : h('div', { class: 'skel', style: 'height:140px' }));
      return;
    }
    const role = ROLE[data.role] || ROLE.USER;
    const gelap = document.documentElement.dataset.theme === 'dark';
    const hp = data.perangkat || [];

    root.replaceChildren(
      h('section', { class: 'card tengah' },
        h('div', { class: 'avatar', style: `--h:${F.hue(data.name)};width:68px;height:68px;border-radius:22px;font-size:24px;margin:0 auto 10px`, text: F.inisial(data.name) }),
        h('h2', { text: data.name }),
        h('div', { class: 'chips', style: 'justify-content:center;margin-top:8px' },
          h('span', { class: `chip ${role.kelas}`, text: role.teks }),
          data.division ? h('span', { class: 'chip mute', text: data.division }) : null)),

      h('section', { class: 'card' },
        h('h3', { text: 'Keamanan' }),
        h('button', { class: 'pilih-shift', type: 'button', onclick: bukaGantiPin },
          ikon('lock', 't-teal'),
          h('div', { class: 'isi' }, h('b', { text: 'Ganti PIN' }), h('span', { class: 'muted small', text: `PIN ${digitPin()} digit` })),
          ikon('chevron', 'muted'))),

      h('section', { class: 'card' },
        h('div', { class: 'row-between' },
          h('h3', { text: 'Perangkat terdaftar', style: 'margin:0' }),
          h('span', { class: `chip ${hp.length >= 2 ? 'warn' : 'mute'}`, text: `${hp.length} dari 2 slot` })),
        h('div', { style: 'margin-top:6px' },
          hp.map((d, i) => h('div', { class: 'baris' },
            h('div', { class: 'avatar', style: '--h:190' }, ikon('phone')),
            h('div', { class: 'isi' },
              h('b', { text: d.label || `HP ${i + 1} (belum diberi nama)` }),
              h('span', { class: 'muted small', text: `Aktif ${F.tgl(d.terakhir)} · ${F.jam(d.terakhir)}` })),
            d.hp_ini ? h('span', { class: 'chip ok', text: 'HP ini' }) : null,
            h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Ubah nama perangkat', onclick: () => bukaLabel(d) }, ikon('edit'))))),
        h('p', { class: 'hint', text: 'Maksimal 2 HP per akun. Untuk menghapus atau mereset slot, hubungi Admin atau Owner.' })),

      h('section', { class: 'card' },
        h('h3', { text: 'Tampilan' }),
        h('div', { class: 'seg' },
          ['Terang', 'Gelap'].map(t => h('button', {
            type: 'button', class: (t === 'Gelap') === gelap ? 'aktif' : '', text: t,
            onclick: () => { if ((t === 'Gelap') !== (document.documentElement.dataset.theme === 'dark')) document.getElementById('tema').click(); render(); }
          })))),

      h('button', { class: 'btn lebar', type: 'button', style: 'background:var(--card);color:var(--bad);border:1px solid var(--line)', text: 'Keluar', onclick: () => document.getElementById('keluar').click() }),
      h('p', { class: 'muted small tengah', text: 'PROGO Absensi V4' }));
  }

  function tampil(el) {
    root = el;
    hidup = true;
    data = null; galat = false;
    render();
    muat();
  }
  function tutup() { hidup = false; }
  return { tampil, tutup };
})();
