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
    body: JSON.stringify(data)
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok) throw new Error(hasil?.message || 'Gagal menghubungi server');
  return hasil;
}
