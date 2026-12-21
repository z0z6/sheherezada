'use strict';
// Ilustracje Sheherezady rysowane w SVG (bez plików graficznych): okładka „tysiąca i jednej nocy” –
// karminowe nocne niebo, złoty księżyc, panorama miasta z kopułami i minaretami, latarnie oraz Księżniczka
// Sheherezada z otwartą księgą, z której wznoszą się symbole sześciu ról warsztatu. Przycięty rysunek zdobi ekran kafelków.
(function (root) {
  const ROLE_ICONS = ['brain', 'speech', 'monitor', 'pot', 'palette', 'leaf'];

  function rng(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

  function stars(n, seed, w, h) {
    const r = rng(seed);
    let out = '';
    for (let i = 0; i < n; i++) {
      const x = (r() * w).toFixed(1), y = (r() * h).toFixed(1), s = (0.5 + r() * 1.5).toFixed(2), o = (0.35 + r() * 0.6).toFixed(2);
      out += `<circle cx="${x}" cy="${y}" r="${s}" fill="#fff" opacity="${o}"/>`;
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() * h * 0.8, s = 4 + r() * 7;
      out += `<path d="M${x} ${y - s}L${x + s * 0.22} ${y - s * 0.22}L${x + s} ${y}L${x + s * 0.22} ${y + s * 0.22}L${x} ${y + s}L${x - s * 0.22} ${y + s * 0.22}L${x - s} ${y}L${x - s * 0.22} ${y - s * 0.22}Z" fill="#ffe9b0" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
    }
    return out;
  }

  // kopuła cebulasta ze szpicem i półksiężycem
  function onion(cx, base, r) {
    return `M${cx - r} ${base}C${cx - r} ${base - r * 1.15} ${cx - r * 0.18} ${base - r * 1.45} ${cx} ${base - r * 2.15}C${cx + r * 0.18} ${base - r * 1.45} ${cx + r} ${base - r * 1.15} ${cx + r} ${base}Z`
      + `M${cx - 1.2} ${base - r * 2.15}h2.4v${-r * 0.55}h-2.4Z`;
  }
  // półksiężyc: koło (cx, cy, R) bez koła (ox, oy, r) – jako ścieżka (działa w każdym silniku SVG)
  function crescent(cx, cy, R, ox, oy, r) {
    const dx = ox - cx, dy = oy - cy, d = Math.hypot(dx, dy);
    const a = (R * R - r * r + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, R * R - a * a));
    const px = cx + (a * dx) / d, py = cy + (a * dy) / d;
    const i1 = [px + (hh * dy) / d, py - (hh * dx) / d], i2 = [px - (hh * dy) / d, py + (hh * dx) / d];
    const f = (n) => n.toFixed(2);
    return `M${f(i1[0])} ${f(i1[1])}A${R} ${R} 0 1 0 ${f(i2[0])} ${f(i2[1])}A${r} ${r} 0 0 1 ${f(i1[0])} ${f(i1[1])}Z`;
  }
  function rect(x, y, w, h) { return `M${x} ${y}h${w}v${h}h${-w}Z`; }
  function minaret(x, base, h, w) {
    return rect(x - w / 2, base - h, w, h) + rect(x - w * 0.8, base - h * 0.72, w * 1.6, 5) + onion(x, base - h, w * 0.75);
  }

  function skyline(base, seed, scale, color, lights) {
    const r = rng(seed);
    let d = '';
    let win = '';
    let x = -40;
    while (x < 1700) {
      const kind = r();
      if (kind < 0.18) { const h = (150 + r() * 120) * scale; d += minaret(x + 10, base, h, 14 * scale); x += 34 * scale; continue; }
      const w = (70 + r() * 120) * scale, h = (60 + r() * 110) * scale;
      d += rect(x, base - h, w, h + 200);
      if (r() < 0.65) d += onion(x + w / 2, base - h, Math.min(w * 0.38, 46 * scale));
      if (lights) for (let i = 0; i < 3; i++) if (r() < 0.6) win += `<path d="M${(x + 10 + r() * (w - 26)).toFixed(1)} ${(base - h + 18 + r() * (h - 30)).toFixed(1)}h7v12a3.5 3.5 0 0 1-7 0z" fill="#ffcf6e" opacity="${(0.45 + r() * 0.45).toFixed(2)}"/>`;
      x += w + r() * 18 * scale;
    }
    return `<path d="${d}" fill="${color}"/>${win}`;
  }

  function lantern(x, top, len, s) {
    const y = top + len;
    return `<line x1="${x}" y1="${top}" x2="${x}" y2="${y}" stroke="#d9b25a" stroke-width="1.2" opacity=".7"/>`
      + `<circle cx="${x}" cy="${y + 34 * s}" r="${46 * s}" fill="url(#lanternGlow)"/>`
      + `<path d="M${x - 9 * s} ${y + 8 * s}L${x} ${y}L${x + 9 * s} ${y + 8 * s}Z" fill="#c99a3c"/>`
      + `<path d="M${x - 14 * s} ${y + 10 * s}h${28 * s}l${6 * s} ${22 * s}l${-6 * s} ${22 * s}h${-28 * s}l${-6 * s} ${-22 * s}Z" fill="#ffcf6e" stroke="#c99a3c" stroke-width="${2 * s}"/>`
      + `<path d="M${x} ${y + 10 * s}v${44 * s}M${x - 18 * s} ${y + 32 * s}h${36 * s}" stroke="#c99a3c" stroke-width="${1.4 * s}" opacity=".8"/>`
      + `<path d="M${x - 8 * s} ${y + 54 * s}L${x} ${y + 64 * s}L${x + 8 * s} ${y + 54 * s}Z" fill="#c99a3c"/>`;
  }

  function symbols(icons) {
    // łuk od księgi w dłoniach Sheherezady ku górze
    const pts = [[622, 588], [690, 520], [736, 440], [752, 352], [730, 266], [678, 196]];
    return pts.map(([x, y], i) => {
      const s = 0.8 + i * 0.05;
      const r = 27 * s;
      const p = (icons && icons[ROLE_ICONS[i]]) || '';
      return `<g transform="translate(${x} ${y})">`
        + `<circle r="${r * 2.1}" fill="url(#symGlow)"/>`
        + `<circle r="${r}" fill="#3a0613" fill-opacity=".8" stroke="#ffd98a" stroke-width="1.6"/>`
        + `<g transform="translate(${-12 * s * 1.25} ${-12 * s * 1.25}) scale(${s * 1.25})" fill="none" stroke="#fff1c9" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</g>`
        + '</g>';
    }).join('');
  }

  function sparkleTrail() {
    const r = rng(7);
    let out = '';
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const x = 570 + 190 * Math.sin(t * Math.PI * 0.95) + (r() - 0.5) * 50;
      const y = 640 - 470 * t + (r() - 0.5) * 36;
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.8 + r() * 2.2).toFixed(2)}" fill="#ffe3a0" opacity="${(0.3 + r() * 0.7).toFixed(2)}"/>`;
    }
    return out;
  }

  // Księżniczka Sheherezada: siedzi na poduszce, w karminowej szacie ze złotymi lamówkami, z welonem
  // i diademem, opowiada z otwartej księgi – z księgi wznoszą się symbole ról warsztatu.
  function princess() {
    const gold = '#f2c86a';
    return `
<g class="princess">
  <!-- welon za postacią -->
  <path d="M444 338C392 326 330 352 300 410C266 478 262 590 226 690C214 724 236 742 262 724C300 696 318 640 340 590C360 544 380 500 398 470Z" fill="url(#veil)" stroke="${gold}" stroke-width="1.4" stroke-opacity=".55"/>
  <!-- poduszka -->
  <path d="M206 842C206 812 262 800 330 798L560 798C628 800 676 812 676 842C676 872 628 886 560 888L330 888C262 886 206 872 206 842Z" fill="url(#cushion)" stroke="${gold}" stroke-width="2.5"/>
  <path d="M232 842H650" stroke="${gold}" stroke-width="1.2" stroke-dasharray="2 9" opacity=".8"/>
  <path d="M208 836l-14 30M674 836l14 30" stroke="${gold}" stroke-width="3" stroke-linecap="round"/>
  <circle cx="193" cy="870" r="6" fill="${gold}"/><circle cx="689" cy="870" r="6" fill="${gold}"/>
  <!-- włosy opadające na plecy -->
  <path d="M404 352C376 362 360 396 358 440C356 500 344 560 334 616C328 650 340 668 360 660C378 652 382 616 388 584C396 540 402 500 412 466C420 436 420 392 404 352Z" fill="#14020a"/>
  <!-- suknia (spódnica na poduszce) -->
  <path d="M398 590C372 650 330 720 266 790C252 806 262 820 286 820L624 822C650 822 660 806 646 790C612 754 566 726 520 708C486 694 468 650 456 594Z" fill="url(#gown)"/>
  <path d="M266 806C380 816 520 818 640 806" fill="none" stroke="${gold}" stroke-width="3"/>
  <path d="M276 794C390 802 512 804 628 794" fill="none" stroke="${gold}" stroke-width="1.2" opacity=".7"/>
  <!-- tułów -->
  <path d="M420 446C406 456 396 480 394 512C392 548 394 576 398 600L458 600C462 572 470 540 472 512C474 484 464 458 448 448Z" fill="url(#gown)"/>
  <path d="M396 592L460 592L458 606L398 606Z" fill="${gold}"/>
  <circle cx="428" cy="599" r="5" fill="#b3122f" stroke="${gold}" stroke-width="1.5"/>
  <!-- ramię i przedramię z dłońmi przy księdze -->
  <path d="M452 470C470 486 478 520 480 556C482 584 494 604 520 616L560 626C574 630 576 646 562 650L518 646C480 640 456 614 448 580C440 546 436 508 440 478Z" fill="url(#gown)"/>
  <path d="M510 612l8 -2l6 30l-8 2z" fill="${gold}"/>
  <path d="M556 622C572 620 586 626 588 636C590 646 578 652 566 650Z" fill="#2a0610"/>
  <!-- fałdy i haft sukni -->
  <path d="M430 612C420 670 392 730 340 790M450 612C452 680 446 740 430 800M470 640C500 690 540 740 580 790" fill="none" stroke="#c2304a" stroke-width="2" opacity=".45"/>
  <path d="M286 784C392 792 514 794 626 784" fill="none" stroke="${gold}" stroke-width="5" stroke-dasharray="1 9" stroke-linecap="round" opacity=".9"/>
  <path d="M520 612l6 -1l7 30l-6 2z" fill="#c2304a" opacity=".6"/>
  <g transform="translate(440 452) scale(1.13) translate(-440 -452)">
  <!-- szyja i głowa z profilu (twarzą do księgi) -->
  <path d="M424 452C414 446 404 430 400 410C396 388 400 366 414 352C428 338 448 334 464 342C478 349 486 362 486 376C486 384 484 390 490 398C494 404 492 408 486 410C488 414 486 418 482 418C484 424 480 430 472 430C466 434 458 434 452 436C450 446 452 456 456 466Z" fill="url(#skin)"/>
  <path d="M464 342C478 349 486 362 486 376C486 384 484 390 490 398C494 404 492 408 486 410C488 414 486 418 482 418C484 424 480 430 472 430" fill="none" stroke="${gold}" stroke-width="1.6" stroke-opacity=".75"/>
  <!-- włosy nad czołem i kok -->
  <path d="M414 352C426 336 452 332 468 342C458 340 440 342 428 352C418 362 414 378 416 394C408 384 406 366 414 352Z" fill="#14020a"/>
  <ellipse cx="404" cy="360" rx="20" ry="17" fill="#14020a"/>
  <!-- diadem z klejnotem -->
  <path d="M410 362C428 346 452 342 474 350" fill="none" stroke="${gold}" stroke-width="4" stroke-linecap="round"/>
  <path d="M440 346l4 -14l4 14z" fill="${gold}"/>
  <circle cx="444" cy="330" r="4.5" fill="#d61f44" stroke="${gold}" stroke-width="1.4"/>
  <circle cx="470" cy="352" r="3.6" fill="#d61f44" stroke="${gold}" stroke-width="1.2"/>
  <!-- kolczyk -->
  <circle cx="436" cy="408" r="2.6" fill="${gold}"/><path d="M436 410l-4 10h8z" fill="${gold}"/>
  </g>
  <!-- naszyjnik -->
  <path d="M428 458C436 470 452 472 462 462" fill="none" stroke="${gold}" stroke-width="2.4"/>
  <circle cx="446" cy="470" r="3.6" fill="#d61f44" stroke="${gold}" stroke-width="1.2"/>
  <!-- otwarta księga w dłoniach -->
  <ellipse cx="584" cy="612" rx="120" ry="80" fill="url(#bookGlow)"/>
  <g transform="rotate(-14 584 626)">
    <path d="M520 618L520 648C548 640 568 642 584 656C600 642 620 640 648 648L648 618C620 610 600 612 584 626C568 612 548 610 520 618Z" fill="#7a0f22" stroke="${gold}" stroke-width="1.6"/>
    <path d="M584 650C568 638 550 636 528 642L528 614C550 608 568 610 584 624Z" fill="url(#page)"/>
    <path d="M584 650C600 638 618 636 640 642L640 614C618 608 600 610 584 624Z" fill="url(#page)"/>
    <path d="M584 624V650" stroke="#b08a4a" stroke-width="1.2"/>
  </g>
</g>`;
  }

  // Okładka: pełny rysunek (viewBox 1600×1000). opts.viewBox – przycięcie (np. na ekran kafelków).
  function cover(opts = {}) {
    const icons = root.ICONS || null;
    const vb = opts.viewBox || '0 0 1600 1000';
    return unique(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="${opts.align || 'xMinYMid slice'}" class="scene-svg" aria-hidden="true">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16020a"/><stop offset=".42" stop-color="#3f0614"/><stop offset=".78" stop-color="#720d22"/><stop offset="1" stop-color="#9c1730"/></linearGradient>
  <radialGradient id="moonGlow"><stop offset="0" stop-color="#ffe7a8" stop-opacity=".5"/><stop offset=".45" stop-color="#ffcf6e" stop-opacity=".14"/><stop offset="1" stop-color="#ffcf6e" stop-opacity="0"/></radialGradient>
  <radialGradient id="moon" cx=".42" cy=".38"><stop offset="0" stop-color="#fff6d8"/><stop offset=".6" stop-color="#ffd987"/><stop offset="1" stop-color="#eaa840"/></radialGradient>
  <radialGradient id="bookGlow" cx=".5" cy=".5"><stop offset="0" stop-color="#fff0c0" stop-opacity=".9"/><stop offset=".4" stop-color="#ffcf6e" stop-opacity=".32"/><stop offset="1" stop-color="#ffcf6e" stop-opacity="0"/></radialGradient>
  <radialGradient id="symGlow"><stop offset="0" stop-color="#ffe7a8" stop-opacity=".45"/><stop offset="1" stop-color="#ffe7a8" stop-opacity="0"/></radialGradient>
  <radialGradient id="lanternGlow"><stop offset="0" stop-color="#ffcf6e" stop-opacity=".5"/><stop offset="1" stop-color="#ffcf6e" stop-opacity="0"/></radialGradient>
  <linearGradient id="page" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f1dfb8"/></linearGradient>
  <linearGradient id="dune" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a0817"/><stop offset="1" stop-color="#170207"/></linearGradient>
  <linearGradient id="gown" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#a5142f"/><stop offset=".55" stop-color="#6e0b1f"/><stop offset="1" stop-color="#3a0510"/></linearGradient>
  <linearGradient id="cushion" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b3192f"/><stop offset="1" stop-color="#5a0816"/></linearGradient>
  <linearGradient id="skin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a0710"/><stop offset="1" stop-color="#4a1420"/></linearGradient>
  <linearGradient id="veil" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a" stop-opacity=".42"/><stop offset="1" stop-color="#ffd98a" stop-opacity=".08"/></linearGradient>
</defs>
<rect width="1600" height="1000" fill="url(#sky)"/>
${stars(170, 3, 1600, 820)}
<circle cx="440" cy="380" r="360" fill="url(#moonGlow)"/>
<circle cx="440" cy="380" r="172" fill="url(#moon)"/>
<circle cx="392" cy="318" r="20" fill="#e9b45a" opacity=".22"/><circle cx="500" cy="448" r="28" fill="#e9b45a" opacity=".18"/><circle cx="478" cy="300" r="11" fill="#e9b45a" opacity=".2"/>
<path d="M110 1000V430C110 290 280 190 440 70C600 190 770 290 770 430V1000" fill="none" stroke="#e7c27a" stroke-width="2" opacity=".5"/>
<path d="M132 1000V436C132 306 292 214 440 100C588 214 748 306 748 436V1000" fill="none" stroke="#e7c27a" stroke-width="1" opacity=".3"/>
${lantern(1010, 0, 60, 0.8)}${lantern(1440, 0, 140, 0.9)}${lantern(1220, 0, 30, 0.7)}
${skyline(880, 11, 1, '#3d0614', false)}
${skyline(915, 29, 0.8, '#22030c', true)}
<path d="M0 905C260 880 420 930 700 912C980 894 1220 930 1600 900V1000H0Z" fill="url(#dune)"/>
${sparkleTrail()}
${symbols(icons)}
${princess()}
</svg>`, opts.id || 'c');
  }

  // każdy rysunek ma własne identyfikatory gradientów (okładka i baner mogą być w dokumencie jednocześnie)
  function unique(svg, p) { return svg.replace(/id="([\w-]+)"/g, `id="${p}-$1"`).replace(/url\(#([\w-]+)\)/g, `url(#${p}-$1)`); }

  // Godło: złoty półksiężyc z gwiazdą i księgą na karminowym tle (pasek, ikona aplikacji).
  let emblemN = 0;
  function emblem(size = 32, round = true) {
    return unique(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
<defs><linearGradient id="emBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5c0716"/><stop offset="1" stop-color="#b3192f"/></linearGradient>
<linearGradient id="emGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1c4"/><stop offset="1" stop-color="#f0b441"/></linearGradient>
</defs>
${round ? '<circle cx="32" cy="32" r="31" fill="url(#emBg)"/>' : '<rect width="64" height="64" rx="15" fill="url(#emBg)"/>'}
<path d="${crescent(28, 30, 17, 35.5, 24, 15)}" fill="url(#emGold)"/>
<path d="M44 33l1.7 4.6 4.6 1.7-4.6 1.7L44 45.6l-1.7-4.6-4.6-1.7 4.6-1.7z" fill="url(#emGold)"/>
<path d="M17 50c4.5-2.4 10-2.4 15 0c5-2.4 10.5-2.4 15 0" stroke="url(#emGold)" stroke-width="2.4" fill="none" stroke-linecap="round"/>
</svg>`, 'e' + (emblemN++));
  }

  const api = { cover, emblem, ROLE_ICONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Scene = api;
})(typeof window !== 'undefined' ? window : globalThis);
