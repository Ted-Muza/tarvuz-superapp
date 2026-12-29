"""
A browser cannot run the phone's map component (a WebView). For pictures of the screens its place is taken by a plain drawing,
so a page is seen whole. It is not the app's map, and the drawing says so.
"""
MAP_JS = r"""
(() => {
  const NOTE = 'React Native WebView does not support this platform.';
  const SVG = '<svg viewBox="0 0 358 180" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%;background:#E4EAE5">' +
    '<path d="M-10 40 L370 70 M-10 120 L370 150 M60 -10 L90 190 M200 -10 L170 190 M300 -10 L330 190" stroke="#fff" stroke-width="10" fill="none"/>' +
    '<path d="M62 150 L86 60 L196 68 L300 52" stroke="#0F4D2E" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>' +
    '<circle cx="62" cy="150" r="13" fill="#fff" stroke="#0F4D2E" stroke-width="3"/><text x="62" y="155" font-size="13" text-anchor="middle">🛵</text>' +
    '<circle cx="300" cy="52" r="11" fill="#D62839" stroke="#fff" stroke-width="3"/>' +
    '<text x="349" y="172" font-size="9" text-anchor="end" fill="#4D5E55" font-family="sans-serif">место карты · рисунок для снимка</text></svg>';
  const draw = () => {
    for (const el of document.querySelectorAll('div')) {
      if (el.children.length !== 0 || el.textContent !== NOTE) continue;
      if (!el.getClientRects().length) continue; // on a screen that is hidden now: it has no height to find its block by
      // the block the map fills: the nearest one above the note that has the map's height
      let box = el.parentElement;
      while (box && box.getBoundingClientRect().height < 120) box = box.parentElement;
      if (!box) continue;
      el.textContent = '';
      box.style.position = 'relative';
      box.style.overflow = 'hidden';
      box.insertAdjacentHTML('beforeend', SVG);
    }
  };
  setInterval(draw, 300);
})();
"""
