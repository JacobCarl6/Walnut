/* Lumen · inline icon set (stroke icons, 24×24 grid) */
(function () {
  const P = {
    home: '<path d="M3 10.7 12 3l9 7.7"/><path d="M5.2 9.4V21h13.6V9.4"/><path d="M9.3 21v-6.6h5.4V21"/>',
    lexicon: '<path d="M4 19.4A2.4 2.4 0 0 1 6.4 17H20"/><path d="M6.4 2H20v20H6.4A2.4 2.4 0 0 1 4 19.6V4.4A2.4 2.4 0 0 1 6.4 2z"/><path d="m8.8 7.6 2.7 6.6 2.7-6.6"/><path d="M9.8 12h3.4"/>',
    bookOpen: '<path d="M2 4.5h5.8A4.2 4.2 0 0 1 12 8.7V21a3.4 3.4 0 0 0-3.4-3.4H2z"/><path d="M22 4.5h-5.8A4.2 4.2 0 0 0 12 8.7V21a3.4 3.4 0 0 1 3.4-3.4H22z"/>',
    cards: '<rect x="3" y="7.5" width="13.5" height="13.5" rx="2.2"/><path d="m7.2 3.4 11.9 3.9"/><path d="M6.8 12.4h6"/><path d="M6.8 16.4h4"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7.2 16.5v2.2"/><path d="M11.8 11.5v7.2"/><path d="M16.4 7v11.7"/><path d="M21 4.2v14.5" opacity=".35"/>',
    sliders: '<path d="M4 21v-6.5"/><path d="M4 10.5V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-4.5"/><path d="M20 12.5V3"/><path d="M1.5 14.5h5"/><path d="M9.5 8h5"/><path d="M17.5 16.5h5"/>',
    search: '<circle cx="11" cy="11" r="7.2"/><path d="m20.2 20.2-3.8-3.8"/>',
    flame: '<path d="M12 22c4.1 0 7-2.8 7-7 0-2.9-1.8-5.3-4.3-7.3-.5 2-1.7 3.2-3 3.7C11.9 8.1 10.2 5 8.2 3c0 4-3.2 6.5-3.2 11.7C5 19.1 7.9 22 12 22z"/><path d="M12 18.3c1.6 0 2.8-1.1 2.8-2.8 0-1.3-.9-2.3-1.9-3.1-.3.9-.9 1.5-1.5 1.8-.3-.8-.8-1.6-1.4-2.2-.1 2-1 2.8-1 4.1 0 1.4 1.3 2.2 3 2.2z"/>',
    arrowRight: '<path d="M4.5 12h15"/><path d="m13.2 5.7 6.3 6.3-6.3 6.3"/>',
    arrowLeft: '<path d="M19.5 12h-15"/><path d="m10.8 5.7-6.3 6.3 6.3 6.3"/>',
    arrowUpRight: '<path d="M7 17 17 7"/><path d="M8.5 7H17v8.5"/>',
    volume: '<path d="M11 5 6.2 9H2.5v6h3.7l4.8 4z"/><path d="M15.4 8.6a4.8 4.8 0 0 1 0 6.8"/><path d="M18.3 5.7a8.9 8.9 0 0 1 0 12.6"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    x: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.3 2"/>',
    play: '<path d="M7.5 4.8v14.4L19.5 12z"/>',
    pause: '<path d="M8 5v14"/><path d="M16 5v14"/>',
    menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z"/>',
    sparkles: '<path d="m12 3 1.7 4.9L18.5 9.6l-4.8 1.7L12 16.2l-1.7-4.9-4.8-1.7 4.8-1.7z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/><path d="m5 3 .6 1.7L7.3 5.3 5.6 5.9 5 7.6l-.6-1.7L2.7 5.3l1.7-.6z"/>',
    translate: '<path d="M3 5h9"/><path d="M7.5 3.5V5"/><path d="M10.5 5c-.6 3.2-2.5 5.7-5.6 7.4"/><path d="M5.2 8.2c1.1 1.5 2.4 2.7 4 3.6"/><path d="m12.5 20 4-10 4 10"/><path d="M14 16.6h5"/>',
    trash: '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="m6.3 7 .8 12.2A1.8 1.8 0 0 0 8.9 21h6.2a1.8 1.8 0 0 0 1.8-1.8L17.7 7"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/>',
    download: '<path d="M12 3.5v11.5"/><path d="m7.3 10.6 4.7 4.7 4.7-4.7"/><path d="M4.5 20.2h15"/>',
    chevronRight: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
    chevronLeft: '<path d="m15 5.5-6.5 6.5L15 18.5"/>',
    chevronDown: '<path d="m5.5 9 6.5 6.5L18.5 9"/>',
    refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8.2A7.3 7.3 0 0 1 19.2 10L20 12"/><path d="M17.9 15.8A7.3 7.3 0 0 1 4.8 14L4 12"/>',
    externalLink: '<path d="M13.5 4H20v6.5"/><path d="M20 4 10.5 13.5"/><path d="M18 14.5v4.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8V7.8A1.8 1.8 0 0 1 5.3 6h4.2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.3 7L12 18.8 16.8 21l-1.3-7"/>',
    sprout: '<path d="M12 21v-9"/><path d="M12 13c0-4.1 2.8-6.8 7.5-6.8 0 4.1-2.8 6.8-7.5 6.8z"/><path d="M12 16c0-3.4-2.2-5.6-6-5.6 0 3.4 2.3 5.6 6 5.6z"/><path d="M7.5 21h9"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.2"/><path d="M12 7.6v.2"/>',
    lock: '<rect x="4.5" y="10.2" width="15" height="10.8" rx="2.2"/><path d="M8 10.2V7a4 4 0 0 1 8 0v3.2"/>',
    heart: '<path d="M12 20.6S3.5 15.7 3.5 9.2A4.7 4.7 0 0 1 12 6.3a4.7 4.7 0 0 1 8.5 2.9c0 6.5-8.5 11.4-8.5 11.4z"/>',
    bookmark: '<path d="M6 3.8h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.8a1 1 0 0 1 1-1z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.2"/><path d="M3.5 10h17"/><path d="M8 3v4"/><path d="M16 3v4"/>',
    headphones: '<path d="M4 14.5v-2.2a8 8 0 0 1 16 0v2.2"/><rect x="3" y="13.5" width="4.2" height="6.5" rx="1.6"/><rect x="16.8" y="13.5" width="4.2" height="6.5" rx="1.6"/>',
    lightbulb: '<path d="M9.2 18h5.6"/><path d="M10 21h4"/><path d="M8.1 14.8A6.5 6.5 0 1 1 15.9 14.8c-.7.6-1.1 1.5-1.1 2.4h-5.6c0-.9-.4-1.8-1.1-2.4z"/>',
    edit: '<path d="M4 20h4.2L19.5 8.7a2.1 2.1 0 0 0 0-3L18.3 4.5a2.1 2.1 0 0 0-3 0L4 15.8z"/><path d="m13.5 6.3 4.2 4.2"/>',
    quote: '<path d="M9.5 6.5C6.5 8 5 10.4 5 13.5V18h5.5v-5.5H8c0-1.8.8-3 2.6-4z"/><path d="M19 6.5c-3 1.5-4.5 3.9-4.5 7V18H20v-5.5h-2.5c0-1.8.8-3 2.6-4z"/>',
    eye: '<path d="M2.2 12S5.6 5.4 12 5.4 21.8 12 21.8 12 18.4 18.6 12 18.6 2.2 12 2.2 12z"/><circle cx="12" cy="12" r="3.1"/>'
  };

  window.lumenIcon = function (name, size, stroke) {
    const s = size || 20;
    const sw = stroke || 1.75;
    return '<svg class="ico ico-' + name + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (P[name] || '') + '</svg>';
  };
})();
