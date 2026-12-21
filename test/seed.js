// Dane pokazowe (zrzuty ekranu i test e2e): node test/seed.js <katalog> [rola] [nocover]
'use strict';
const path = require('path');
const { Store } = require(path.join(__dirname, '..', 'src', 'main', 'store'));
const PL = require(path.join(__dirname, '..', 'src', 'main', 'planner'));
function seed(dir, role = '', cover = false) {
const st = new Store(dir);
const people = [
  ['Anna', 'Nowak', 'k', 'gospodarstwo', '2023-09-04', ['psycholog', 'logopeda'], { degree: 'umiarkowany', codes: ['01-U'] }],
  ['Piotr', 'Zieliński', 'm', 'gospodarstwo', '2024-02-01', ['psycholog'], { degree: 'znaczny', codes: ['01-U', '06-E'] }],
  ['Marta', 'Wójcik', 'k', 'artystyczna', '2022-10-03', ['logopeda'], { degree: 'umiarkowany', codes: ['02-P'] }],
  ['Tomasz', 'Lewandowski', 'm', 'multimedialna', '2021-03-01', [], { degree: 'umiarkowany', codes: ['01-U'] }],
  ['Ewa', 'Kamińska', 'k', 'ogrodnicza', '2026-08-03', ['psycholog'], { degree: 'znaczny', codes: ['10-N'] }],
  ['Jakub', 'Mazur', 'm', 'ogrodnicza', '2023-12-01', ['logopeda'], { degree: 'umiarkowany', codes: ['03-L'] }],
  ['Kasia', 'Krawczyk', 'k', 'multimedialna', '2024-06-03', [], { degree: 'umiarkowany', codes: ['12-C'] }],
  ['Michał', 'Dąbrowski', 'm', 'artystyczna', '2025-01-07', ['psycholog', 'logopeda'], { degree: 'znaczny', codes: ['01-U', '05-R'] }]
];
let n = 0; const id = () => 'x' + (n++);
const r = PL.rng(42);
const marks = [];
for (const [fn, ln, g, wid, adm, support, dis] of people) {
  const p = { id: id(), firstName: fn, lastName: ln, gender: g, birthDate: '199' + Math.floor(r() * 9) + '-0' + (1 + Math.floor(r() * 8)) + '-1' + Math.floor(r() * 9), refStyle: 'imie', workshopId: wid, admission: adm, support, disability: { degree: dis.degree, codes: dis.codes, number: '', issued: '', validUntil: '', therapy: true }, iprGoals: [], notes: '', active: true };
  const w = st.workshop(wid);
  p.iprGoals = w.areas.slice(0, 2).map((ar, i) => ({ id: 'g' + id(), text: `Rozwijanie umiejętności: ${ar.skills[0].name.toLowerCase()}`, areaId: ar.id, part: ar.ipr, profileId: wid, skillIds: [ar.skills[0].id] }));
  st.put('participants', p);
  const profiles = [wid, 'ogolne', ...support];
  for (const pid of profiles) for (const ar of st.workshop(pid).areas) for (const s of ar.skills) {
    let lv = Math.floor(r() * 3);
    for (const d of ['2025-03-12', '2025-09-15', '2026-02-10', '2026-05-20', '2026-10-14', '2026-12-08']) {
      if (d < adm) continue;
      if (r() < 0.55) lv = Math.min(4, lv + 1);
      marks.push({ participantId: p.id, workshopId: pid, skillId: s.id, date: d, level: lv });
    }
  }
}
st.setMarks(marks, id);
st.updateSettings({ profile: { name: 'Joanna Malinowska', city: 'Kraków', institution: 'Warsztat Terapii Zajęciowej „Promyk”\nul. Słoneczna 12\n30-001 Kraków' }, role, shell: { cover } });
return st;
}

module.exports = { seed };
if (require.main === module) {
  const st = seed(process.argv[2], process.argv[3] || '', process.argv[4] !== 'nocover');
  console.log('uczestnicy', st.list('participants').length, 'oceny', st.data.marks.length);
}
