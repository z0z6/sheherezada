'use strict';
// IPC zestawu dokumentów (kit:*): wybór dokumentów terapeuty, zmiany szablonów i przygotowanie kompletu jednym kliknięciem.
const fs = require('fs');
const path = require('path');
const KIT = require('./kit');
const X = require('./text');

module.exports = function registerKit({ handle, store, groupOf, workMonth, createPlan, createAssessment, refreshDoc, modelOf, renderDoc, previewModel, pickFolder, emit }) {
  const dateOf = (item) => KIT.defaultDate(item, X.today(), workMonth());
  const role = () => store.settings.role || '';
  const catalog = () => KIT.catalog(role(), store.list('templates'));
  const itemOf = (id) => { const c = catalog().find((x) => x.id === id); if (!c) throw new Error('Tego dokumentu nie ma już w Twoim zestawie.'); return c; };
  const ctx = (doc) => ({ person: doc.participantId ? store.get('participants', doc.participantId) : null, template: doc.type === 'own' ? store.get('templates', doc.templateId) : null, settings: store.settings, workshops: store.workshops, marks: store.data.marks });

  function get() {
    const cat = catalog(); const k = KIT.kitOf(store.settings, role());
    const items = k.items.filter((id) => cat.some((c) => c.id === id));
    // świeżo dodane własne dokumenty od razu należą do zestawu
    return { chosen: k.chosen, items, custom: k.custom, catalog: cat.map((c) => ({ ...c, on: items.includes(c.id), changed: !c.own && !!k.custom[c.id], date: dateOf(c), period: KIT.periodOf(c, dateOf(c)) })) };
  }
  function write(patch) {
    const kits = store.data.settings.kits || (store.data.settings.kits = {}); const key = role() || 'all';
    const cur = KIT.kitOf(store.settings, role());
    kits[key] = { items: cur.items, custom: cur.custom, ...patch };
    store.save();
    return get();
  }
  handle('kit:get', get);
  handle('kit:save', (items) => write({ items: [...new Set((items || []).map(String))] }));
  handle('kit:period', (id, date) => KIT.periodOf(itemOf(id), date));

  // ── lekka zmiana gotowego szablonu ──
  // przykładowy dokument do pokazania rozdziałów: z danych pierwszej osoby z grupy; nic się nie zapisuje
  function sample(item) {
    const date = dateOf(item);
    if (item.type === 'plan') return createPlan({ type: item.plan, workshopId: role(), date }, false);
    const group = groupOf(role()); const p = group[0] || store.list('participants')[0] || { id: 'x', firstName: 'Jan', lastName: 'Przykładowy', gender: 'm', birthDate: '1990-01-01', workshopId: role(), iprGoals: [], active: true };
    return createAssessment({ type: item.type, templateId: item.templateId, participant: p, date, role: role() }, false);
  }
  handle('kit:sections', (id) => { const item = itemOf(id); if (!role()) throw new Error('Najpierw wybierz swoją rolę.'); return { item, custom: KIT.kitOf(store.settings, role()).custom[id] || null, ...KIT.sectionsOf(modelOf(sample(item), { custom: null }).model) }; });
  const clean = (c) => {
    if (!c) return null;
    const sections = Object.fromEntries(Object.entries(c.sections || {}).map(([k, s]) => [k, { ...(s.hide ? { hide: true } : {}), ...(String(s.label || '').trim() ? { label: String(s.label).trim().slice(0, 200) } : {}) }]).filter(([, s]) => Object.keys(s).length));
    const extra = (c.extra || []).map((e) => ({ heading: String(e.heading || '').trim().slice(0, 200), text: String(e.text || '').slice(0, 5000) })).filter((e) => e.heading || e.text.trim());
    const title = String(c.title || '').trim().slice(0, 200);
    return title || extra.length || Object.keys(sections).length ? { title, sections, extra } : null;
  };
  handle('kit:custom', (id, custom) => { itemOf(id); const all = { ...KIT.kitOf(store.settings, role()).custom }; const c = clean(custom); if (c) all[id] = c; else delete all[id]; return write({ custom: all }); });
  handle('kit:samplePreview', (id, custom) => previewModel(modelOf(sample(itemOf(id)), { custom: clean(custom) }).model));

  // ── przygotowanie kompletu ──
  const existing = (item, pid, per) => {
    const mine = (d) => d.to === per.to;
    if (!item.own && item.type === 'plan') return store.list('plans').find((p) => p.type === item.plan && p.workshopId === role() && p.from === per.from && mine(p));
    return store.list('assessments').find((a) => (a.participantId || null) === (pid || null) && (item.type === 'iprmod' && !item.own || (a.role || '') === role())
      && (item.own ? a.type === 'own' && a.templateId === item.own && mine(a) : a.type === item.type && (item.type !== 'tpl' || a.templateId === item.templateId) && (item.type === 'iprmod' ? String(a.date).slice(0, 4) === per.to.slice(0, 4) : mine(a))));
  };
  // jobs: [{ id, date }]; people: [id] – dla każdego dokumentu uczestnika powstaje osobny dokument.
  // Dokument z tego samego okresu nie powstaje drugi raz: odświeżają się tylko teksty automatyczne, poprawki zostają.
  handle('kit:run', async ({ jobs, people }) => {
    if (!role()) throw new Error('Najpierw wybierz swoją rolę.');
    const list = []; const errors = [];
    const persons = (people || []).map((id) => store.get('participants', id)).filter(Boolean);
    const todo = (jobs || []).flatMap((j) => { const item = itemOf(j.id); return (item.scope === 'group' ? [null] : persons).map((p) => ({ item, p, date: j.date || dateOf(item) })); });
    if (!todo.length) throw new Error('Zaznacz co najmniej jeden dokument i uczestnika.');
    let n = 0;
    for (const { item, p, date } of todo) {
      emit('kit:progress', { done: n++, total: todo.length, text: [item.title, p && X.fullName(p)].filter(Boolean).join(' – ') });
      try {
        const per = KIT.periodOf(item, date);
        let doc = existing(item, p && p.id, per); const isNew = !doc; const plan = !item.own && item.type === 'plan';
        if (!doc) doc = plan ? createPlan({ type: item.plan, workshopId: role(), date }) : createAssessment(item.own ? { type: 'own', templateId: item.own, participantId: p ? p.id : null, date: item.type === 'plan' ? per.from : date, from: per.from, to: per.to, role: role() } : { type: item.type, templateId: item.templateId, participantId: p ? p.id : null, date, role: role() });
        else if (!plan) doc = refreshDoc(doc);
        list.push({ kind: plan ? 'plan' : 'assess', id: doc.id, item: item.id, title: item.own ? item.ownName : item.title, own: !!item.own, name: p ? X.fullName(p) : 'grupa', isNew, period: per, missing: plan ? [] : KIT.missingFor(doc, ctx(doc)) });
      } catch (e) { errors.push(`${item.title}${p ? ' – ' + X.fullName(p) : ''}: ${e.message}`); }
      await new Promise((r) => setImmediate(r));
    }
    return { docs: list, errors };
  });
  // świeży stan listy po poprawkach
  handle('kit:recheck', (docs) => (docs || []).map((d) => { if (d.kind === 'plan') return store.get('plans', d.id) ? d : null; const a = store.get('assessments', d.id); return a ? { ...d, missing: KIT.missingFor(a, ctx(a)) } : null; }).filter(Boolean));
  // zapis do jednego folderu: podfolder dla każdej osoby
  handle('kit:export', async ({ docs, format }) => {
    const base = await pickFolder(); if (!base) return null;
    const dir = path.join(base, X.safeFile(`Dokumenty ${X.today()}`)); let n = 0; const errors = [];
    for (const d of docs || []) {
      emit('kit:progress', { done: n, total: docs.length, text: `${d.title} – ${d.name}` });
      try {
        const kind = d.kind === 'plan' ? 'plans' : 'assessments'; const doc = store.get(kind, d.id); if (!doc) continue;
        const { name, buffer } = await renderDoc(kind, doc, format === 'pdf' ? 'pdf' : 'docx');
        const sub = path.join(dir, d.name === 'grupa' ? 'Grupa' : X.safeFile(d.name)); fs.mkdirSync(sub, { recursive: true });
        fs.writeFileSync(path.join(sub, `${X.safeFile(name).slice(0, 140)}.${format === 'pdf' ? 'pdf' : 'docx'}`), buffer); n++;
      } catch (e) { errors.push(`${d.title} – ${d.name}: ${e.code === 'EBUSY' || e.code === 'EPERM' ? 'plik jest otwarty w innym programie' : e.message}`); }
    }
    return { path: dir, saved: n, errors };
  });
};
