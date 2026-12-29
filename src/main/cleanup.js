'use strict';
// Usuwanie danych (cleanup:*): pojedynczo, grupowo (zaznaczone pozycje) i wszystko naraz.
// Rola widzi i usuwa tylko swoje plany, oceny i dziennik; uczestnicy są wspólni – z osobą znikają jej dokumenty, skany,
// oceny cząstkowe i oceny okresowe (także innych ról – okno potwierdzenia podaje ich liczbę).
const fs = require('fs');
const path = require('path');

// kopie danych, które aplikacja sama zostawia w folderze danych (jawny tekst) – też muszą dać się usunąć
const BACKUP = /^(sheherezada-dane\.przed-wczytaniem-.+\.json|sheherezada-dane\.json\.uszkodzony-\d+|wtzhelper-dane\.json(\.przeniesiono-do-sheherezady)?)$/;
const KINDS = ['participants', 'documents', 'plans', 'assessments', 'marks', 'templates', 'files'];

module.exports = function registerCleanup({ handle, store, visibleTo, dataDir, scansDir, planItem, assessItem, nameOf }) {
  const docId = (p, d) => `${p.id}/${d.id}`;
  const general = () => (store.general() || {}).id;
  const markKey = (m) => `${String(m.date).slice(0, 7)}|${m.workshopId || ''}`;
  const markVisible = (m) => visibleTo(m.workshopId) || m.workshopId === general();
  const ids = (sel, kind) => new Set((sel && Array.isArray(sel[kind]) ? sel[kind] : []).map(String));
  const plans = () => store.list('plans').filter((p) => p.shared || visibleTo(p.workshopId));
  const assessments = () => store.list('assessments').filter((a) => a.shared || visibleTo(a.role));
  const templates = () => store.list('templates').filter((t) => !t.archived && visibleTo(t.role));
  // skany i pliki wzorów, do których nic już nie prowadzi (np. po odtworzeniu danych z innego pliku); dopóki leżą kopie danych, mogą być im potrzebne
  const ORPHANS = '#osierocone';
  const ls = (d) => { try { return fs.readdirSync(d); } catch (_) { return []; } };
  function orphans() {
    const out = []; const people = new Map(store.list('participants').map((p) => [path.basename(p.id), new Set((p.documents || []).flatMap((d) => d.scans || []))]));
    for (const id of ls(scansDir())) { const have = people.get(id); if (!have) out.push(path.join(scansDir(), id)); else for (const f of ls(path.join(scansDir(), id))) if (!have.has(f)) out.push(path.join(scansDir(), id, f)); }
    const used = new Set(store.list('templates').map((t) => t.file)); for (const f of ls(path.join(dataDir, 'szablony'))) if (!used.has(f)) out.push(path.join(dataDir, 'szablony', f));
    return out;
  }
  const files = () => [...backups(), ...(orphans().length ? [{ id: ORPHANS, count: orphans().length, size: 0, date: '' }] : [])];
  const backups = () => { try { return fs.readdirSync(dataDir).filter((f) => BACKUP.test(f)).map((f) => { const s = fs.statSync(path.join(dataDir, f)); return { id: f, size: s.size, date: s.mtime.toISOString() }; }); } catch (_) { return []; } };

  handle('cleanup:list', () => {
    const marks = new Map();
    for (const m of store.data.marks) if (markVisible(m)) { const k = markKey(m); const w = store.workshop(m.workshopId); const x = marks.get(k) || { id: k, month: k.slice(0, 7), workshop: w ? w.short || w.name : '', count: 0 }; x.count++; marks.set(k, x); }
    return {
      participants: store.list('participants').map((p) => ({ id: p.id, name: `${p.lastName} ${p.firstName}`, active: p.active !== false, documents: (p.documents || []).length })),
      documents: store.list('participants').flatMap((p) => (p.documents || []).map((d) => ({ id: docId(p, d), who: `${p.lastName} ${p.firstName}`, type: d.type, name: d.name, date: d.date || String(d.addedAt || '').slice(0, 10), scans: (d.scans || []).length }))),
      plans: plans().map(planItem), assessments: assessments().map(assessItem),
      marks: [...marks.values()].sort((a, b) => b.id.localeCompare(a.id)),
      templates: templates().map((t) => ({ id: t.id, name: t.name, date: t.updatedAt })),
      files: files()
    };
  });

  // Co dokładnie zniknie. Zwraca zbiory do usunięcia i liczby do okna potwierdzenia.
  function plan(sel) {
    const S = Object.fromEntries(KINDS.map((k) => [k, ids(sel, k)]));
    const people = store.list('participants').filter((p) => S.participants.has(p.id)); const pid = new Set(people.map((p) => p.id));
    const docs = store.list('participants').flatMap((p) => (p.documents || []).filter((d) => pid.has(p.id) || S.documents.has(docId(p, d))).map((d) => ({ p, d })));
    const own = assessments().filter((a) => S.assessments.has(a.id)); const ownIds = new Set(own.map((a) => a.id));
    const cascade = store.list('assessments').filter((a) => a.participantId && pid.has(a.participantId) && !ownIds.has(a.id));
    const marks = store.data.marks.filter((m) => pid.has(m.participantId) || (markVisible(m) && S.marks.has(markKey(m))));
    const pl = plans().filter((p) => S.plans.has(p.id)); const tpl = templates().filter((t) => S.templates.has(t.id)); const fl = files().filter((f) => S.files.has(f.id));
    const counts = { participants: people.length, documents: docs.length, scans: docs.reduce((n, x) => n + (x.d.scans || []).length, 0), plans: pl.length, assessments: own.length + cascade.length, cascade: cascade.length, otherRoles: cascade.filter((a) => !a.shared && !visibleTo(a.role)).length, marks: marks.length, templates: tpl.length, files: fl.length };
    return { counts, names: people.map(nameOf), people, docs, assess: [...own, ...cascade], marks, plans: pl, templates: tpl, files: fl };
  }
  handle('cleanup:preview', (sel) => { const r = plan(sel); return { counts: r.counts, names: r.names }; });

  handle('cleanup:remove', (sel) => {
    const r = plan(sel); const failed = [];
    const drop = (file, opts) => { try { fs.rmSync(file, { force: true, ...opts }); } catch (e) { failed.push(path.basename(file)); } };
    // własny szablon: najpierw dokumenty z niego, potem sam szablon; gdy jakiś dokument zostaje, szablon tylko znika z listy
    const gone = new Set(r.assess.map((a) => a.id)); const used = new Set(store.list('assessments').filter((a) => a.type === 'own' && !gone.has(a.id)).map((a) => a.templateId));
    const wanted = new Set(r.templates.map((t) => t.id)); const purge = [];
    for (const t of store.list('templates')) if (wanted.has(t.id) || t.archived) { if (used.has(t.id)) t.archived = true; else purge.push(t); }
    const docIds = new Map(); for (const { p, d } of r.docs) docIds.set(p.id, (docIds.get(p.id) || new Set()).add(d.id));
    // najpierw zapis danych, potem pliki – przerwane usuwanie nie zostawia wpisów wskazujących na nieistniejące skany
    store.removeMany({ participants: r.people.map((p) => p.id), plans: r.plans.map((p) => p.id), assessments: [...gone], templates: purge.map((t) => t.id), marks: new Set(r.marks), documents: docIds });
    for (const p of r.people) drop(path.join(scansDir(), path.basename(p.id)), { recursive: true });
    for (const { p, d } of r.docs) for (const f of d.scans || []) drop(path.join(scansDir(), path.basename(p.id), path.basename(f)));
    for (const t of purge) if (t.file) drop(path.join(dataDir, 'szablony', path.basename(t.file)));
    for (const f of r.files) if (f.id !== ORPHANS) drop(path.join(dataDir, f.id));
    if (r.files.some((f) => f.id === ORPHANS)) for (const f of orphans()) drop(f, { recursive: true });
    return { ...r.counts, failed };
  });
};
module.exports.BACKUP = BACKUP;
