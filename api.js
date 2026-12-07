// Client Supabase ringan: semua akses lewat fungsi RPC
function buatUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
}

function deviceToken() {
  let d = localStorage.getItem('progo_device');
  if (!d) { d = buatUuid(); localStorage.setItem('progo_device', d); }
  return d;
}

async function rpc(nama, data = {}) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${nama}`, {
    method: 'POST',
    cache: 'no-store',
    headers: { apikey: CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok) {
    const pesan = hasil?.message || 'Gagal menghubungi server';
    if (/SESI_TIDAK_VALID/.test(pesan)) window.dispatchEvent(new Event('sesi-habis'));
    throw new Error(pesan);
  }
  return hasil;
}

// Sesi aktif: dipakai semua tab
let _sesi = null;
function setSesi(s) { _sesi = s; }
function penggunaIni() { return _sesi?.user || null; }
function panggil(nama, args = {}) {
  if (!_sesi) return Promise.reject(new Error('SESI_TIDAK_VALID'));
  return rpc(nama, { p_token: _sesi.token, p_device: deviceToken(), ...args });
}
