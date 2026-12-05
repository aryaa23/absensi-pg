// Logo sementara. Ganti isi file ini kalau logo asli sudah ada.
document.querySelectorAll('[data-logo]').forEach(el => {
  el.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3l25 14.5v29L32 61 7 46.5v-29z" fill="var(--accent)"/><text x="32" y="43" text-anchor="middle" font-size="30" font-weight="800" fill="#04201d">P</text></svg>';
});
