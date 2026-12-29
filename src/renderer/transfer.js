'use strict';
/* global UI, api, state, field, errToast, fmtDate, plural, pwField, flushAll, loadSettings, applyTheme, reloadData, render, go, roleId, hasMonthGroups, allDocs */
// Odczytanie zaszyfrowanego pliku z danymi (.shz): hasło → wybór rodzajów danych i uczestników → wczytanie.
// Plik z innej pracowni nie wchodzi w całości: plany i wzory są odznaczone, a bank zajęć w ogóle nie jest proponowany.

const roleName = (id) => { const r = (state.info.roles || []).find((x) => x.id === id); return r ? window.Shell.roleLabel(r) : ''; };

async function vaultImportSheet() {
  let f;
  try { f = await api.vault.pick(); } catch (e) { return errToast(e); }
  if (!f) return;
  const { h, iconEl } = UI; let done = false, opened = false; let pw = '';
  const p = pwField('Hasło pliku', (e) => { pw = e.target.value; });
  const s = UI.sheet({ title: 'Odczytaj dane z pliku', subtitle: f.name, onClose: () => { if (!done && !opened) api.vault.cancel(f.token); },
    body: h('form', { onsubmit: (e) => { e.preventDefault(); s.panel.querySelector('.btn.primary').click(); } }, field('Hasło', p.el), h('p', { class: 'muted small' }, iconEl('info', 12), ' Nic się jeszcze nie wczyta. Najpierw wybierzesz, które dane i których uczestników przenieść.')),
    actions: [{ label: 'Anuluj' }, { label: 'Dalej', kind: 'primary', onClick: async () => { try { const c = await api.vault.open(f.token, pw); pw = ''; p.input.value = ''; opened = true; vaultPickSheet(f, c); } catch (e) { errToast(e); return false; } } }] });
  setTimeout(() => p.input.focus(), 50);
}

function vaultPickSheet(f, C) {
  const { h, iconEl, segmented, select } = UI; let done = false;
  const fresh = !state.participants.length && !state.assessments.length && !state.plans.length;
  const S = { mode: C.sameRole && fresh ? 'replace' : 'select', cats: new Set(C.cats.filter((c) => c.on).map((c) => c.id)), people: new Set(C.people.map((x) => x.id)), link: Object.fromEntries(C.people.filter((x) => x.match === 'maybe').map((x) => [x.id, x.localId])) };
  const box = h('div', { class: 'vault-pick' });
  const count = (c) => (c.person ? C.people.filter((x) => S.people.has(x.id)).reduce((n, x) => n + x.counts[c.id], 0) : c.count);
  const personal = C.cats.filter((c) => c.person);
  const draw = () => {
    const y = [...box.querySelectorAll('.pick-people')].map((x) => x.scrollTop)[0] || 0;
    const cat = (c) => h('label', { class: 'pick-cat' + (S.cats.has(c.id) ? ' on' : ''), 'data-cat': c.id }, h('input', { type: 'checkbox', checked: S.cats.has(c.id), onchange: (e) => { if (e.target.checked) S.cats.add(c.id); else S.cats.delete(c.id); draw(); } }), h('span', { class: 'kit-txt' }, h('b', null, c.label), c.sub ? h('small', null, c.sub) : null), h('span', { class: 'chip' }, String(count(c))));
    const all = S.people.size === C.people.length; const noPeople = !personal.some((c) => S.cats.has(c.id));
    box.replaceChildren(...[
      C.sameRole ? field('Jak wczytać?', segmented([{ value: 'select', label: 'Wybiorę, co wczytać' }, { value: 'replace', label: 'Odtwórz cały plik' }], S.mode, (v) => { S.mode = v; draw(); }))
        : h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, h('b', null, `To plik innej roli: ${roleName(C.fileRole)}. `), 'Zaznaczone są tylko dane uczestników. Plany pracy tej roli możesz dołączyć świadomie, a jej banku zajęć nie wczytujemy.')),
      S.mode === 'replace' ? h('div', { class: 'note-box' + (fresh ? '' : ' warn') }, iconEl(fresh ? 'info' : 'warn', 16), h('div', null, fresh ? 'Wczytają się wszystkie dane i ustawienia z pliku.' : 'Wszystkie dane na tym komputerze zostaną zastąpione danymi z pliku. Obecne trafią do kopii w folderze danych.'))
        : h('div', { class: 'pick-grid' },
          h('section', null, h('h3', null, 'Co wczytać?'), C.cats.map(cat)),
          h('section', { class: noPeople ? 'off' : '' }, h('div', { class: 'prep-head' }, h('h3', null, `Których uczestników? (${S.people.size} z ${C.people.length})`), h('div', { class: 'spacer' }), h('button', { class: 'btn plain sm', type: 'button', id: 'pick-all', onclick: () => { S.people = new Set(all ? [] : C.people.map((x) => x.id)); draw(); } }, all ? 'odznacz wszystkich' : 'zaznacz wszystkich')),
            h('div', { class: 'pick-people' }, C.people.map((x) => h('div', { class: 'pick-person' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', 'data-pick': x.id, disabled: noPeople, checked: S.people.has(x.id), onchange: (e) => { if (e.target.checked) S.people.add(x.id); else S.people.delete(x.id); draw(); } }), x.name),
              x.match === 'maybe' ? select([{ value: x.localId, label: 'połącz z kartą' }, { value: '', label: 'nowa osoba' }], S.link[x.id], (v) => { S.link[x.id] = v; }, { class: 'input sm', title: 'To samo imię i nazwisko, ale w jednej z kart brakuje daty urodzenia' })
                : h('span', { class: 'chip ' + (x.match === 'same' ? 'blue' : 'green') }, x.match === 'same' ? 'uzupełni kartę' : 'nowa osoba')))),
            h('p', { class: 'muted small' }, S.cats.has('participants') ? 'W istniejących kartach uzupełnią się tylko puste pola.' : 'Nowe osoby dostaną kartę z samym imieniem, nazwiskiem i datą urodzenia.')))
    ]);
    const pp = box.querySelector('.pick-people'); if (pp) pp.scrollTop = y;
  };
  draw();
  UI.sheet({ title: 'Wybierz dane z pliku', wide: true, subtitle: [f.name, C.created && `zapisany ${fmtDate(C.created.slice(0, 10))}`, C.fileRole && roleName(C.fileRole)].filter(Boolean).join(' · '), onClose: () => { if (!done) api.vault.cancel(f.token); }, body: box,
    actions: [{ label: 'Anuluj' }, { label: 'Wczytaj', kind: 'primary', onClick: async () => {
      if (S.mode === 'select' && (!S.cats.size || (![...S.cats].some((id) => !personal.some((c) => c.id === id)) && !S.people.size))) { UI.toast('Zaznacz dane i co najmniej jedną osobę.', 'error'); return false; }
      try {
        await flushAll(); const r = await api.vault.apply(f.token, S.mode, S.mode === 'select' ? { cats: [...S.cats], people: [...S.people], link: S.link } : null); done = true;
        Object.assign(state, { plan: null, assess: null, prep: null, doc: null, deadlines: null, cleanup: null });
        if (['plan', 'assess', 'iprmod', 'tpl', 'ownDoc', 'ownEdit'].includes(state.view)) state.view = 'participants';
        await loadSettings(); applyTheme(); await reloadData(); render();
        if (document.body.classList.contains('mode-home')) window.Shell.showHome(); else window.Shell.renderTopbar();
        if (S.mode === 'replace') UI.toast('Dane z pliku zostały odtworzone', 'success', 4000); else vaultDone(r);
      } catch (e) { errToast(e); return false; }
    } }] }).panel.classList.add('pick-sheet');
}
function vaultDone(r) {
  const { h } = UI; const rows = [[r.added, 'nowa osoba', 'nowe osoby', 'nowych osób'], [r.updated, 'uzupełniona karta', 'uzupełnione karty', 'uzupełnionych kart'], [r.documents, 'dokument w kartach', 'dokumenty w kartach', 'dokumentów w kartach'], [r.marks, 'ocena w dzienniku', 'oceny w dzienniku', 'ocen w dzienniku'], [r.assessments, 'ocena lub dokument', 'oceny i dokumenty', 'ocen i dokumentów'], [r.plans, 'plan pracy', 'plany pracy', 'planów pracy'], [r.templates, 'własny wzór', 'własne wzory', 'własnych wzorów'], [r.groups, 'grupa miesiąca', 'grupy miesiąca', 'grup miesiąca'], [r.workshops, 'profil', 'profile', 'profili']].filter((x) => x[0]);
  const pick = hasMonthGroups() && r.added;
  UI.sheet({ title: rows.length ? 'Wczytano dane' : 'Nie było nic nowego', body: h('div', null, rows.length ? h('ul', { class: 'del-list' }, rows.map(([n, ...w]) => h('li', null, h('b', null, String(n)), ' ', plural(n, ...w)))) : h('p', null, 'Wybrane dane są już na tym komputerze.'), pick ? h('p', { class: 'small' }, 'Zaznacz, które z nowych osób mają u Ciebie zajęcia w tym miesiącu.') : null),
    actions: pick ? [{ label: 'Później' }, { label: 'Wybierz grupę miesiąca', kind: 'primary', onClick: () => { window.Shell.openTask({ run: () => go('month') }); } }] : [{ label: 'Gotowe', kind: 'primary' }] });
}
