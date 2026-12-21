'use strict';
// Oceny okresowe i kompleksowe – na podstawie ocen cząstkowych terapeutów i specjalistów.
// Ocena cząstkowa = stopień opanowania umiejętności z profilu (pracowni, psychologa, logopedy) w skali 0–4 w danym dniu.
//  • półroczna – ocena indywidualnych efektów rehabilitacji przy udziale uczestnika (nie rzadziej niż raz na pół roku),
//  • roczna – okresowa ocena realizacji IPR (co najmniej raz w roku),
//  • kompleksowa – ocena realizacji IPR przez radę programową (nie rzadziej niż co 3 lata) ze stanowiskiem rady,
//  • miesięczna – dodatkowa, robocza.
// Układ dokumentów półrocznej, rocznej i kompleksowej: wzory ze Standardów funkcjonowania WTZ (PFRON 2024).

const X = require('./text');
const { allSkills } = require('./planner');

const TYPES = { month: 'miesięczna', half: 'półroczna', year: 'roczna', complex: 'kompleksowa' };

// Działy indywidualnego programu rehabilitacji i części oceny gotowości do zatrudnienia (Standardy WTZ).
const DZIALY = {
  I: 'Samodzielne wykonywanie czynności życia codziennego',
  II: 'Umiejętności interpersonalne, komunikowanie się, współpraca w grupie',
  III: 'Umiejętności potrzebne do podjęcia zatrudnienia'
};
const ZAT = { a: 'Sprawność psychofizyczna', b: 'Dojrzałość społeczna', c: 'Dojrzałość zawodowa', d: 'Sfera emocjonalno-motywacyjna' };
const areaPart = (w, ar) => ar.ipr || (w && w.general ? 'I' : 'III');
const areaZat = (w, ar) => ar.zat || (areaPart(w, ar) === 'III' ? 'c' : null);

// ───────────── okresy ─────────────

function periodFor(type, date) {
  const d = X.parseIso(date) || new Date();
  const y = d.getFullYear(), m = d.getMonth();
  if (type === 'month') return { from: X.iso(new Date(y, m, 1, 12)), to: X.iso(new Date(y, m + 1, 0, 12)) };
  if (type === 'half') return m < 6 ? { from: X.iso(new Date(y, 0, 1, 12)), to: X.iso(new Date(y, 5, 30, 12)) } : { from: X.iso(new Date(y, 6, 1, 12)), to: X.iso(new Date(y, 11, 31, 12)) };
  if (type === 'year' || type === 'iprmod') return { from: X.iso(new Date(y, 0, 1, 12)), to: X.iso(new Date(y, 11, 31, 12)) };
  if (type === 'complex') return { from: X.iso(new Date(y - 3, m + 1, 1, 12)), to: X.iso(new Date(y, m + 1, 0, 12)) };
  throw new Error('Nieznany rodzaj oceny.');
}

// Poprzedni okres tej samej długości (do porównań w ocenie miesięcznej).
function previousPeriod(from, to) {
  const a = X.parseIso(from), b = X.parseIso(to);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
  return { from: X.iso(new Date(a.getFullYear(), a.getMonth() - months, 1, 12)), to: X.iso(new Date(a.getFullYear(), a.getMonth(), 0, 12)) };
}

// Kolejne lata oceny kompleksowej (np. 3 okresy roczne).
function yearSlices(from, to) {
  const out = [];
  let a = X.parseIso(from);
  const end = X.parseIso(to);
  while (a <= end) {
    const b = new Date(a.getFullYear() + 1, a.getMonth(), 0, 12);
    out.push({ from: X.iso(a), to: X.iso(b > end ? end : b) });
    a = new Date(a.getFullYear() + 1, a.getMonth(), 1, 12);
  }
  return out;
}

// ───────────── statystyki ─────────────

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const monthKey = (d) => d.slice(0, 7);

function skillStats(marks, skillId, from, to) {
  const list = marks.filter((m) => m.skillId === skillId && m.date >= from && m.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return { n: 0 };
  const months = [...new Set(list.map((m) => monthKey(m.date)))];
  const inMonth = (k) => avg(list.filter((m) => monthKey(m.date) === k).map((m) => m.level));
  const a = avg(list.map((m) => m.level));
  return { n: list.length, avg: a, level: Math.round(a), start: inMonth(months[0]), end: inMonth(months[months.length - 1]), last: list[list.length - 1].level, months: months.length };
}

// Wszystkie statystyki potrzebne do oceny jednego uczestnika.
function computeStats(a, { workshops, marks }) {
  const ws = a.workshopIds.map((id) => workshops.find((w) => w.id === id)).filter(Boolean);
  const prev = previousPeriod(a.from, a.to);
  const years = a.type === 'complex' ? yearSlices(a.from, a.to) : [];
  const mine = marks.filter((m) => m.participantId === a.participantId);
  const skills = {};
  for (const w of ws) for (const s of allSkills(w)) {
    const st = skillStats(mine, s.id, a.from, a.to);
    st.prev = skillStats(mine, s.id, prev.from, prev.to);
    st.years = years.map((y) => skillStats(mine, s.id, y.from, y.to));
    skills[s.id] = st;
  }
  const areaAvg = (area) => avg(area.skills.map((s) => skills[s.id]).filter((x) => x && x.n).map((x) => x.avg));
  const areas = {};
  for (const w of ws) for (const ar of w.areas) areas[ar.id] = { avg: areaAvg(ar), rated: ar.skills.filter((s) => skills[s.id] && skills[s.id].n).length, total: ar.skills.length };
  const all = Object.values(skills).filter((x) => x.n);
  return { skills, areas, years, prev, overall: avg(all.map((x) => x.avg)), rated: all.length, marks: all.reduce((s, x) => s + x.n, 0) };
}

const pct = (v) => (v == null ? '' : Math.round((v / 4) * 100) + '%');
const num = (v) => (v == null ? '–' : (Math.round(v * 10) / 10).toString().replace('.', ','));
const signed = (v) => (v == null ? '–' : v > 0.04 ? '+' + num(v) : v < -0.04 ? '−' + num(-v) : '0');

// Zmiana poziomu umiejętności: w ocenie miesięcznej względem poprzedniego miesiąca,
// w rocznej i kompleksowej – między początkiem a końcem okresu.
function change(type, st) {
  if (!st || !st.n) return null;
  if (type === 'month' || type === 'half') return st.prev && st.prev.n ? st.avg - st.prev.avg : (type === 'half' && st.months >= 2 ? st.end - st.start : null);
  if (type === 'complex') { const ys = st.years.filter((y) => y.n); return ys.length >= 2 ? ys[ys.length - 1].avg - ys[0].avg : (st.months >= 2 ? st.end - st.start : null); }
  return st.months >= 2 ? st.end - st.start : null;
}

// ───────────── teksty ─────────────

// {lista} = nazwy umiejętności; przy jednej umiejętności „takich umiejętności, jak:” → „umiejętności:”
const fill = (tpl, person, list, extra = {}) => {
  let t = String(tpl || '');
  if (list.length === 1) t = t.replace(/takich umiejętności, jak:/g, 'umiejętności:').replace(/takich umiejętnościach, jak:/g, 'umiejętnościach:');
  t = t.replace(/\{lista\}/g, X.joinList(list.map(X.lower)));
  for (const [k, v] of Object.entries(extra)) t = t.split(`{${k}}`).join(v);
  return X.personalize(t, person);
};
const COMPARE = { month: 'poprzednim miesiącem', half: 'poprzednim półroczem', year: 'początkiem okresu oceny', complex: 'początkiem okresu oceny' };

function areaText(area, stats, type, settings, person) {
  const S = settings.scale, PH = settings.phrases;
  const rated = area.skills.filter((s) => stats.skills[s.id] && stats.skills[s.id].n);
  if (!rated.length) return X.personalize(PH.none, person);
  const out = [];
  for (let lv = 4; lv >= 0; lv--) {
    const at = rated.filter((s) => stats.skills[s.id].level === lv).map((s) => s.name);
    if (at.length && S[lv]) out.push(fill(S[lv].text, person, at));
  }
  const up = [], down = [];
  let compared = 0;
  for (const s of rated) {
    const c = change(type, stats.skills[s.id]);
    if (c == null) continue;
    compared++;
    if (c >= 0.5) up.push(s.name); else if (c <= -0.5) down.push(s.name);
  }
  if (up.length) out.push(fill(PH.progress, person, up, { 'porównanie': COMPARE[type] }));
  if (down.length) out.push(fill(PH.regress, person, down));
  if (compared && (up.length || down.length) && up.length + down.length < compared) out.push(X.personalize(PH.stable, person));
  else if (compared && !up.length && !down.length) out.push(X.personalize(PH.stable.replace(/pozostałych /, ''), person));
  return out.join(' ');
}

function levelName(settings, v) { const s = settings.scale[Math.round(v)]; return s ? s.label.toLowerCase() : ''; }

function workshopsOf(a, workshops) { return a.workshopIds.map((id) => workshops.find((w) => w.id === id)).filter(Boolean); }

function autoSummary(a, stats, ctx) {
  const { settings, person } = ctx;
  const ws = workshopsOf(a, ctx.workshops);
  if (!stats.rated) return '';
  const rated = ws.flatMap((w) => w.areas).filter((ar) => stats.areas[ar.id] && stats.areas[ar.id].avg != null);
  const best = [...rated].sort((x, y) => stats.areas[y.id].avg - stats.areas[x.id].avg);
  const per = { month: 'W ocenianym miesiącu', half: 'W ocenianym półroczu', year: 'W ocenianym roku', complex: 'W okresie objętym oceną kompleksową' }[a.type];
  const work = ws.filter((w) => !w.general && w.kind !== 'specialist').map((w) => w.name);
  const spec = ws.filter((w) => w.kind === 'specialist').map((w) => w.role || X.lower(w.short || w.name));
  const parts = [];
  const where = [work.length ? X.joinList(work.map((n) => n.replace(/^Pracownia /i, 'pracowni ')), ' i ') : '', spec.length ? 'z ' + X.joinList(spec.map((r) => ({ psycholog: 'psychologiem', logopeda: 'logopedą' }[r] || r)), ' i ') : ''].filter(Boolean);
  parts.push(`${per} {osoba} [uczestniczył|uczestniczyła] w zajęciach${where.length ? ' ' + where.join(' oraz w zajęciach ') : ''}.`);
  parts.push(`Łączny stopień opanowania ocenianych umiejętności wynosi ${pct(stats.overall)} (średnio: ${levelName(settings, stats.overall)}; ${stats.rated} ${X.plural(stats.rated, 'umiejętność', 'umiejętności', 'umiejętności')}, ${stats.marks} ${X.plural(stats.marks, 'ocena cząstkowa', 'oceny cząstkowe', 'ocen cząstkowych')}).`);
  if (best.length >= 2) parts.push(`Najwyższy poziom {osoba} [osiągnął|osiągnęła] w obszarze „${best[0].name}”, a najwięcej wsparcia wymaga w obszarze „${best[best.length - 1].name}”.`);
  const changes = Object.values(stats.skills).map((st) => change(a.type, st)).filter((c) => c != null);
  if (changes.length) {
    const up = changes.filter((c) => c >= 0.5).length, down = changes.filter((c) => c <= -0.5).length;
    if (up > down) parts.push(`W porównaniu z ${a.type === 'month' ? 'poprzednim miesiącem' : a.type === 'half' ? 'poprzednim półroczem' : 'początkiem okresu'} widoczny jest postęp w ${up} ${up === 1 ? 'umiejętności' : 'umiejętnościach'}.`);
    else if (down > up) parts.push('W części umiejętności widoczne jest obniżenie poziomu wykonania, które wymaga obserwacji i dostosowania form wsparcia.');
    else parts.push('Poziom funkcjonowania w ocenianych obszarach jest stabilny.');
  }
  return X.personalize(parts.join(' '), person);
}

function autoRecommendations(a, stats, ctx) {
  const ws = workshopsOf(a, ctx.workshops);
  const rated = ws.flatMap(allSkills).filter((s) => stats.skills[s.id] && stats.skills[s.id].n);
  if (!rated.length) return '';
  const weak = rated.filter((s) => stats.skills[s.id].level <= 2).sort((x, y) => stats.skills[x.id].avg - stats.skills[y.id].avg).slice(0, 5).map((s) => s.name);
  const mid = rated.filter((s) => stats.skills[s.id].level === 3).slice(0, 4).map((s) => s.name);
  const strong = rated.filter((s) => stats.skills[s.id].level === 4).slice(0, 4).map((s) => s.name);
  const out = [];
  if (weak.length) out.push(`Kontynuowanie ćwiczeń z pomocą terapeuty w zakresie takich umiejętności, jak: ${X.joinList(weak.map(X.lower))}.`);
  if (mid.length) out.push(`Stopniowe zmniejszanie pomocy i dążenie do samodzielności w zakresie takich umiejętności, jak: ${X.joinList(mid.map(X.lower))}.`);
  if (strong.length) out.push(`Utrwalanie opanowanych umiejętności (${X.joinList(strong.map(X.lower))}) i wykorzystywanie ich w nowych, bardziej złożonych zadaniach.`);
  if (a.type !== 'month') out.push('Aktualizacja celów indywidualnego programu rehabilitacji z uwzględnieniem wyników oceny.');
  return out.map((x) => '– ' + x).join('\n');
}


// ───────────── zaangażowanie, współpraca, czynniki (wzór oceny efektów IPR) ─────────────

const ENGAGEMENT = [
  { id: 'wysokie', label: 'wysokie', text: '{osoba} chętnie i aktywnie [uczestniczył|uczestniczyła] w zajęciach i realizacji swojego programu, z własnej inicjatywy [podejmował|podejmowała] zadania i [doprowadzał|doprowadzała] je do końca.' },
  { id: 'dobre', label: 'dobre', text: '{osoba} systematycznie [uczestniczył|uczestniczyła] w zajęciach i [podejmował|podejmowała] proponowane zadania; czasami [potrzebował|potrzebowała] zachęty do ich ukończenia.' },
  { id: 'zmienne', label: 'zmienne', text: 'Zaangażowanie w zajęcia było zmienne – zależało od samopoczucia i rodzaju zadania; {osoba} [wymagał|wymagała] częstej motywacji i wsparcia terapeuty.' },
  { id: 'niskie', label: 'niskie', text: '{osoba} [podejmował|podejmowała] zadania niechętnie i rzadko z własnej inicjatywy, [wymagał|wymagała] stałej motywacji, co utrudniało realizację programu.' }
];
const COOPERATION = [
  { id: 'dobra', label: 'dobra', text: 'Współpraca z rodziną (opiekunami) przebiegała dobrze – pozostawali w stałym kontakcie z warsztatem i wspierali realizację programu w domu.' },
  { id: 'okresowa', label: 'okresowa', text: 'Kontakt z rodziną (opiekunami) był okresowy i dotyczył głównie bieżących spraw organizacyjnych.' },
  { id: 'utrudniona', label: 'utrudniona', text: 'Współpraca z rodziną (opiekunami) była utrudniona; wskazane jest spotkanie i wspólne ustalenie sposobów wspierania [uczestnika|uczestniczki].' },
  { id: 'samodzielny', label: 'uczestnik samodzielny', text: '{osoba} samodzielnie decyduje o swoich sprawach; w razie potrzeby korzysta ze wsparcia wskazanej przez siebie osoby.' }
];

function ratedAreas(a, stats, workshops) {
  return workshopsOf(a, workshops).flatMap((w) => w.areas.map((ar) => ({ w, ar, st: stats.areas[ar.id] }))).filter((x) => x.st && x.st.avg != null);
}

function autoFactors(a, stats, ctx) {
  const rated = ratedAreas(a, stats, ctx.workshops).sort((x, y) => y.st.avg - x.st.avg);
  const good = rated.filter((x) => x.st.avg >= 3).slice(0, 3).map((x) => `„${x.ar.name}” (${pct(x.st.avg)})`);
  const weak = rated.filter((x) => x.st.avg < 2.5).slice(-3).reverse().map((x) => `„${x.ar.name}” (${pct(x.st.avg)})`);
  const supporting = [];
  if (good.length) supporting.push(`Dobrze opanowane umiejętności w obszarach: ${X.joinList(good)}.`);
  if (a.engagement && ['wysokie', 'dobre'].includes(a.engagement.level)) supporting.push('Motywacja i systematyczny udział w zajęciach.');
  if (a.cooperation && a.cooperation.level === 'dobra') supporting.push('Wsparcie rodziny (opiekunów).');
  const hindering = [];
  if (weak.length) hindering.push(`Trudności w obszarach: ${X.joinList(weak)}.`);
  if (a.engagement && ['zmienne', 'niskie'].includes(a.engagement.level)) hindering.push('Zmienna motywacja do podejmowania zadań.');
  if (a.cooperation && a.cooperation.level === 'utrudniona') hindering.push('Ograniczona współpraca z rodziną (opiekunami).');
  return { supporting: X.personalize(supporting.join(' '), ctx.person), hindering: X.personalize(hindering.join(' '), ctx.person) };
}

// Gotowość do zatrudnienia (ocena kompleksowa, pkt 3 a–d): obszary oznaczone literą części, z poziomem opanowania.
function autoReadiness(a, stats, ctx, key) {
  const rated = ratedAreas(a, stats, ctx.workshops).filter((x) => areaZat(x.w, x.ar) === key);
  if (!rated.length) return '';
  const parts = rated.map((x) => `„${x.ar.name}”${x.w.kind === 'specialist' ? ` (${x.w.short || x.w.name})` : ''} – ${levelName(ctx.settings, x.st.avg)}, ${pct(x.st.avg)}`);
  const avgAll = avg(rated.map((x) => x.st.avg));
  const verdict = avgAll >= 3.3 ? 'Poziom w tej sferze sprzyja podjęciu zatrudnienia.' : avgAll >= 2.3 ? 'Poziom w tej sferze pozwala na zatrudnienie w warunkach wspomaganych, po dalszym treningu.' : 'Ta sfera wymaga dalszej rehabilitacji przed podjęciem zatrudnienia.';
  return `${X.joinList(parts)}. ${verdict}`;
}

function autoEmployment(a, stats, ctx) {
  const rated = ratedAreas(a, stats, ctx.workshops).filter((x) => areaZat(x.w, x.ar));
  if (!rated.length) return '';
  const v = avg(rated.map((x) => x.st.avg));
  const t = v >= 3.3
    ? '{osoba} [osiągnął|osiągnęła] poziom umiejętności i dojrzałości, który rokuje pozytywnie co do podjęcia zatrudnienia – w pierwszej kolejności w warunkach pracy chronionej lub w modelu zatrudnienia wspomaganego, z udziałem trenera pracy.'
    : v >= 2.3
      ? '{osoba} czyni postępy w zakresie umiejętności potrzebnych do podjęcia pracy, jednak na obecnym etapie potrzebuje dalszego treningu w warsztacie; zatrudnienie wspomagane jest celem do rozważenia w kolejnym okresie.'
      : 'Na obecnym etapie {osoba} nie jest [gotowy|gotowa] do podjęcia zatrudnienia; konieczne jest dalsze rozwijanie umiejętności społecznych i zawodowych w warsztacie.';
  return X.personalize(`${t} Łączny poziom umiejętności istotnych dla zatrudnienia: ${pct(v)}.`, ctx.person);
}

// Odświeża teksty oznaczone jako automatyczne (nieedytowane ręcznie).
function refreshAuto(a, ctx) {
  const stats = computeStats(a, ctx);
  a.sections = a.sections || {};
  for (const w of workshopsOf(a, ctx.workshops)) {
    // profil bez żadnej oceny w okresie (np. inna pracownia) nie trafia do dokumentu
    const any = w.areas.some((ar) => ar.skills.some((s) => stats.skills[s.id] && stats.skills[s.id].n));
    for (const ar of w.areas) {
      const cur = a.sections[ar.id];
      if (!cur || cur.auto) a.sections[ar.id] = { text: any ? areaText(ar, stats, a.type, ctx.settings, ctx.person) : '', auto: true };
    }
  }
  if (a.summaryAuto !== false) a.summary = autoSummary(a, stats, ctx);
  if (a.recommendationsAuto !== false) a.recommendations = autoRecommendations(a, stats, ctx);
  if (a.type === 'half' || a.type === 'year') {
    for (const [key, list] of [['engagement', ENGAGEMENT], ['cooperation', COOPERATION]]) {
      const cur = a[key] || (a[key] = { level: '', text: '', auto: true });
      if (cur.auto !== false) { const o = list.find((x) => x.id === cur.level); cur.text = o ? X.personalize(o.text, ctx.person) : ''; }
    }
    const f = autoFactors(a, stats, ctx);
    for (const key of ['supporting', 'hindering']) {
      const cur = a[key] || (a[key] = { text: '', auto: true });
      if (cur.auto !== false) cur.text = f[key];
    }
  }
  if (a.type === 'complex') {
    a.readiness = a.readiness || {};
    for (const k of Object.keys(ZAT)) {
      const cur = a.readiness[k] || (a.readiness[k] = { text: '', auto: true });
      if (cur.auto !== false) cur.text = autoReadiness(a, stats, ctx, k);
    }
    if (!a.employment || a.employment.auto !== false) a.employment = { text: autoEmployment(a, stats, ctx), auto: true };
    if (!a.stance || a.stance.auto !== false) {
      const opt = ctx.settings.stances.find((s) => s.id === ((a.stance && a.stance.option) || 'kontynuacja')) || ctx.settings.stances[0];
      const subId = a.stance && a.stance.sub;
      const sub = opt && (opt.subs || []).find((x) => x.id === subId);
      if (opt) a.stance = { option: opt.id, sub: sub ? sub.id : (opt.subs && opt.subs.length ? (subId || '') : ''), text: X.personalize([opt.text, sub ? sub.text : ''].filter(Boolean).join(' '), ctx.person), auto: true };
    }
  }
  return { assessment: a, stats };
}

// role = profil autora (pracownia, psycholog, logopeda); scope 'role' = część oceny tej roli, 'all' = ocena całościowa rady.
function newAssessment(id, { type, participant, date, workshops, role, scope }) {
  const per = periodFor(type, date);
  const to = per.to;
  // okres nie zaczyna się przed przyjęciem do warsztatu
  const from = participant.admission && participant.admission > per.from && participant.admission < to ? participant.admission : per.from;
  const has = (x) => x && workshops.some((w) => w.id === x);
  const general = workshops.find((w) => w.general);
  const roleW = workshops.find((w) => w.id === role) || null;
  const specialists = workshops.filter((w) => w.kind === 'specialist').map((w) => w.id);
  const own = [participant.workshopId, ...(participant.workshopsHistory || [])].filter(has);
  const sc = type === 'complex' ? 'all' : (scope || (roleW ? 'role' : 'all'));
  let wids;
  if (sc === 'all') wids = [...own, general && general.id, ...specialists];
  else if (roleW && roleW.kind === 'specialist') wids = [roleW.id];
  else wids = [...(own.length ? own : [roleW && roleW.id]), general && general.id];
  wids = wids.filter((x, i, arr) => has(x) && arr.indexOf(x) === i);
  return {
    id, type, participantId: participant.id, from, to, date: X.today(), workshopIds: wids, role: role || '', scope: sc,
    sections: {}, ipr: {}, summary: '', recommendations: '', summaryAuto: true, recommendationsAuto: true,
    withParticipant: type === 'half',
    stance: type === 'complex' ? { option: 'kontynuacja', sub: 'rokowania', text: '', auto: true } : null,
    councilDate: '', notes: ''
  };
}

const IPR_STATUS = [
  { value: 'zrealizowany', label: 'zrealizowany' },
  { value: 'czesciowo', label: 'zrealizowany częściowo' },
  { value: 'w-trakcie', label: 'w trakcie realizacji' },
  { value: 'niezrealizowany', label: 'niezrealizowany' }
];

// Cele IPR uczestnika objęte oceną: aktywne, z profilu oceny (albo bez wskazanego profilu).
function goalsFor(a, person) {
  return (person.iprGoals || []).filter((g) => String(g.text || '').trim() && g.status !== 'zakonczony' && (a.scope === 'all' || !g.profileId || a.workshopIds.includes(g.profileId)));
}

// Poziom celu na początku i na końcu okresu – z umiejętności celu albo z obszaru.
function goalLevels(g, stats, workshops) {
  let ids = (g.skillIds || []).filter((s) => stats.skills[s] && stats.skills[s].n);
  if (!ids.length && g.areaId) {
    const ar = workshops.flatMap((w) => w.areas).find((x) => x.id === g.areaId);
    ids = ar ? ar.skills.map((s) => s.id).filter((s) => stats.skills[s] && stats.skills[s].n) : [];
  }
  if (!ids.length) return { start: null, end: null };
  return { start: avg(ids.map((s) => stats.skills[s].start)), end: avg(ids.map((s) => stats.skills[s].end)) };
}

// ───────────── dokument ─────────────

function docKit(a, ctx) {
  const { settings, person } = ctx;
  const T = settings.template;
  const blocks = [];
  const just = T.justify ? 'both' : 'left';
  const kit = {
    blocks, just,
    p: (text, o = {}) => blocks.push({ kind: 'p', align: 'left', runs: [{ text }], ...o }),
    heading: (text) => blocks.push({ kind: 'heading', align: 'left', runs: [{ text, bold: true }] }),
    sub: (text) => blocks.push({ kind: 'subheading', align: 'left', runs: [{ text, bold: true, italic: true }] }),
    body: (text) => { for (const l of String(text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) blocks.push({ kind: 'body', align: just, runs: [{ text: l }] }); },
    list: (text) => { for (const l of String(text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) { const m = /^[-–•*]\s*(.*)$/.exec(l); blocks.push({ kind: m ? 'bullet' : 'body', align: just, runs: [{ text: m ? m[1] : l }] }); } },
    field: (label, value) => { if (value) blocks.push({ kind: 'field', align: 'left', runs: [{ text: label + ': ' }, { text: value, bold: true }] }); },
    lines: (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
    n: 0
  };
  kit.H = (t) => kit.heading(`${++kit.n}. ${t}`);
  kit.signature = (who) => {
    blocks.push({ kind: 'sign', align: 'center', runs: [{ text: '…………………………………………' }], first: true });
    blocks.push({ kind: 'sign', align: 'center', runs: [{ text: who }] });
  };
  kit.council = (label) => {
    blocks.push({ kind: 'p', align: 'left', runs: [{ text: label || 'Podpisy członków rady programowej:' }], spaceBefore: 24 });
    for (const m of kit.lines(T.council)) blocks.push({ kind: 'council', align: 'left', runs: [{ text: '…………………………………………  ' + m }] });
  };
  kit.format = { font: T.font, size: Number(T.fontSize) || 12, lineSpacing: Number(T.lineSpacing) || 1.15, marginCm: Number(T.marginCm) || 2, indent: !!T.firstLineIndent, landscape: false };
  void person;
  return kit;
}

function header(kit, a, ctx, title, extraFields) {
  const { settings, person } = ctx;
  const T = settings.template, P = settings.profile;
  const ws = workshopsOf(a, ctx.workshops);
  if (P.city || a.date) kit.p([P.city, a.date ? (P.city ? 'dnia ' : '') + X.fmtDate(a.date) : ''].filter(Boolean).join(', '), { align: 'right', kind: 'meta' });
  const head = kit.lines(T.header || P.institution);
  head.forEach((l, i) => kit.p(l, { kind: 'meta', spaceAfter: i === head.length - 1 ? 14 : 0 }));
  kit.p(title, { align: 'center', kind: 'title', runs: [{ text: title, bold: true }] });
  kit.field('Uczestni' + (person.gender === 'k' ? 'czka' : 'k'), X.fullName(person));
  kit.field('Data urodzenia', X.fmtDate(person.birthDate));
  if (a.type === 'complex' || a.type === 'year') kit.field('Data przyjęcia do warsztatu', X.fmtDate(person.admission));
  const work = ws.filter((w) => !w.general && w.kind !== 'specialist');
  kit.field(work.length > 1 ? 'Pracownie' : 'Pracownia', work.map((w) => w.name).join(', '));
  const spec = ws.filter((w) => w.kind === 'specialist');
  if (spec.length && a.scope !== 'all') kit.field('Ocena specjalisty', spec.map((w) => w.short || w.name).join(', '));
  if (!(extraFields || []).some(([l]) => /niepełnosprawności/.test(l))) kit.field('Orzeczenie o niepełnosprawności', require('./documents').describeDisability(person.disability));
  kit.field('Okres oceny', a.type === 'month' ? `${X.monthLabel(a.from)} (${X.fmtDate(a.from, false)} – ${X.fmtDate(a.to, false)})` : `${X.fmtDate(a.from, false)} – ${X.fmtDate(a.to, false)}`);
  for (const [l, v] of extraFields || []) kit.field(l, v);
  const sc = settings.scale.map((s) => `${s.value} – ${s.label.toLowerCase()}`).join(', ');
  kit.blocks.push({ kind: 'note', align: 'left', runs: [{ text: `Skala ocen (stopień opanowania umiejętności): ${sc}. Wynik procentowy = średnia ocen / 4.`, italic: true }] });
}

function skillTable(kit, a, w, stats, settings) {
  const yrs = stats.years;
  let cols, row;
  if (a.type === 'month' || a.type === 'half') {
    cols = [{ text: 'Umiejętność', w: 46 }, { text: 'Liczba ocen', w: 11 }, { text: 'Średnia', w: 11 }, { text: 'Poziom', w: 18 }, { text: 'Zmiana', w: 14 }];
    row = (s, st) => [s.name, String(st.n), num(st.avg), levelName(settings, st.avg), signed(change(a.type, st))];
  } else if (a.type === 'year') {
    cols = [{ text: 'Umiejętność', w: 37 }, { text: 'Początek okresu', w: 13 }, { text: 'Koniec okresu', w: 13 }, { text: 'Średnia', w: 10 }, { text: 'Opanowanie', w: 16 }, { text: 'Zmiana', w: 11 }];
    row = (s, st) => [s.name, num(st.start), num(st.end), num(st.avg), pct(st.avg), signed(change(a.type, st))];
  } else {
    const yw = Math.max(8, Math.floor(36 / Math.max(1, yrs.length)));
    cols = [{ text: 'Umiejętność', w: 100 - yw * yrs.length - 27 }, ...yrs.map((y, i) => ({ text: `Rok ${i + 1}\n${X.fmtDate(y.from, false).slice(3)}–${X.fmtDate(y.to, false).slice(3)}`, w: yw })), { text: 'Opanowanie', w: 14 }, { text: 'Zmiana', w: 13 }];
    row = (s, st) => [s.name, ...st.years.map((y) => num(y.n ? y.avg : null)), pct(st.avg), signed(change(a.type, st))];
  }
  const rows = [];
  for (const ar of w.areas) {
    const rr = ar.skills.filter((s) => stats.skills[s.id] && stats.skills[s.id].n);
    if (!rr.length) continue;
    rows.push({ section: `${ar.name} – ${pct(stats.areas[ar.id].avg)}` });
    for (const s of rr) rows.push(row(s, stats.skills[s.id]));
  }
  if (rows.length) kit.blocks.push({ kind: 'table', cols, rows, small: true });
}

// Opisy obszarów pogrupowane według profili (pracownia, obszary ogólne, psycholog, logopeda).
function areaSections(kit, a, ctx, stats, numbered) {
  const T = ctx.settings.template;
  for (const w of workshopsOf(a, ctx.workshops)) {
    const hasText = w.areas.some((ar) => a.sections[ar.id] && String(a.sections[ar.id].text || '').trim());
    if (!hasText) continue;
    const name = w.general ? 'Funkcjonowanie w obszarach ogólnych' : w.kind === 'specialist' ? `${w.short || w.name} – obserwacje i wyniki terapii` : w.name;
    if (numbered) kit.H(name); else kit.sub(name);
    for (const ar of w.areas) {
      const t = a.sections[ar.id] && String(a.sections[ar.id].text || '').trim();
      if (!t) continue;
      if (numbered) kit.sub(ar.name); else kit.blocks.push({ kind: 'body', align: 'left', runs: [{ text: ar.name, bold: true }] });
      kit.body(t);
    }
    if (T.skillTable !== false) skillTable(kit, a, w, stats, ctx.settings);
  }
}

function authorLine(a, ctx) {
  const P = ctx.settings.profile;
  const ws = workshopsOf(a, ctx.workshops);
  const roleW = ctx.workshops.find((w) => w.id === a.role);
  const title = roleW && roleW.kind === 'specialist' ? roleW.role : P.title;
  const ins = ws.filter((w) => !w.general).map((w) => w.instructor).filter(Boolean);
  return [ins[0] || P.name, title].filter(Boolean).join(', ') || '(podpis)';
}

// Ocena miesięczna (robocza) – opisy obszarów, podsumowanie i zalecenia.
function monthModel(a, ctx, stats) {
  const kit = docKit(a, ctx);
  header(kit, a, ctx, ctx.settings.template.titles.month_a);
  areaSections(kit, a, ctx, stats, true);
  if (String(a.summary || '').trim()) { kit.H('Podsumowanie'); kit.body(a.summary); }
  if (String(a.recommendations || '').trim()) { kit.H('Zalecenia do dalszej pracy'); kit.list(a.recommendations); }
  kit.signature(authorLine(a, ctx));
  return kit;
}

// Ocena półroczna (indywidualne efekty rehabilitacji) i roczna (okresowa ocena realizacji IPR) –
// układ według wzoru „Ocena indywidualnych efektów realizacji IPR / okresowa ocena realizacji IPR”.
function periodicModel(a, ctx, stats) {
  const { settings, person } = ctx;
  const kit = docKit(a, ctx);
  const T = settings.template;
  const scopeLabel = 'ocena całościowa – rada programowa';
  header(kit, a, ctx, T.titles[a.type + '_a'], a.scope === 'all' ? [['Zakres oceny', scopeLabel]] : []);
  if (a.withParticipant) kit.blocks.push({ kind: 'note', align: 'left', runs: [{ text: 'Ocena dokonana przy udziale uczestnika warsztatu.', italic: true }] });

  const goals = goalsFor(a, person);
  const lv = (v) => (v == null ? '–' : `${num(v)} – ${levelName(settings, v)}`);
  const stLabel = (v) => (IPR_STATUS.find((x) => x.value === v) || {}).label || '';
  const wsAll = ctx.workshops;
  const areaOf = (id) => { for (const w of wsAll) { const ar = w.areas.find((x) => x.id === id); if (ar) return { w, ar }; } return null; };
  let rows;
  if (goals.length) {
    rows = goals.map((g) => {
      const x = a.ipr[g.id] || {};
      const lev = goalLevels(g, stats, wsAll);
      const ar = g.areaId ? areaOf(g.areaId) : null;
      const part = g.part || (ar ? areaPart(ar.w, ar.ar) : '');
      return [part, ar ? ar.ar.name : '', g.text, lv(g.diag != null && g.diag !== '' ? Number(g.diag) : lev.start), lv(lev.end), [stLabel(x.status), x.comment].filter(Boolean).join(' – '), x.status === 'zrealizowany' ? 'NIE' : 'TAK'];
    });
  } else {
    rows = ratedAreas(a, stats, wsAll).map(({ w, ar }) => {
      const ids = ar.skills.map((s) => s.id).filter((s) => stats.skills[s] && stats.skills[s].n);
      const start = avg(ids.map((s) => stats.skills[s].start)), end = avg(ids.map((s) => stats.skills[s].end));
      return [areaPart(w, ar), ar.name, '(brak celu w IPR – ocena obszaru)', lv(start), lv(end), pct(stats.areas[ar.id].avg), end != null && end >= 3.5 ? 'NIE' : 'TAK'];
    });
  }
  if (rows.length) {
    kit.H('Ocena indywidualnych efektów realizacji programu');
    kit.blocks.push({ kind: 'table', small: true, cols: [{ text: 'Dział IPR', w: 7 }, { text: 'Obszar (zakres)', w: 15 }, { text: 'Cel indywidualny', w: 26 }, { text: 'Ocena z diagnozy (początek)', w: 13 }, { text: 'Ocena rezultatów', w: 13 }, { text: 'Stopień realizacji, uwagi', w: 16 }, { text: 'Kontynuacja', w: 10 }], rows });
    kit.blocks.push({ kind: 'note', align: 'left', runs: [{ text: `Działy IPR: I – ${DZIALY.I.toLowerCase()}; II – ${DZIALY.II.toLowerCase()}; III – ${DZIALY.III.toLowerCase()}.`, italic: true }] });
  }
  kit.H('Opis osiągniętych efektów');
  areaSections(kit, a, ctx, stats, false);
  if (String(a.summary || '').trim()) { kit.H('Ocena realizacji indywidualnego programu rehabilitacji'); kit.body(a.summary); }
  const t = (o) => (o && String(o.text || '').trim()) || '';
  if (t(a.engagement)) { kit.H('Ocena zaangażowania uczestnika w realizację programu'); kit.body(t(a.engagement)); }
  if (t(a.supporting) || t(a.hindering)) {
    kit.H('Czynniki wspierające i utrudniające rehabilitację');
    if (t(a.supporting)) { kit.sub('Czynniki wspierające'); kit.body(t(a.supporting)); }
    if (t(a.hindering)) { kit.sub('Czynniki utrudniające'); kit.body(t(a.hindering)); }
  }
  if (t(a.cooperation)) { kit.H('Współpraca z osobami wspierającymi uczestnika'); kit.body(t(a.cooperation)); }
  if (String(a.recommendations || '').trim()) { kit.H('Wnioski i zalecenia do dalszej rehabilitacji'); kit.list(a.recommendations); }
  if (a.withParticipant) {
    kit.blocks.push({ kind: 'p', align: 'left', runs: [{ text: 'Uwagi uczestnika: ……………………………………………………………………………………………' }], spaceBefore: 18 });
    kit.blocks.push({ kind: 'p', align: 'left', runs: [{ text: `Podpis uczestni${person.gender === 'k' ? 'czki' : 'ka'}: …………………………………………` }], spaceBefore: 12 });
  }
  if (a.scope === 'all') kit.council(); else kit.signature(authorLine(a, ctx));
  return kit;
}

// Ocena kompleksowa – układ według wzoru „Ocena kompleksowa” (Standardy WTZ): 1. samodzielność w czynnościach
// życia codziennego, 2. umiejętności interpersonalne, 3. gotowość do zatrudnienia (a–d), podsumowanie,
// wniosek, stanowisko rady programowej, załączniki, podpisy.
function complexModel(a, ctx, stats) {
  const { settings, person } = ctx;
  const kit = docKit(a, ctx);
  const T = settings.template;
  const DOC = require('./documents');
  const dis = person.disability || {};
  header(kit, a, ctx, T.titles.complex_a, [['Stopień i rodzaj niepełnosprawności, schorzenia sprzężone', DOC.describeDisability(dis)]]);
  kit.blocks.push({ kind: 'note', align: 'left', runs: [{ text: 'Opracowanie rady programowej na podstawie diagnozy funkcjonalnej, indywidualnego programu rehabilitacji, ocen okresowych i obserwacji.', italic: true }] });
  const ws = workshopsOf(a, ctx.workshops);
  const part = (key, title) => {
    const items = ws.flatMap((w) => w.areas.filter((ar) => areaPart(w, ar) === key).map((ar) => ({ w, ar }))).filter(({ ar }) => a.sections[ar.id] && String(a.sections[ar.id].text || '').trim());
    kit.H(title);
    if (!items.length) { kit.body('W ocenianym okresie brak ocen w tym zakresie.'); return; }
    for (const { w, ar } of items) {
      kit.sub(`${ar.name}${w.general ? '' : ` (${w.short || w.name})`}`);
      kit.body(a.sections[ar.id].text);
    }
  };
  part('I', 'Samodzielność w czynnościach życia codziennego');
  part('II', 'Umiejętności interpersonalne, komunikowanie się i współpraca w grupie');
  part('III', 'Gotowość do zatrudnienia');
  const rd = a.readiness || {};
  for (const [k, label] of Object.entries(ZAT)) {
    const t = rd[k] && String(rd[k].text || '').trim();
    if (t) { kit.sub(`${k}) ${label}`); kit.body(t); }
  }
  if (a.employment && String(a.employment.text || '').trim()) { kit.sub('Podsumowanie pod kątem zatrudnienia'); kit.body(a.employment.text); }

  const goals = goalsFor({ ...a, scope: 'all' }, person);
  if (goals.length) {
    kit.H('Realizacja indywidualnego programu rehabilitacji');
    const st = (v) => (IPR_STATUS.find((x) => x.value === v) || { label: '–' }).label;
    kit.blocks.push({ kind: 'table', cols: [{ text: 'Cel IPR', w: 48 }, { text: 'Stopień realizacji', w: 20 }, { text: 'Uwagi', w: 32 }], rows: goals.map((g) => [g.text, st((a.ipr[g.id] || {}).status), (a.ipr[g.id] || {}).comment || '']) });
  }
  if (String(a.summary || '').trim()) { kit.H('Podsumowanie'); kit.body(a.summary); }
  if (String(a.recommendations || '').trim()) { kit.H('Wniosek'); kit.list(a.recommendations); }
  if (a.stance && String(a.stance.text || '').trim()) {
    kit.H('Stanowisko rady programowej');
    kit.blocks.push({ kind: 'note', align: 'left', runs: [{ text: 'Na podstawie art. 10a ust. 5 ustawy o rehabilitacji zawodowej i społecznej oraz zatrudnianiu osób niepełnosprawnych rada programowa zajmuje stanowisko w kwestii osiągniętych postępów w rehabilitacji, uzasadniających:', italic: true }] });
    for (const o of settings.stances) {
      const on = a.stance.option === o.id;
      kit.blocks.push({ kind: 'body', align: 'left', runs: [{ text: `${on ? '☒' : '☐'} ${o.label}`, bold: on }] });
      if (on && (o.subs || []).length) for (const s of o.subs) kit.blocks.push({ kind: 'bullet', align: 'left', runs: [{ text: `${a.stance.sub === s.id ? '☒' : '☐'} ${s.label}` }] });
    }
    kit.body(a.stance.text);
  }
  if (T.skillTable !== false && stats.rated) {
    kit.H('Zestawienie ocen umiejętności w kolejnych latach');
    for (const w of ws) skillTable(kit, a, w, stats, settings);
  }
  const att = ['diagnoza funkcjonalna uczestnika'];
  if (a.stance && a.stance.option === 'inna') att.push('wyciąg z protokołu zebrania rady programowej');
  kit.blocks.push({ kind: 'p', align: 'left', runs: [{ text: 'Załączniki: ' + att.join('; ') + '.' }], spaceBefore: 14 });
  if (a.councilDate) kit.blocks.push({ kind: 'p', align: 'left', runs: [{ text: 'Data posiedzenia rady programowej: ' + X.fmtDate(a.councilDate) }], spaceBefore: 6 });
  kit.council();
  return kit;
}

function buildAssessmentModel(a, ctx) {
  const stats = computeStats(a, ctx);
  const kit = a.type === 'complex' ? complexModel(a, ctx, stats) : a.type === 'month' ? monthModel(a, ctx, stats) : periodicModel(a, ctx, stats);
  const T = ctx.settings.template;
  if (String(T.footnote || '').trim()) kit.lines(T.footnote).forEach((l, i) => kit.blocks.push({ kind: 'footnote', align: 'left', runs: [{ text: l, italic: true }], first: i === 0 }));
  return { blocks: kit.blocks, stats, format: kit.format };
}

function assessmentTitle(a, person) {
  const kind = { month: 'Ocena miesięczna', half: 'Ocena półroczna', year: 'Ocena roczna', complex: 'Ocena kompleksowa' }[a.type];
  return `${kind} – ${X.fullName(person)} – ${a.type === 'month' ? X.monthLabel(a.from) : `${X.fmtDate(a.from, false)}–${X.fmtDate(a.to, false)}`}`;
}

module.exports = { TYPES, DZIALY, ZAT, ENGAGEMENT, COOPERATION, IPR_STATUS, areaPart, areaZat, periodFor, previousPeriod, yearSlices, skillStats, computeStats, change, areaText, autoSummary, autoRecommendations, refreshAuto, newAssessment, goalsFor, goalLevels, buildAssessmentModel, assessmentTitle, pct, num, signed, avg, levelName, workshopsOf };
