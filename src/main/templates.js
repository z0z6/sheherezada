'use strict';
// Wzory dokumentów warsztatu – zbudowane na przekazanej dokumentacji psychologa WTZ:
//  • ocena psychologiczna (bank zdań: postęp ↔ wniosek do dalszej pracy, 5 sfer),
//  • IPR – część dotycząca terapii psychologicznej (N/P/O),
//  • diagnoza funkcjonalna (5 punktów),
//  • kwestionariusz oceny kompleksowej (decyzja rady, 37 kryteriów w 3 sferach, ocena w skali do 10),
//  • roczny program terapii psychologicznej (cele, zadania, tygodniowy podział godzin),
//  • sprawozdanie roczne z pracy (dla każdej roli),
//  • plan pracy pracowni (miesięczny: cele działań, tematy przewodnie, metody, formy, materiały, efekty),
//  • roczny plan rehabilitacji i terapii pracowni (załącznik) oraz zbiór rocznych planów wszystkich pracowni.
// Dokument wzoru = { type: 'tpl', templateId, participantId (albo null – dokument grupy), role, date, from, to, data }.
// data przechowuje stan sekcji; pola z { auto: true } odświeżają się z ocen (przycisk „Z ocen”).

const X = require('./text');
const AS = require('./assessment');
const W = require('./templates-wtz');
const PL = require('./planner');

const WORKSHOP_ROLES = ['multimedialna', 'gospodarstwo', 'artystyczna', 'ogrodnicza'];
const isWorkshop = (w) => w && !w.general && w.kind !== 'specialist';

const TEMPLATES = [
  { id: 'psych-ocena', title: 'Ocena psychologiczna', icon: 'brain', scope: 'participant', roles: ['psycholog'], period: 'year',
    desc: 'Podsumowanie postępów terapii psychologicznej: zdania z banku w 5 sferach i wnioski do dalszej pracy' },
  { id: 'psych-ipr', title: 'IPR – terapia psychologiczna', icon: 'compass', scope: 'participant', roles: ['psycholog'], period: 'year',
    desc: 'Część IPR wypełniana przez psychologa: umiejętności w sferach z oznaczeniem N/P/O' },
  { id: 'diagnoza', title: 'Diagnoza funkcjonalna', icon: 'eye', scope: 'participant', roles: null, period: 'year',
    desc: 'Warunki życia, zaradność, rozwój społeczny i emocjonalny, poznawczy i komunikacja, kompetencje zawodowe' },
  { id: 'kwestionariusz', title: 'Kwestionariusz oceny kompleksowej', icon: 'seal', scope: 'participant', roles: null, period: 'complex',
    desc: 'Decyzja rady programowej, 37 kryteriów w 3 sferach z opisem, podsumowania i oceny w skali do 10' },
  { id: 'psych-program', title: 'Roczny program terapii psychologicznej', icon: 'route', scope: 'group', roles: ['psycholog'], period: 'calendar',
    desc: 'Cele i czynności w 4 sferach, zadania psychologa, przewidywane efekty i tygodniowy podział godzin' },
  { id: 'sprawozdanie', title: 'Sprawozdanie roczne z pracy', icon: 'books', scope: 'group', roles: null, period: 'calendar',
    desc: 'Kogo obejmowało wsparcie, postępy grupy w obszarach Twojego profilu, wnioski i rekomendacje' },
  { id: 'plan-pracowni', title: 'Plan pracy pracowni', icon: 'calendar', scope: 'group', roles: WORKSHOP_ROLES, period: 'month',
    desc: 'Miesięczny plan w układzie warsztatu: cele działań, tematy przewodnie zajęć, metody, formy, materiały i przewidywane efekty' },
  { id: 'plan-roczny-pracowni', title: 'Roczny plan pracowni', icon: 'route', scope: 'group', roles: WORKSHOP_ROLES, period: 'calendar',
    desc: 'Załącznik do rocznych planów warsztatu: koszt materiałów, cele główne, zakres działań w ciągu roku i przewidywane efekty' },
  { id: 'plany-roczne', title: 'Roczne plany pracowni – zbiór', icon: 'books', scope: 'all', roles: null, period: 'calendar',
    desc: 'Strona tytułowa z listą załączników i roczne plany wszystkich pracowni w jednym dokumencie (z zapisanych planów rocznych)' }
];

// Schemat sekcji (dla edytora w oknie) – treść banków pochodzi z templates-wtz.js.
function schema(id) {
  switch (id) {
    case 'psych-ocena': return [
      { id: 'bank', type: 'pair', heading: 'Postępy i wnioski do dalszej pracy', hint: 'Lewe pole – poprawa w ocenianym okresie (część „Prowadzone działania przyniosły…”), prawe – praca na kolejny rok („Wnioski do dalszej pracy”). „Z ocen” zaznacza na podstawie dziennika ocen.', groups: W.PSYCH_BANK.map((g) => ({ id: g.id, label: g.label, items: g.items.map((i) => ({ id: i.id, a: i.progress, b: i.next })) })) },
      { id: 'uwagi', type: 'text', heading: 'Uwagi (opcjonalnie, na końcu dokumentu)' }
    ];
    case 'psych-ipr': return [
      { id: 'npo', type: 'npo', heading: 'II. Terapia psychologiczna (wypełnia psycholog)', hint: 'N – nauka, P – podtrzymywanie, O – czynność opanowana. „Z ocen”: poziom 4 – O, 3 – P, niżej – N.', groups: W.PSYCH_IPR.map((g) => ({ id: g.id, label: g.label, items: g.items.map((i) => ({ id: i.id, text: i.text })) })) },
      { id: 'wspolpraca', type: 'text', heading: 'III. Formy współpracy z rodziną lub opiekunami w realizacji programu rehabilitacji i terapii' },
      { id: 'odpowiedzialni', type: 'text', heading: 'IV. Osoby odpowiedzialne za realizację programu terapii' }
    ];
    case 'diagnoza': return W.DIAGNOSIS.map((d, i) => ({ id: d.id, type: 'text', heading: `${i + 1}. ${d.heading}`, hint: d.hint || '', rows: 4 }));
    case 'kwestionariusz': return [
      { id: 'decyzja', type: 'decision', heading: 'Rada programowa na podstawie dokonanej oceny kompleksowej decyduje o:', options: W.COMPLEX_DECISIONS },
      { id: 'terapeuta', type: 'line', heading: 'Terapeuta prowadzący' },
      { id: 'kryteria', type: 'criteria', heading: 'Kryteria oceny', groups: W.COMPLEX_FORM.map((g) => ({ id: g.id, label: g.label, items: g.items.map((i) => ({ id: i.id, text: i.text })) })) }
    ];
    case 'psych-program': return [
      { id: 'cele', type: 'table', heading: 'Cele do realizacji w sferach', cols: ['Cele do realizacji', 'Wykonywane czynności', 'Termin realizacji'] },
      { id: 'zadania', type: 'table', heading: 'Pozostałe zadania psychologa', cols: ['Cele do realizacji', 'Wykonywane czynności', 'Termin realizacji'] },
      { id: 'efekty', type: 'text', heading: 'Realizując zamierzone zadania planujemy osiągnąć (każdy punkt w osobnej linii)' },
      { id: 'zmiany', type: 'text', heading: 'Plan pracy może ulec modyfikacji w związku z (każdy punkt w osobnej linii)' },
      { id: 'odpowiedzialni', type: 'text', heading: 'Osoby odpowiedzialne za realizację IPR w gabinecie psychologa' },
      { id: 'tydzien', type: 'table', heading: 'Zadania realizowane przez psychologa – podział czasu pracy w tygodniu', cols: ['Rodzaj prowadzonych działań', 'Godzin w tygodniu'] }
    ];
    case 'plan-pracowni': return [
      { id: 'terapeuta', type: 'line', heading: 'Terapeuta zajęciowy' },
      { id: 'cele', type: 'text', heading: 'Cele działań (każdy w osobnej linii)', rows: 6 },
      { id: 'tematy', type: 'table', heading: 'Tematy przewodnie zajęć', cols: ['Temat', 'Opis'] },
      { id: 'metody', type: 'table', heading: 'Metody pracy', cols: ['Metoda', 'Opis'] },
      { id: 'formy', type: 'table', heading: 'Formy pracy', cols: ['Forma', 'Opis'] },
      { id: 'materialy', type: 'text', heading: 'Materiały i pomoce dydaktyczne (każdy punkt w osobnej linii)', rows: 4 },
      { id: 'efekty', type: 'text', heading: 'Przewidywane efekty (każdy w osobnej linii)', rows: 5 }
    ];
    case 'plan-roczny-pracowni': return [
      { id: 'zalacznik', type: 'line', heading: 'Numer załącznika' },
      { id: 'instruktor', type: 'line', heading: 'Instruktor terapii zajęciowej' },
      { id: 'koszt', type: 'line', heading: 'Koszt materiałów na rok (zł)', hint: 'np. 7 000,00' },
      { id: 'zrodlo', type: 'line', heading: 'Źródło finansowania' },
      { id: 'cele', type: 'text', heading: 'Cele główne (każdy w osobnej linii)', rows: 5 },
      { id: 'zakres', type: 'text', heading: 'Zakres działań w ciągu roku (każdy punkt w osobnej linii)', rows: 8 },
      { id: 'efekty', type: 'text', heading: 'Przewidywane efekty dla uczestników (każdy w osobnej linii)', rows: 5 }
    ];
    case 'plany-roczne': return [
      { id: 'tytul', type: 'line', heading: 'Nazwa warsztatu na stronie tytułowej', hint: 'Plan każdej pracowni pochodzi z ostatnio zapisanego „Rocznego planu pracowni” na ten rok; gdy go nie ma, Sheherezada ułoży go z profilu pracowni.' }
    ];
    case 'sprawozdanie': return [
      { id: 'wstep', type: 'text', heading: 'Kogo obejmowało wsparcie', rows: 3 },
      { id: 'obszary', type: 'text', heading: 'Postępy w obszarach', rows: 8 },
      { id: 'wnioski', type: 'text', heading: 'Wnioski i rekomendacje do dalszej pracy (każdy punkt w osobnej linii)', rows: 4 }
    ];
    default: return [];
  }
}

const def = (id) => TEMPLATES.find((t) => t.id === id) || null;

function periodFor(kind, date) {
  const d = X.parseIso(date) || new Date();
  const y = d.getFullYear();
  if (kind === 'calendar') return { from: X.iso(new Date(y, 0, 1, 12)), to: X.iso(new Date(y, 11, 31, 12)) };
  if (kind === 'complex') return AS.periodFor('complex', date);
  if (kind === 'month') return { from: X.iso(new Date(y, d.getMonth(), 1, 12)), to: X.iso(new Date(y, d.getMonth() + 1, 0, 12)) };
  return { from: X.iso(new Date(y, d.getMonth() - 11, 1, 12)), to: X.iso(new Date(y, d.getMonth() + 1, 0, 12)) };
}

// ───────────── statystyki z dziennika ocen ─────────────
function statsFor(t, ctx, participantId) {
  const pseudo = { type: 'year', participantId, from: t.from, to: t.to, workshopIds: ctx.workshops.map((w) => w.id) };
  return AS.computeStats(pseudo, ctx);
}
const rated = (stats, ids) => ids.map((s) => stats.skills[s]).filter((st) => st && st.n);
const levelOf = (stats, ids) => { const r = rated(stats, ids); return r.length ? AS.avg(r.map((st) => (st.end != null ? st.end : st.avg))) : null; };
const changeOf = (stats, ids) => { const c = rated(stats, ids).map((st) => AS.change('year', st)).filter((x) => x != null); return c.length ? Math.max(...c) : null; };

const LEVEL_TEXT = [
  '{osoba} nie podejmuje jeszcze samodzielnych prób w tym zakresie.',
  '{osoba} wymaga w tym zakresie pełnej pomocy.',
  '{osoba} wymaga w tym zakresie częściowej pomocy.',
  '{osoba} radzi sobie w tym zakresie z niewielką pomocą lub po ukierunkowaniu słownym.',
  '{osoba} radzi sobie w tym zakresie samodzielnie i poprawnie.'
];

// ───────────── tworzenie i odświeżanie ─────────────
function newTemplateDoc(id, { templateId, participant, date, role, group, workshops, marks, settings }) {
  const d = def(templateId);
  if (!d) throw new Error('Nieznany wzór dokumentu.');
  if (d.scope === 'participant' && !participant) throw new Error('Wybierz uczestnika.');
  const day = date || X.today();
  const per = periodFor(d.period, day);
  const t = {
    id, type: 'tpl', templateId, participantId: d.scope === 'participant' ? participant.id : null, role: role || '',
    date: day, from: participant && participant.admission && participant.admission > per.from && participant.admission < per.to ? participant.admission : per.from, to: per.to,
    groupIds: (group || []).map((p) => p.id), data: {}, notes: ''
  };
  refreshTemplate(t, { workshops, marks, settings, person: participant || {}, group: group || [], saved: [] }, true);
  return t;
}

// all = także zaznaczenia (bank zdań, N/P/O) – przy tworzeniu i po „Z ocen”; pola poprawione ręcznie zostają.
function refreshTemplate(t, ctx, all) {
  const D = t.data;
  const txt = (key, value) => { const cur = D[key]; if (!cur || cur.auto !== false) D[key] = { text: value || '', auto: true }; };
  const person = ctx.person || {};
  const P = ctx.settings.profile;
  switch (t.templateId) {
    case 'psych-ocena': {
      const stats = statsFor(t, ctx, t.participantId);
      if (all || !D.bank) {
        const a = [], b = [];
        for (const g of W.PSYCH_BANK) for (const it of g.items) {
          const ch = changeOf(stats, it.skills), lv = levelOf(stats, it.skills);
          if (ch != null && ch >= 0.5) a.push(it.id);
          if (lv != null && lv < 3.5) b.push(it.id);
        }
        D.bank = { a, b };
      }
      if (!D.uwagi) D.uwagi = { text: '', auto: false };
      break;
    }
    case 'psych-ipr': {
      const stats = statsFor(t, ctx, t.participantId);
      if (all || !D.npo) {
        D.npo = {};
        for (const g of W.PSYCH_IPR) for (const it of g.items) {
          const lv = levelOf(stats, it.skills);
          D.npo[it.id] = lv == null ? '' : lv >= 3.5 ? 'O' : lv >= 2.5 ? 'P' : 'N';
        }
      }
      txt('wspolpraca', 'Ustalenie form współpracy w celu uzyskania planowanych efektów.\nKontakt telefoniczny.\nZapoznanie z IPRiT oraz oceną roczną – podczas spotkań z rodzicami / opiekunami.');
      txt('odpowiedzialni', ['kierownik WTZ', `psycholog${P.name ? ' – ' + P.name : ''}`].join('\n'));
      break;
    }
    case 'diagnoza': {
      const stats = statsFor(t, ctx, t.participantId);
      const areas = new Map(ctx.workshops.flatMap((w) => w.areas.map((ar) => [ar.id, { w, ar }])));
      for (const d of W.DIAGNOSIS) {
        if (!d.areas.length) { if (!D[d.id]) D[d.id] = { text: '', auto: false }; continue; }
        const list = d.areas.flatMap((id) => (id === '@workshop'
          ? ctx.workshops.filter((w) => w.id === person.workshopId).flatMap((w) => w.areas.filter((ar) => AS.areaPart(w, ar) === 'III').map((ar) => ({ w, ar })))
          : areas.has(id) ? [areas.get(id)] : []));
        const parts = list.filter(({ ar }) => ar.skills.some((s) => stats.skills[s.id] && stats.skills[s.id].n)).map(({ ar }) => AS.areaText(ar, stats, 'year', ctx.settings, person));
        txt(d.id, parts.join(' '));
      }
      break;
    }
    case 'kwestionariusz': {
      const stats = statsFor(t, ctx, t.participantId);
      if (!D.decyzja) D.decyzja = { option: '3', sub: 'a' };
      if (!D.terapeuta) D.terapeuta = { text: (ctx.workshops.find((w) => w.id === person.workshopId) || {}).instructor || '' };
      const K = D.kryteria || (D.kryteria = { items: {}, summary: {}, score: {} });
      for (const g of W.COMPLEX_FORM) {
        const levels = [];
        for (const it of g.items) {
          const lv = levelOf(stats, it.skills), ch = changeOf(stats, it.skills);
          if (lv != null) levels.push({ it, lv });
          const text = lv == null ? '' : X.personalize(LEVEL_TEXT[Math.round(lv)] + (ch != null && ch >= 0.5 ? ' W ocenianym okresie widoczny jest postęp.' : ch != null && ch <= -0.5 ? ' W ocenianym okresie obserwuje się obniżenie poziomu.' : ''), person);
          const cur = K.items[it.id];
          if (!cur || cur.auto !== false) K.items[it.id] = { text, auto: true };
        }
        const sorted = [...levels].sort((x, y) => y.lv - x.lv);
        const best = sorted.filter((x) => x.lv >= 3).slice(0, 3).map((x) => X.lower(x.it.text));
        const weak = sorted.filter((x) => x.lv < 3).slice(-3).map((x) => X.lower(x.it.text));
        const sum = [
          best.length ? `{osoba} najlepiej radzi sobie w zakresie: ${X.joinList(best, '; ')}.` : '',
          weak.length ? `Najwięcej wsparcia wymaga w zakresie: ${X.joinList(weak, '; ')}.` : ''
        ].filter(Boolean).join(' ');
        const cs = K.summary[g.id];
        if (!cs || cs.auto !== false) K.summary[g.id] = { text: X.personalize(sum, person), auto: true };
        const avg = levels.length ? AS.avg(levels.map((x) => x.lv)) : null;
        const sc = K.score[g.id];
        if (!sc || sc.auto !== false) K.score[g.id] = { value: avg == null ? '' : String(Math.max(1, Math.round((avg / 4) * 10))), auto: true };
      }
      break;
    }
    case 'psych-program': {
      if (!D.cele) D.cele = { rows: W.PSYCH_PROGRAM.goals.map((r) => [...r]) };
      if (!D.zadania) D.zadania = { rows: W.PSYCH_PROGRAM.tasks.map((r) => [...r]) };
      txt('efekty', W.PSYCH_PROGRAM.results.join('\n'));
      txt('zmiany', W.PSYCH_PROGRAM.changes.join('\n'));
      txt('odpowiedzialni', [`psycholog${P.name ? ': ' + P.name : ''}`, 'kierownik WTZ'].join('\n'));
      if (!D.tydzien) D.tydzien = { rows: W.PSYCH_PROGRAM.week.map((r) => [...r]) };
      break;
    }
    case 'plan-pracowni': {
      const w = ctx.workshops.find((x) => x.id === t.role);
      if (!w) break;
      const m = monthPlanTexts(t, w, ctx);
      if (!D.terapeuta) D.terapeuta = { text: w.instructor || P.name || '' };
      txt('cele', m.goals.join('\n'));
      if (all || !D.tematy) D.tematy = { rows: m.themes };
      if (!D.metody) D.metody = { rows: W.PLAN_METHODS.map((r) => [...r]) };
      if (!D.formy) D.formy = { rows: W.PLAN_FORMS.map((r) => [...r]) };
      txt('materialy', m.materials.join('\n'));
      txt('efekty', m.effects.join('\n'));
      break;
    }
    case 'plan-roczny-pracowni': {
      const w = ctx.workshops.find((x) => x.id === t.role);
      if (!w) break;
      const y = yearPlanTexts(w, ctx);
      if (!D.zalacznik) D.zalacznik = { text: String(annexNo(w.id, ctx.workshops)) };
      if (!D.instruktor) D.instruktor = { text: w.instructor || P.name || '' };
      if (!D.koszt) D.koszt = { text: '' };
      if (!D.zrodlo) D.zrodlo = { text: '' };
      txt('cele', y.goals.join('\n')); txt('zakres', y.scope.join('\n')); txt('efekty', y.effects.join('\n'));
      break;
    }
    case 'plany-roczne': {
      if (!D.tytul) D.tytul = { text: String(P.institution || 'Warsztat Terapii Zajęciowej').split('\n')[0].trim() };
      break;
    }
    case 'sprawozdanie': {
      const r = reportTexts(t, ctx);
      txt('wstep', r.intro); txt('obszary', r.areas); txt('wnioski', r.conclusions);
      break;
    }
    default: break;
  }
  return t;
}

const ROLE_WORK = { psycholog: 'opieką psychologiczną', logopeda: 'terapią logopedyczną' };
const ROLE_OF = { psycholog: 'psychologa', logopeda: 'logopedy' };

// Sprawozdanie: skład grupy (orzeczenia), średni poziom i zmiana w obszarach profilu roli, najsłabsze umiejętności.
function reportTexts(t, ctx) {
  const DOC = require('./documents');
  const w = ctx.workshops.find((x) => x.id === t.role) || null;
  const group = ctx.group || [];
  const year = X.parseIso(t.from).getFullYear();
  const codes = new Map();
  for (const p of group) for (const c of (p.disability && p.disability.codes) || []) codes.set(c, (codes.get(c) || 0) + 1);
  const codeTxt = [...codes.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}${DOC.CODES[c] ? ' (' + DOC.CODES[c] + ')' : ''} – ${n} ${X.plural(n, 'osoba', 'osoby', 'osób')}`);
  const who = ROLE_WORK[t.role] || (w ? `zajęciami w ${String(w.name).replace(/^Pracownia /i, 'pracowni ')}` : 'wsparciem');
  const intro = [
    `W roku ${year} ${who} ${group.length === 1 ? 'objęty był 1 uczestnik' : `objętych było ${group.length} ${X.plural(group.length, 'uczestnik', 'uczestników', 'uczestników')}`} warsztatu terapii zajęciowej.`,
    codeTxt.length ? `Grupa jest zróżnicowana pod względem przyczyn niepełnosprawności: ${X.joinList(codeTxt, ', ')}.` : '',
    w ? `Praca koncentrowała się na obszarach: ${X.joinList(w.areas.map((a) => X.lower(a.name)))}.` : ''
  ].filter(Boolean).join(' ');
  if (!w) return { intro, areas: '', conclusions: '' };
  const all = group.map((p) => statsFor(t, ctx, p.id));
  const paras = [], weak = [];
  for (const ar of w.areas) {
    const skillRows = ar.skills.map((s) => {
      const st = all.map((S) => S.skills[s.id]).filter((x) => x && x.n);
      const ch = st.map((x) => AS.change('year', x)).filter((c) => c != null);
      return { s, n: st.length, avg: st.length ? AS.avg(st.map((x) => x.avg)) : null, ch: ch.length ? AS.avg(ch) : null };
    }).filter((x) => x.n);
    if (!skillRows.length) continue;
    const avg = AS.avg(skillRows.map((x) => x.avg));
    const up = skillRows.filter((x) => x.ch != null && x.ch >= 0.3).sort((a, b) => b.ch - a.ch).slice(0, 3).map((x) => X.lower(x.s.name));
    paras.push(`W obszarze „${ar.name}” średni poziom grupy wynosi ${AS.pct(avg)} (${AS.levelName(ctx.settings, avg)}).${up.length ? ` Największy postęp dotyczył takich umiejętności, jak: ${X.joinList(up)}.` : ' Poziom umiejętności w tym obszarze pozostaje stabilny.'}`);
    weak.push(...skillRows.filter((x) => x.avg < 3));
  }
  const conclusions = weak.sort((a, b) => a.avg - b.avg).slice(0, 5).map((x) => `– dalsze rozwijanie umiejętności: ${X.lower(x.s.name)}`);
  if (conclusions.length) conclusions.push('– utrwalanie osiągniętych umiejętności i przenoszenie ich do codziennego funkcjonowania oraz pracy');
  return { intro, areas: paras.join('\n'), conclusions: conclusions.join('\n') };
}

// ───────────── plany pracowni ─────────────
const sentence = (x) => { const v = String(x || '').trim().replace(/[.;]+$/, ''); return v ? v.charAt(0).toUpperCase() + v.slice(1) + '.' : ''; };
const lowerFirst = (x) => { const v = String(x || '').trim().replace(/\.$/, ''); return v.charAt(0).toLowerCase() + v.slice(1); };
const workshopGen = (name) => String(name || '').replace(/^Pracownia/, 'Pracowni').replace(/na(?=\s|$)/g, 'nej');
const annexNo = (id, workshops) => {
  const list = annexList(workshops);
  const i = list.findIndex((w) => w.id === id);
  return i >= 0 ? i + 1 : list.length + 1;
};
function annexList(workshops) {
  const ws = workshops.filter(isWorkshop);
  const rank = (w) => { const i = W.ANNEX_ORDER.indexOf(w.id); return i < 0 ? 99 : i; };
  return [...ws].sort((a, b) => rank(a) - rank(b));
}

// Miesięczny plan pracowni: zajęcia sezonowe tego miesiąca mają pierwszeństwo, potem te,
// których umiejętności grupa ma najsłabiej opanowane. Dla miesięcy opisanych w dokumentacji warsztatu – tematy z niej.
function monthPlanTexts(t, w, ctx) {
  const month = X.parseIso(t.from).getMonth() + 1;
  const bank = W.WORKSHOP_PLANS[w.id] || {};
  const levels = PL.latestLevels(ctx.marks || [], t.to);
  const need = PL.skillNeeds(w.areas.flatMap((a) => a.skills.map((s) => s.id)), ctx.group || [], levels);
  const acts = w.activities.filter((a) => PL.inSeason(a, month))
    .map((a) => ({ a, seasonal: Array.isArray(a.months) && a.months.length ? 1 : 0, need: a.skills.length ? a.skills.reduce((s, id) => s + (need.get(id) || 3), 0) / a.skills.length : 0 }))
    .sort((x, y) => y.seasonal - x.seasonal || y.need - x.need).slice(0, 12).map((x) => x.a);
  const banked = bank.themes && bank.themes[month];
  let themes = banked ? banked.map((r) => [...r]) : [W.MONTH_FIRST, ...acts.map((a) => [a.name, lowerFirst(a.goal)])].map((r) => [...r]);
  if (!/^Podsumowanie/.test((themes[themes.length - 1] || [])[0] || '')) themes.push([...W.MONTH_LAST]);
  const goals = [...W.MONTH_GOALS, ...((bank.monthGoals && bank.monthGoals[month]) || w.goals || [])].map(sentence).filter(Boolean);
  const materials = banked && bank.materials ? bank.materials
    : [...new Set(acts.map((a) => sentence(a.materials)).filter(Boolean))].slice(0, 10);
  const skillName = new Map(w.areas.flatMap((a) => a.skills.map((s) => [s.id, s.name])));
  const skills = [...new Set(acts.flatMap((a) => a.skills))].sort((a, b) => (need.get(b) || 0) - (need.get(a) || 0)).slice(0, 8);
  const effects = banked && bank.effects && [9, 10, 11].includes(month) && bank.effects.autumn ? bank.effects.autumn
    : ['Uczestnik przestrzega zasad bezpieczeństwa i higieny pracy.',
      ...skills.map((s) => `Doskonali umiejętność: ${lowerFirst(skillName.get(s) || '')}.`),
      'Utrzymuje porządek na stanowisku pracy i właściwie segreguje materiały.',
      'Rozwija samodzielność oraz umiejętność współpracy z innymi uczestnikami.',
      'Potrafi omówić wykonane prace i wskazać własne osiągnięcia.'];
  return { goals: [...new Set(goals)], themes, materials, effects };
}

function yearPlanTexts(w, ctx) {
  const bank = W.WORKSHOP_PLANS[w.id] || {};
  const goals = bank.yearGoals || [...(w.goals || []).map(sentence), 'Nauka i utrwalanie zasad bezpieczeństwa i higieny pracy.', 'Rozwijanie umiejętności współpracy, komunikacji i odpowiedzialności podczas wspólnych działań w pracowni.', 'Przygotowanie uczestników do podjęcia pracy zarobkowej lub aktywności społecznej.'];
  const scope = bank.yearScope || [...w.areas.map((a) => `${a.name}: ${a.skills.map((s) => lowerFirst(s.name)).join(', ')}.`), 'Wyrabianie nawyku dokładności, staranności i wytrwałości w pracy.', 'Przestrzeganie regulaminu WTZ i zasad współpracy w grupie.', 'Sprzątanie stanowiska pracy i dbanie o porządek.'];
  const effects = bank.yearEffects || [...w.areas.map((a) => `Rozwój umiejętności w obszarze: ${lowerFirst(a.name)}.`), 'Wzrost samodzielności i systematyczności w pracy.', 'Integracja społeczna poprzez wspólne działania i udział w wydarzeniach lokalnych.', 'Przygotowanie do aktywności zawodowej i społecznej.'];
  return { goals, scope, effects };
}

// Roczny plan jednej pracowni (załącznik) – używany też w zbiorze planów warsztatu.
function annexBlocks(k, w, D, year, no) {
  const val = (id) => String((D[id] || {}).text || '').trim();
  const instr = val('instruktor');
  k.blocks.push({ kind: 'meta', align: 'right', runs: [{ text: 'Instruktor terapii zajęciowej', italic: true }], spaceAfter: 0 });
  if (instr) k.blocks.push({ kind: 'meta', align: 'right', runs: [{ text: instr, italic: true, bold: true }], spaceAfter: 10 });
  k.blocks.push({ kind: 'body', align: 'left', runs: [{ text: `Załącznik nr ${no || val('zalacznik') || '…'}`, bold: true }] });
  k.blocks.push({ kind: 'title', align: 'center', runs: [{ text: w.name, bold: true, italic: true }] });
  k.blocks.push({ kind: 'body', align: k.just, runs: [{ text: `Koszt materiałów do terapii zajęciowej w ${workshopGen(w.name)} zaplanowany na rok ${year} jest w wysokości ${val('koszt') || '……………'} zł – źródło finansowania: ${val('zrodlo') || '……………………'}.` }] });
  k.blocks.push({ kind: 'body', align: k.just, runs: [{ text: 'Zaplanowane środki zostaną przeznaczone na zakup materiałów niezbędnych do realizacji zajęć/terapii w w/w pracowni.', bold: true }] });
  k.blocks.push({ kind: 'heading', align: 'left', runs: [{ text: `Roczny plan rehabilitacji i terapii ${workshopGen(w.name)}`, bold: true, italic: true }] });
  k.subheading('Cele główne'); k.bullets(k.lines(val('cele')));
  k.subheading('Zakres działań w ciągu roku'); k.bullets(k.lines(val('zakres')));
  k.subheading('Przewidywane efekty dla uczestników'); k.bullets(k.lines(val('efekty')));
}

// ───────────── dokument ─────────────
function kit(ctx) {
  const T = ctx.settings.template, P = ctx.settings.profile;
  const blocks = [];
  const just = T.justify ? 'both' : 'left';
  const lines = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const k = {
    blocks, lines, just,
    p: (text, o = {}) => blocks.push({ kind: 'p', align: 'left', runs: [{ text }], ...o }),
    title: (text) => blocks.push({ kind: 'title', align: 'center', runs: [{ text, bold: true }] }),
    sub: (text) => blocks.push({ kind: 'p', align: 'center', runs: [{ text }], spaceBefore: 0 }),
    heading: (text) => blocks.push({ kind: 'heading', align: 'left', runs: [{ text, bold: true }] }),
    subheading: (text) => blocks.push({ kind: 'subheading', align: 'left', runs: [{ text, bold: true, italic: true }] }),
    body: (text) => { for (const l of lines(text)) blocks.push({ kind: 'body', align: just, runs: [{ text: l }] }); },
    bullets: (items) => { for (const l of items) blocks.push({ kind: 'bullet', align: just, runs: [{ text: String(l).replace(/^[-–•*]\s*/, '') }] }); },
    field: (label, value) => blocks.push({ kind: 'field', align: 'left', runs: [{ text: label + ': ' }, { text: value || '……………………………………', bold: !!value }] }),
    sign: (who) => { blocks.push({ kind: 'sign', align: 'center', runs: [{ text: '…………………………………………' }], first: true }); blocks.push({ kind: 'sign', align: 'center', runs: [{ text: who }] }); },
    header(date) {
      const head = lines(T.header || P.institution);
      head.forEach((l, i) => k.p(l, { kind: 'meta', align: 'center', runs: [{ text: l, bold: i === 0 }], spaceAfter: i === head.length - 1 ? 6 : 0 }));
      if (head.length) k.p('_'.repeat(78), { kind: 'meta', align: 'center', spaceAfter: 10 });
      k.p([P.city, date ? X.fmtDate(date) : ''].filter(Boolean).join(', '), { align: 'right', kind: 'meta', spaceAfter: 8 });
    },
    format: (landscape) => ({ font: T.font, size: Number(T.fontSize) || 12, lineSpacing: Number(T.lineSpacing) || 1.15, marginCm: Number(T.marginCm) || 2, indent: false, landscape: !!landscape })
  };
  return k;
}

const disLine = (p) => { const d = p.disability || {}; return [(d.codes || []).join(', '), d.degree].filter(Boolean).join('; '); };
const who = (p) => `uczestni${p.gender === 'k' ? 'czki' : 'ka'}`;

function buildTemplateModel(t, ctx) {
  const k = kit(ctx);
  const person = ctx.person || {};
  const P = ctx.settings.profile;
  const D = t.data;
  const year = X.parseIso(t.to).getFullYear();
  const pers = (s) => X.personalize(s, person);
  switch (t.templateId) {
    case 'psych-ocena': {
      k.header(t.date);
      k.title('OCENA PSYCHOLOGICZNA');
      k.sub(`podsumowująca postępy terapii psychologicznej z ${person.gender === 'k' ? 'uczestniczką' : 'uczestnikiem'} w roku ${year}`);
      k.p('', { spaceAfter: 6 });
      k.field(`Imię i nazwisko ${who(person)}`, X.fullName(person));
      k.field('Data urodzenia', X.fmtDate(person.birthDate, false));
      k.field('Niepełnosprawność', disLine(person));
      const sel = D.bank || { a: [], b: [] };
      const groups = W.PSYCH_BANK.map((g) => ({ g, items: g.items.filter((i) => sel.a.includes(i.id)) })).filter((x) => x.items.length);
      if (groups.length) {
        k.p(pers(`W ocenianym okresie prowadzone działania terapeutyczne przyniosły istotną poprawę funkcjonowania [uczestnika|uczestniczki]:`), { kind: 'body', align: k.just, spaceBefore: 12 });
        groups.forEach(({ g, items }, i) => { k.blocks.push({ kind: 'subheading', align: 'left', runs: [{ text: `${i + 1}. ${g.label}, gdzie:`, bold: true }] }); k.bullets(items.map((it) => X.personalize(it.progress, person).replace(/^./, (c) => c.toLowerCase()))); });
      }
      const next = W.PSYCH_BANK.flatMap((g) => g.items).filter((i) => sel.b.includes(i.id));
      if (next.length) {
        k.heading('Wnioski do dalszej pracy');
        k.p(pers('Biorąc pod uwagę aktualny poziom kompetencji społecznych i zawodowych, [uczestnik|uczestniczka] w dalszym ciągu wymaga pracy terapeutycznej ukierunkowanej na:'), { kind: 'body', align: k.just });
        k.bullets(next.map((it) => it.next));
      }
      if (D.uwagi && String(D.uwagi.text || '').trim()) { k.heading('Uwagi'); k.body(D.uwagi.text); }
      k.sign([P.name, '(podpis psychologa)'].filter(Boolean).join(' '));
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'psych-ipr': {
      k.header(t.date);
      k.title('INDYWIDUALNY PROGRAM REHABILITACJI I TERAPII');
      k.sub('część dotycząca terapii psychologicznej');
      k.heading('I. Dane uczestnika');
      k.field('Imię i nazwisko', X.fullName(person));
      k.field('Data urodzenia', X.fmtDate(person.birthDate, false));
      k.field('Niepełnosprawność', disLine(person));
      k.field('Data rozpoczęcia', X.fmtDate(t.from, false));
      k.field('Data zakończenia', X.fmtDate(t.to, false));
      k.heading('II. Terapia psychologiczna (wypełnia psycholog)');
      k.blocks.push({ kind: 'note', align: 'left', runs: [{ text: 'Objaśnienie skrótów: N – nauka, P – podtrzymywanie, O – czynność opanowana.', italic: true }] });
      const v = D.npo || {};
      const rows = [];
      for (const g of W.PSYCH_IPR) { rows.push({ section: g.label }); for (const it of g.items) rows.push([it.text, ...['N', 'P', 'O'].map((x) => (v[it.id] === x ? 'X' : ''))]); }
      k.blocks.push({ kind: 'table', cols: [{ text: 'Umiejętność', w: 76 }, { text: 'N', w: 8 }, { text: 'P', w: 8 }, { text: 'O', w: 8 }], rows });
      k.heading('III. Formy współpracy z rodziną lub opiekunami w realizacji programu rehabilitacji i terapii');
      k.bullets(k.lines((D.wspolpraca || {}).text));
      k.heading('IV. Osobami odpowiedzialnymi za realizację programu terapii są:');
      k.body((D.odpowiedzialni || {}).text);
      k.p(`Indywidualny Program Rehabilitacji i Terapii dla ${who(person)} na rok ${year}, dotyczący terapii psychologicznej, sporządził(a):`, { kind: 'body', spaceBefore: 16 });
      k.sign([P.name, 'psycholog'].filter(Boolean).join(', '));
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'diagnoza': {
      k.p([P.city, X.fmtDate(t.date)].filter(Boolean).join(', '), { align: 'right', kind: 'meta', spaceAfter: 8 });
      k.p(`${X.fullName(person)}${person.birthDate ? ', ur. ' + X.fmtDate(person.birthDate) : ''}`, { kind: 'meta', runs: [{ text: `${X.fullName(person)}${person.birthDate ? ', ur. ' + X.fmtDate(person.birthDate) : ''}`, bold: true }] });
      k.title('DIAGNOZA FUNKCJONALNA');
      W.DIAGNOSIS.forEach((d, i) => { k.heading(`${i + 1}. ${d.heading}`); const tx = (D[d.id] || {}).text; if (String(tx || '').trim()) k.body(tx); else k.p('……………………………………………………………………………………………………………………', { kind: 'body' }); });
      k.sign([P.name, P.title].filter(Boolean).join(', ') || '(podpis)');
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'kwestionariusz': {
      const DOC = require('./documents');
      k.p([P.city, `dn. ${X.fmtDate(t.date)}`].filter(Boolean).join(', '), { align: 'right', kind: 'meta', spaceAfter: 12 });
      k.title('OCENA KOMPLEKSOWA');
      k.field(`Dotyczy ${who(person)}`, X.fullName(person));
      k.p(pers(`Zgodnie z art. 10a ust. 5 ustawy z dnia 27 sierpnia 1997 r. o rehabilitacji zawodowej i społecznej oraz zatrudnianiu osób niepełnosprawnych Rada Programowa ${(P.institution || 'Warsztatu Terapii Zajęciowej').split('\n')[0].replace(/^Warsztat Terapii Zajęciowej/i, 'Warsztatu Terapii Zajęciowej')} na podstawie dokonanej oceny kompleksowej decyduje o:`), { kind: 'body', align: k.just, spaceBefore: 10 });
      const dec = D.decyzja || {};
      for (const o of W.COMPLEX_DECISIONS) {
        k.blocks.push({ kind: 'body', align: k.just, runs: [{ text: `${dec.option === o.id ? '☒' : '☐'} ${o.id}. ${pers(o.text)}`, bold: dec.option === o.id }] });
        for (const s of o.subs || []) k.blocks.push({ kind: 'bullet', align: k.just, runs: [{ text: `${dec.option === o.id && dec.sub === s.id ? '☒' : '☐'} ${s.id}) ${s.text}` }] });
      }
      k.blocks.push({ kind: 'pagebreak' });
      k.title('KWESTIONARIUSZ OCENY KOMPLEKSOWEJ UCZESTNIKA WTZ');
      k.field(`Imię i nazwisko ${who(person)}`, X.fullName(person));
      k.field('Data urodzenia', X.fmtDate(person.birthDate, false));
      k.field('Data przyjęcia do WTZ', X.fmtDate(person.admission, false));
      k.field('Stopień i kod niepełnosprawności', DOC.describeDisability(person.disability));
      k.field('Terapeuta prowadzący', (D.terapeuta || {}).text);
      k.p('Oceny dokonano w następujących sferach:', { kind: 'body', spaceBefore: 10 });
      W.COMPLEX_FORM.forEach((g, i) => k.p(`${i + 1}. ${g.label.charAt(0).toLowerCase()}${g.label.slice(1)}`, { kind: 'body' }));
      const K = D.kryteria || { items: {}, summary: {}, score: {} };
      W.COMPLEX_FORM.forEach((g, gi) => {
        k.heading(`${gi + 1}. ${g.label}`);
        k.blocks.push({ kind: 'table', cols: [{ text: 'Lp.', w: 6 }, { text: 'Kryterium', w: 34 }, { text: 'Opis', w: 60 }], rows: g.items.map((it, i) => [`${i + 1}.`, it.text, (K.items[it.id] || {}).text || '']) });
        const sm = (K.summary[g.id] || {}).text;
        if (String(sm || '').trim()) { k.blocks.push({ kind: 'body', align: 'left', runs: [{ text: 'Podsumowanie:', bold: true }] }); k.body(sm); }
      });
      k.heading('Kompleksowa ocena postępów realizacji indywidualnego programu rehabilitacji');
      W.COMPLEX_FORM.forEach((g, i) => k.blocks.push({ kind: 'body', align: 'left', runs: [{ text: `${i + 1}. ${g.label} – ocena: ` }, { text: `${(K.score[g.id] || {}).value || '……'} / 10`, bold: true }] }));
      k.blocks.push({ kind: 'p', align: 'left', runs: [{ text: 'podpis osoby odpowiedzialnej za realizację IPRiT: …………………………………………' }], spaceBefore: 26 });
      k.blocks.push({ kind: 'p', align: 'left', runs: [{ text: `podpis ${who(person)} po zapoznaniu się z oceną: …………………………………………` }], spaceBefore: 18 });
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'psych-program': {
      k.header(null);
      k.title(`ROCZNY PROGRAM TERAPII PSYCHOLOGICZNEJ W ROKU ${year}`);
      const tbl = (rows) => k.blocks.push({ kind: 'table', small: true, cols: [{ text: 'Lp.', w: 6 }, { text: 'Cele do realizacji', w: 26 }, { text: 'Wykonywane czynności', w: 52 }, { text: 'Termin realizacji', w: 16 }], rows: rows.map((r, i) => [`${i + 1}.`, ...r]) });
      tbl((D.cele || {}).rows || []);
      k.heading('Pozostałe zadania psychologa');
      tbl((D.zadania || {}).rows || []);
      k.p('Realizując zamierzone zadania planujemy osiągnąć:', { kind: 'body', spaceBefore: 10 });
      k.bullets(k.lines((D.efekty || {}).text));
      k.p('Plan pracy może ulec modyfikacji w związku z pojawieniem się nieprzewidzianych okoliczności, takich jak:', { kind: 'body', spaceBefore: 8 });
      k.bullets(k.lines((D.zmiany || {}).text));
      k.p('Osobami odpowiedzialnymi za realizację IPR w gabinecie psychologa są:', { kind: 'body', spaceBefore: 8 });
      k.bullets(k.lines((D.odpowiedzialni || {}).text));
      const week = (D.tydzien || {}).rows || [];
      if (week.length) {
        k.heading('Zadania realizowane przez psychologa – podział czasu pracy w tygodniu');
        const sum = week.reduce((s, r) => s + (parseFloat(String(r[1] || '').replace(',', '.')) || 0), 0);
        k.blocks.push({ kind: 'table', small: true, cols: [{ text: 'Rodzaj prowadzonych działań', w: 78 }, { text: 'Godzin w tygodniu', w: 22 }], rows: [...week.map((r) => [r[0], r[1]]), [[{ text: 'Razem', bold: true }], [{ text: String(sum).replace('.', ','), bold: true }]]] });
      }
      k.p(`Roczny Program Terapii Psychologicznej dla uczestników Warsztatu Terapii Zajęciowej na rok ${year} sporządził(a):`, { kind: 'body', spaceBefore: 14 });
      k.sign([P.name, 'psycholog'].filter(Boolean).join(', '));
      k.p('Realizacja programu opiera się na dokumentacji psychologicznej: Indywidualny Program Rehabilitacji – część dotycząca terapii psychologicznej; diagnoza funkcjonowania uczestnika; ocena psychologiczna.', { kind: 'note', spaceBefore: 10 });
      k.p('Rada Programowa:', { kind: 'body', spaceBefore: 16 });
      k.lines(ctx.settings.template.council).forEach((m, i) => k.blocks.push({ kind: 'council', align: 'left', runs: [{ text: `${i + 1}. …………………………………………  ${m}` }] }));
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'sprawozdanie': {
      const w = ctx.workshops.find((x) => x.id === t.role);
      k.header(t.date);
      k.title(`SPRAWOZDANIE Z PRACY ${ROLE_OF[t.role] ? ROLE_OF[t.role].toUpperCase() + ' WTZ' : w ? 'W ' + String(w.name).replace(/^Pracownia /i, 'PRACOWNI ').toUpperCase() : 'WTZ'} W ROKU ${year}`);
      k.body((D.wstep || {}).text);
      for (const l of k.lines((D.obszary || {}).text)) k.blocks.push({ kind: 'body', align: k.just, runs: [{ text: l }] });
      const wn = k.lines((D.wnioski || {}).text);
      if (wn.length) {
        k.heading('Wnioski i rekomendacje do dalszej pracy');
        k.p('Mimo osiągniętych postępów analiza wyników wskazuje na potrzebę kontynuacji działań terapeutycznych. Główne kierunki pracy w kolejnym roku powinny obejmować:', { kind: 'body', align: k.just });
        k.bullets(wn);
      }
      k.sign([P.name, P.title].filter(Boolean).join(', ') || '(podpis)');
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'plan-pracowni': {
      const w = ctx.workshops.find((x) => x.id === t.role) || { name: 'Pracownia' };
      const mon = X.MONTHS[X.parseIso(t.from).getMonth()];
      k.title(`PLAN PRACY – ${String(w.name).toUpperCase()}`);
      k.field('Miesiąc', `${mon.charAt(0).toUpperCase()}${mon.slice(1)} ${X.parseIso(t.from).getFullYear()} r.`);
      k.field('Terapeuta zajęciowy', (D.terapeuta || {}).text);
      k.heading('CELE DZIAŁAŃ:');
      k.bullets(k.lines((D.cele || {}).text));
      k.heading('TEMATY PRZEWODNIE ZAJĘĆ');
      ((D.tematy || {}).rows || []).filter((r) => String(r[0] || '').trim()).forEach((r, i) => k.blocks.push({ kind: 'body', align: k.just, runs: [{ text: `${i + 1}. ` }, { text: String(r[0]).trim(), bold: true }, { text: String(r[1] || '').trim() ? ` – ${String(r[1]).trim().replace(/\.$/, '')}.` : '.' }] }));
      const pairs = (rows) => rows.filter((r) => String(r[0] || '').trim()).forEach((r) => k.blocks.push({ kind: 'bullet', align: k.just, runs: [{ text: String(r[0]).trim(), bold: true }, { text: String(r[1] || '').trim() ? ` – ${String(r[1]).trim().replace(/\.$/, '')}.` : '' }] }));
      k.heading('METODY PRACY'); pairs((D.metody || {}).rows || []);
      k.heading('FORMY PRACY'); pairs((D.formy || {}).rows || []);
      k.heading('MATERIAŁY I POMOCE DYDAKTYCZNE'); k.bullets(k.lines((D.materialy || {}).text));
      k.heading('PRZEWIDYWANE EFEKTY'); k.bullets(k.lines((D.efekty || {}).text));
      k.sign([(D.terapeuta || {}).text, '(terapeuta zajęciowy)'].filter(Boolean).join(' '));
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'plan-roczny-pracowni': {
      const w = ctx.workshops.find((x) => x.id === t.role) || { name: 'Pracownia' };
      annexBlocks(k, w, D, year);
      return { blocks: k.blocks, format: k.format(false) };
    }
    case 'plany-roczne': {
      const list = annexList(ctx.workshops);
      const saved = (ctx.saved || []).filter((x) => x.templateId === 'plan-roczny-pracowni' && X.parseIso(x.to).getFullYear() === year);
      k.blocks.push({ kind: 'p', align: 'left', runs: [{ text: '' }], spaceBefore: 120 });
      k.blocks.push({ kind: 'title', align: 'left', runs: [{ text: 'ROCZNE PLANY PRACOWNI', bold: true }] });
      k.blocks.push({ kind: 'heading', align: 'left', runs: [{ text: (D.tytul || {}).text || 'Warsztatu Terapii Zajęciowej', italic: true }] });
      k.blocks.push({ kind: 'heading', align: 'left', runs: [{ text: `na rok ${year}`, italic: true }], spaceAfter: 30 });
      list.forEach((w, i) => { k.blocks.push({ kind: 'body', align: 'left', runs: [{ text: `${i + 1}. ${w.name}` }] }); k.blocks.push({ kind: 'note', align: 'left', runs: [{ text: `(załącznik nr ${i + 1})` }] }); });
      list.forEach((w, i) => {
        k.blocks.push({ kind: 'pagebreak' });
        const doc = saved.filter((x) => x.role === w.id).sort((a, b) => String(b.updatedAt || b.date).localeCompare(String(a.updatedAt || a.date)))[0];
        let data = doc && doc.data;
        if (!data) {
          const tmp = { templateId: 'plan-roczny-pracowni', role: w.id, data: { instruktor: { text: w.instructor || '' } }, from: t.from, to: t.to };
          refreshTemplate(tmp, { ...ctx, group: [] }, true); data = tmp.data;
        }
        annexBlocks(k, w, data, year, i + 1);
      });
      return { blocks: k.blocks, format: k.format(false) };
    }
    default: return { blocks: [], format: k.format(false) };
  }
}

function templateTitle(t, person, workshops) {
  const d = def(t.templateId);
  const year = X.parseIso(t.to).getFullYear();
  if (t.participantId) return `${d ? d.title : 'Wzór'} – ${X.fullName(person)} – ${X.fmtDate(t.date, false)}`;
  const w = (workshops || []).find((x) => x.id === t.role);
  const who = d && d.scope === 'all' ? '' : w && (d.roles || []).length ? ` – ${w.short || w.name}` : ' – grupa';
  const when = d && d.period === 'month' ? X.monthLabel(t.from) : String(year);
  return `${d ? d.title : 'Wzór'}${who} – ${when}`;
}

module.exports = { TEMPLATES, WORKSHOP_ROLES, schema, def, newTemplateDoc, refreshTemplate, buildTemplateModel, templateTitle, periodFor, reportTexts, monthPlanTexts, yearPlanTexts, workshopGen };
