'use strict';
// Grupa miesiąca: którzy uczestnicy są pod opieką pracowni w danym miesiącu. Ten sam kod liczy grupę w oknie
// (window.Groups) i w procesie głównym (require) – plany, oceny i komplet zawsze widzą te same osoby.
// Zapis: data.groups = { [id pracowni]: { 'RRRR-MM': [id uczestników] } }. Psycholog i logopeda nie mają grup miesięcznych.
(function (root, make) { const G = make(); if (typeof module === 'object' && module.exports) module.exports = G; else root.Groups = G; })(typeof window !== 'undefined' ? window : globalThis, () => {
  const ym = (s) => String(s || '').slice(0, 7);
  const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ''));
  const shift = (month, n) => { const k = +month.slice(0, 4) * 12 + +month.slice(5, 7) - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; };

  // Miesiąc roboczy: wybrany ręcznie (obowiązuje do końca miesiąca, w którym go wybrano) albo bieżący, a po 20. dniu – następny.
  function workMonth(shell, today) {
    const now = ym(today);
    if (shell && isMonth(shell.month) && shell.monthSet === now) return shell.month;
    return +String(today).slice(8, 10) > 20 ? shift(now, 1) : now;
  }

  // Grupa profilu w okresie from–to. source: 'chosen' – wybrana na ten okres (kilka miesięcy = suma), 'near' – jeszcze
  // niewybrana, więc propozycja z najbliższego wybranego miesiąca, 'assigned' – przypisani do pracowni, 'support' – specjalista.
  function resolve(groups, participants, workshop, from, to) {
    const active = (participants || []).filter((p) => p.active !== false);
    if (!workshop) return { list: [], source: 'assigned', month: '' };
    if (workshop.kind === 'specialist') { const marked = active.filter((p) => (p.support || []).includes(workshop.id)); return { list: marked.length ? marked : active, source: 'support', month: '' }; }
    const mine = (groups || {})[workshop.id] || {}; const keys = Object.keys(mine).filter(isMonth).sort();
    const a = ym(from); const b = ym(to) || a;
    const pick = (ks) => { const ids = new Set(ks.flatMap((k) => mine[k] || [])); return active.filter((p) => ids.has(p.id)); };
    const inside = keys.filter((k) => k >= a && k <= b);
    if (inside.length) return { list: pick(inside), source: 'chosen', month: inside[inside.length - 1] };
    const near = keys.filter((k) => k < a).pop() || keys.find((k) => k > b);
    if (near) return { list: pick([near]), source: 'near', month: near };
    return { list: active.filter((p) => p.workshopId === workshop.id), source: 'assigned', month: '' };
  }

  return { ym, isMonth, shift, workMonth, resolve };
});
