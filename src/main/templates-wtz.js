'use strict';
// Treść wzorów dokumentów warsztatu (na podstawie dokumentacji psychologa WTZ przekazanej przez użytkownika;
// bez danych osobowych). Pola „skills” wskazują umiejętności z profili Sheherezady, z których ocen
// Sheherezada podpowiada zaznaczenia (ocena psychologiczna), oznaczenia N/P/O (IPR) i opisy kryteriów
// (kwestionariusz oceny kompleksowej). Wszystko można zmienić w dokumencie.

const S = (ids) => ids.split(' ').filter(Boolean);

// ─────────── Ocena psychologiczna – bank zdań: postęp ↔ wniosek do dalszej pracy ───────────
const PSYCH_BANK = [
  { id: 'emo', label: 'w sferze emocjonalnej', items: [
    ['e1', 'wzrosła [jego|jej] świadomość w zakresie posiadanych mocnych i słabych stron, a także posiadanych zasobów i predyspozycji', 'podnoszenie świadomości w zakresie posiadanych mocnych i słabych stron, a także posiadanych zasobów i predyspozycji', 'psycholog.samoocena'],
    ['e2', 'wzrosła [jego|jej] odporność emocjonalna w sytuacjach problemowych i w sytuacjach zadaniowych', 'podnoszenie odporności emocjonalnej w sytuacjach problemowych i w sytuacjach zadaniowych', 'psycholog.regulacja'],
    ['e3', 'wzrosła [jego|jej] gotowość do przyjmowania konstruktywnej krytyki', 'podnoszenie gotowości do przyjmowania konstruktywnej krytyki', 'psycholog.regulacja ogolne.emocje'],
    ['e4', 'wzrosło [jego|jej] zaufanie do własnych umiejętności', 'podnoszenie zaufania do własnych umiejętności', 'psycholog.samoocena'],
    ['e5', 'wzrosła [jego|jej] gotowość do rozwijania zainteresowań i indywidualnych predyspozycji', 'podnoszenie gotowości do rozwijania zainteresowań i indywidualnych predyspozycji', 'psycholog.zaangazowanie'],
    ['e6', 'poprawie uległa [jego|jej] syntonia z otoczeniem', 'rozwijanie syntonii z otoczeniem', 'psycholog.empatia'],
    ['e7', 'poprawie uległa [jego|jej] zdolność do różnicowania i nazywania własnych stanów emocjonalnych', 'rozwijanie zdolności do różnicowania i nazywania własnych stanów emocjonalnych', 'psycholog.rozpoznawanie'],
    ['e8', 'poprawie uległ [jego|jej] wgląd wewnętrzny', 'rozwijanie wglądu wewnętrznego', 'psycholog.rozpoznawanie psycholog.samoocena'],
    ['e9', 'wzrosły [jego|jej] możliwości w zakresie okazywania emocji w sposób akceptowalny społecznie', 'rozwijanie umiejętności okazywania emocji w sposób akceptowalny społecznie', 'psycholog.regulacja ogolne.emocje'],
    ['e10', 'wzrosła [jego|jej] gotowość do akceptowania własnych ograniczeń', 'rozwijanie akceptacji własnych ograniczeń', 'psycholog.samoocena'],
    ['e11', 'wzrosła [jego|jej] gotowość do stosowania technik relaksacyjnych w celu przywrócenia równowagi emocjonalnej', 'podnoszenie gotowości do stosowania technik relaksacyjnych w celu przywrócenia równowagi emocjonalnej', 'psycholog.regulacja'],
    ['e12', 'wzrosła [jego|jej] gotowość do zaspokajania własnych potrzeb emocjonalnych w sposób bardziej adekwatny do wieku', 'podnoszenie gotowości do zaspokajania własnych potrzeb emocjonalnych w sposób bardziej adekwatny do wieku', 'ogolne.potrzeby']
  ] },
  { id: 'mot', label: 'w sferze motywacyjnej', items: [
    ['m1', 'wzrosła [jego|jej] gotowość do podejmowania prac proponowanych przez instruktora oraz gotowość do podporządkowania się jego poleceniom', 'podnoszenie gotowości do podejmowania prac proponowanych przez instruktora oraz gotowości do podporządkowania się jego poleceniom', 'ogolne.polecenia psycholog.zaangazowanie'],
    ['m2', 'wzrosła [jego|jej] gotowość do podejmowania prac i obowiązków z własnej inicjatywy', 'podnoszenie gotowości do podejmowania prac i obowiązków z własnej inicjatywy', 'psycholog.zaangazowanie'],
    ['m3', 'wzrosła [jego|jej] gotowość do wykonywania prac i obowiązków od początku do końca', 'podnoszenie gotowości do wykonywania prac i obowiązków od początku do końca', 'ogolne.koncentracja'],
    ['m4', 'poprawie uległo tempo [jego|jej] pracy', 'poprawę tempa pracy', 'ogolne.samodzielnosc'],
    ['m5', 'wzrósł poziom estetyki i sumienności [jego|jej] pracy', 'podnoszenie poziomu estetyki i sumienności pracy', 'ogolne.jakosc'],
    ['m6', 'poprawie uległa umiejętność organizacji miejsca pracy', 'rozwijanie umiejętności organizacji miejsca pracy', 'ogolne.jakosc'],
    ['m7', 'wzrosła [jego|jej] gotowość do poszanowania surowców, narzędzi i urządzeń w miejscu pracy i wykorzystania ich w sposób oszczędny i zgodny z przeznaczeniem', 'podnoszenie gotowości do poszanowania surowców, narzędzi i urządzeń w miejscu pracy i wykorzystania ich w sposób oszczędny i zgodny z przeznaczeniem', 'ogolne.jakosc'],
    ['m8', 'wzrosła [jego|jej] gotowość do podejmowania współpracy z innymi uczestnikami', 'podnoszenie gotowości do podejmowania współpracy z innymi uczestnikami', 'ogolne.wspolpraca'],
    ['m9', 'wzrósł poziom [jego|jej] samodzielności przy wykonywaniu prac', 'rozwijanie samodzielności przy wykonywaniu prac', 'ogolne.samodzielnosc'],
    ['m10', 'wzrosła [jego|jej] potrzeba wykonywania prac i obowiązków w sposób systematyczny i odpowiedzialny', 'rozwijanie potrzeby wykonywania prac i obowiązków w sposób systematyczny i odpowiedzialny', 'ogolne.punktualnosc psycholog.odpowiedzialnosc'],
    ['m11', 'wzrosły [jego|jej] możliwości działania pod presją czasu oraz pod presją wyniku', 'rozwijanie umiejętności działania pod presją czasu oraz pod presją wyniku', 'psycholog.zmiana']
  ] },
  { id: 'pozn', label: 'w sferze poznawczej', items: [
    ['p1', 'wzrosły [jego|jej] możliwości w zakresie koncentrowania uwagi w sytuacjach zadaniowych', 'rozwijanie umiejętności koncentrowania uwagi w sytuacjach zadaniowych', 'psycholog.uwaga'],
    ['p2', 'wzrosły [jego|jej] możliwości w zakresie zapamiętywania i odtwarzania zdobytych informacji', 'rozwijanie umiejętności zapamiętywania i odtwarzania zdobytych informacji', 'psycholog.pamiec'],
    ['p3', 'wzrosły [jego|jej] możliwości w zakresie wnioskowania przyczynowo-skutkowego', 'rozwijanie wnioskowania przyczynowo-skutkowego', 'psycholog.myslenie'],
    ['p4', 'wzrosła [jego|jej] gotowość do poszukiwania potrzebnych informacji w sposób samodzielny, z własnej inicjatywy', 'rozwijanie umiejętności poszukiwania potrzebnych informacji w sposób samodzielny, z własnej inicjatywy', 'psycholog.myslenie']
  ] },
  { id: 'kom', label: 'w sferze komunikacyjnej', items: [
    ['k1', 'poszerzyły się [jego|jej] zasoby leksykalne', 'poszerzenie zasobów leksykalnych', 'logopeda.slownik'],
    ['k2', 'poprawie uległa zdolność formułowania wypowiedzi w sposób zwięzły i zrozumiały dla otoczenia', 'poprawę zdolności formułowania wypowiedzi w sposób zwięzły i zrozumiały dla otoczenia', 'logopeda.zdania ogolne.rozmowa'],
    ['k3', 'wzrosła [jego|jej] gotowość do używania zwrotów grzecznościowych adekwatnie do sytuacji', 'podnoszenie gotowości do używania zwrotów grzecznościowych adekwatnie do sytuacji', 'ogolne.zasady'],
    ['k4', 'wzrosła [jego|jej] gotowość do dzielenia się swoimi przemyśleniami, opiniami, odczuciami', 'podnoszenie gotowości do dzielenia się swoimi przemyśleniami, opiniami, odczuciami', 'ogolne.potrzeby'],
    ['k5', 'wzrosła [jego|jej] gotowość do sygnalizowania instruktorowi napotykanych trudności podczas wykonywania prac', 'podnoszenie gotowości do sygnalizowania instruktorowi napotykanych trudności podczas wykonywania prac', 'psycholog.asertywnosc'],
    ['k6', 'wzrosła [jego|jej] gotowość do sygnalizowania instruktorowi odczuwanych dolegliwości somatycznych', 'podnoszenie gotowości do sygnalizowania instruktorowi odczuwanych dolegliwości somatycznych', 'ogolne.potrzeby'],
    ['k7', 'wzrosła [jego|jej] gotowość do proszenia o pomoc w sytuacjach zadaniowych, gdy napotyka trudności podczas wykonywania prac', 'podnoszenie gotowości do proszenia o pomoc w sytuacjach zadaniowych, gdy napotyka trudności podczas wykonywania prac', 'psycholog.asertywnosc']
  ] },
  { id: 'spol', label: 'w sferze społecznej', items: [
    ['s1', 'poprawie uległa [jego|jej] percepcja podstawowych norm i standardów zachowania w typowych sytuacjach społecznych', 'rozwijanie percepcji podstawowych norm i standardów zachowania w typowych sytuacjach społecznych', 'ogolne.zasady'],
    ['s2', 'wzrosła [jego|jej] gotowość do przestrzegania norm i standardów zachowania w grupie według zasad zgodnego porozumienia, kompromisu i wspólnego planowania pracy', 'podnoszenie gotowości do przestrzegania norm i standardów zachowania w grupie według zasad zgodnego porozumienia, kompromisu i wspólnego planowania pracy', 'ogolne.wspolpraca psycholog.konflikty'],
    ['s3', 'wzrosła [jego|jej] gotowość do samodzielnego podejmowania ważnych decyzji i dokonywania istotnych wyborów w kontekście planowania własnego rozwoju osobistego', 'podnoszenie gotowości do samodzielnego podejmowania ważnych decyzji i dokonywania istotnych wyborów w kontekście planowania własnego rozwoju osobistego', 'psycholog.decyzje'],
    ['s4', 'wzrosła [jego|jej] gotowość do samodzielnego planowania wydatków i rozporządzania posiadanymi środkami i zasobami', 'podnoszenie gotowości do samodzielnego planowania wydatków i rozporządzania posiadanymi środkami i zasobami', 'ogolne.pieniadze'],
    ['s5', 'wzrosła [jego|jej] gotowość do rozwijania swoich zainteresowań i pasji', 'podnoszenie gotowości do rozwijania swoich zainteresowań i pasji', 'psycholog.zaangazowanie'],
    ['s6', 'poprawie uległy [jego|jej] zdolności w zakresie przewidywania konsekwencji własnych działań (zwłaszcza w kontekście stanu zdrowia i realizowanej farmakoterapii)', 'rozwijanie umiejętności przewidywania konsekwencji własnych działań (zwłaszcza w kontekście stanu zdrowia i realizowanej farmakoterapii)', 'psycholog.odpowiedzialnosc'],
    ['s7', 'poszerzono [jego|jej] zasób wiedzy na temat zawodów i ról społecznych', 'poszerzenie zasobu wiedzy na temat zawodów i ról społecznych', 'multimedialna.zawody'],
    ['s8', 'wzrosła [jego|jej] potrzeba wykorzystania czasu wolnego (odpoczynek, dobór form aktywności) w sposób efektywny i rozwijający', 'utrwalenie potrzeby wykorzystania czasu wolnego (odpoczynek, dobór form aktywności) w sposób efektywny i rozwijający', 'ogolne.czas psycholog.decyzje'],
    ['s9', 'wzrosła [jego|jej] potrzeba podejmowania działań prozdrowotnych (higiena psychiczna – rola snu, odpoczynku, właściwego przygotowania się do pracy umysłowej, dieta, aktywność fizyczna)', 'utrwalenie potrzeby podejmowania działań prozdrowotnych (higiena psychiczna – rola snu, odpoczynku, właściwego przygotowania się do pracy umysłowej, dieta, aktywność fizyczna)', 'ogolne.higiena'],
    ['s10', 'poszerzono [jego|jej] zasób wiedzy na temat niebezpieczeństw, na jakie są narażeni użytkownicy mediów i komunikatorów społecznościowych', 'poszerzenie zasobu wiedzy na temat niebezpieczeństw, na jakie są narażeni użytkownicy mediów i komunikatorów społecznościowych', 'multimedialna.bezpieczenstwo'],
    ['s11', 'wzrosła [jego|jej] świadomość dotycząca uzależnień behawioralnych (takich jak fonoholizm i uzależnienie od gier komputerowych)', 'podnoszenie świadomości istnienia uzależnień behawioralnych (takich jak fonoholizm i uzależnienie od gier komputerowych)', 'psycholog.odpowiedzialnosc psycholog.decyzje'],
    ['s12', 'poszerzono [jego|jej] zasób wiedzy na temat rynku pracy chronionej', 'poszerzenie zasobu wiedzy na temat rynku pracy chronionej', 'multimedialna.oferty'],
    ['s13', 'poszerzono [jego|jej] zasób wiedzy na temat procedur orzekania o niepełnosprawności oraz ulg i uprawnień, jakie przysługują osobom niepełnosprawnym', 'poszerzenie zasobu wiedzy na temat procedur orzekania o niepełnosprawności oraz ulg i uprawnień, jakie przysługują osobom niepełnosprawnym', 'multimedialna.prawa']
  ] }
].map((g) => ({ ...g, items: g.items.map(([id, progress, next, skills]) => ({ id, progress, next, skills: S(skills) })) }));

// ─────────── IPR – część dotycząca terapii psychologicznej (N – nauka, P – podtrzymywanie, O – opanowane) ───────────
const PSYCH_IPR = [
  { id: 'emo', label: 'Sfera emocjonalna', items: [
    ['r1', 'różnicowanie uczuć i emocji (pozytywne – negatywne, słabe – silne)', 'psycholog.rozpoznawanie', 'nauka różnicowania uczuć i emocji (pozytywne – negatywne, słabe – silne)'],
    ['r2', 'wgląd we własne emocje i uczucia (świadomość przeżywanych emocji)', 'psycholog.rozpoznawanie', 'rozwijanie wglądu we własne emocje i uczucia (świadomość przeżywanych emocji)'],
    ['r3', 'prawidłowość ekspresji emocji (okazywanie adekwatnie do sytuacji; w sposób akceptowalny społecznie; w sposób spontaniczny i niewymuszony)', 'psycholog.regulacja', 'nauka i utrwalanie prawidłowej ekspresji emocji (okazywanie adekwatnie do sytuacji; w sposób akceptowalny społecznie; w sposób spontaniczny i niewymuszony)'],
    ['r4', 'kontrola skrajnych emocji (gniewu, euforii, wstydu, lęku)', 'psycholog.regulacja ogolne.emocje', 'nauka kontrolowania skrajnych emocji (gniewu, euforii, wstydu, lęku)'],
    ['r5', 'dążenie do zaspokajania potrzeb emocjonalnych (poczucie bezpieczeństwa, poczucie akceptacji i przynależności do grupy)', 'ogolne.potrzeby', 'rozwijanie dążenia do zaspokajania potrzeb emocjonalnych (poczucie bezpieczeństwa, poczucie akceptacji i przynależności do grupy)'],
    ['r6', 'właściwe reagowanie na emocje i potrzeby innych (empatia)', 'psycholog.empatia', 'nauka i utrwalanie właściwego reagowania na emocje i potrzeby innych (empatia)']
  ] },
  { id: 'mot', label: 'Sfera motywacyjna', items: [
    ['r7', 'zainteresowanie tematyką zajęć', 'psycholog.zaangazowanie', 'podnoszenie poziomu zainteresowania tematyką zajęć'],
    ['r8', 'konsekwencja w dążeniu do wyznaczonego celu', 'ogolne.koncentracja', 'utrwalanie konsekwencji w dążeniu do wyznaczonego celu'],
    ['r9', 'systematyczność w wykonywaniu powierzonych obowiązków', 'ogolne.punktualnosc', 'utrwalanie systematyczności w wykonywaniu powierzonych obowiązków'],
    ['r10', 'podejmowanie z własnej inicjatywy działania zgodnego z tematyką zajęć', 'psycholog.zaangazowanie', 'zachęcanie do podejmowania z własnej inicjatywy działania zgodnego z tematyką zajęć'],
    ['r11', 'poczucie odpowiedzialności za wykonywane zadania i obowiązki', 'psycholog.odpowiedzialnosc', 'budowanie poczucia odpowiedzialności za wykonywane zadania i obowiązki']
  ] },
  { id: 'spol1', label: 'Sfera społeczna – I. przyswajanie podstawowych zasad funkcjonowania w grupie dotyczących:', items: [
    ['r12', 'kontrolowania swojego zachowania i reakcji', 'ogolne.zasady psycholog.regulacja', 'nauka i utrwalanie zasad kontrolowania swojego zachowania i reakcji'],
    ['r13', 'rozwiązywania sytuacji problemowych i konfliktowych bez stosowania agresji', 'psycholog.konflikty', 'nauka rozwiązywania sytuacji problemowych i konfliktowych bez stosowania agresji'],
    ['r14', 'bezpieczeństwa (znajomość sytuacji zagrożenia dotyczących różnych dziedzin życia, z jakimi można się zetknąć, oraz jak sobie w nich radzić)', 'psycholog.myslenie ogolne.zasady', 'poznawanie zasad bezpieczeństwa (sytuacje zagrożenia w różnych dziedzinach życia i sposoby radzenia sobie z nimi)'],
    ['r15', 'tolerancji i akceptacji (umiejętność współpracy w grupie według zasad zgodnego porozumienia, kompromisu i wspólnego planowania pracy)', 'ogolne.wspolpraca', 'rozwijanie tolerancji i akceptacji (współpraca w grupie według zasad zgodnego porozumienia, kompromisu i wspólnego planowania pracy)'],
    ['r16', 'kulturalnego zachowania (okazywanie szacunku osobom dorosłym i rówieśnikom)', 'ogolne.zasady', 'utrwalanie kulturalnego zachowania (okazywanie szacunku osobom dorosłym i rówieśnikom)']
  ] },
  { id: 'spol2', label: 'Sfera społeczna – II. komunikowanie się, III. orientacja w środowisku', items: [
    ['r17', 'efektywne komunikowanie się (słuchanie, mówienie)', 'ogolne.rozmowa', 'nauka i utrwalanie zasad efektywnego komunikowania się (słuchanie, mówienie)'],
    ['r18', 'orientacja w najbliższym środowisku społeczno-przyrodniczym', 'psycholog.orientacja', 'poszerzanie orientacji w najbliższym środowisku społeczno-przyrodniczym']
  ] },
  { id: 'spol3', label: 'Sfera społeczna – IV. orientacja w prawach osób niepełnosprawnych', items: [
    ['r19', 'znajomość instytucji działających na rzecz osób niepełnosprawnych', 'ogolne.uslugi', 'poznawanie instytucji działających na rzecz osób niepełnosprawnych'],
    ['r20', 'umiejętność odczytywania ze zrozumieniem informacji zawartych w posiadanym orzeczeniu o niepełnosprawności (data wydania, data obowiązywania, wskazania, uprawnienia)', 'psycholog.orientacja logopeda.napisy', 'nauka odczytywania ze zrozumieniem informacji zawartych w orzeczeniu o niepełnosprawności'],
    ['r21', 'znajomość praw osób niepełnosprawnych na rynku pracy chronionej', 'multimedialna.prawa', 'poznawanie praw osób niepełnosprawnych na rynku pracy chronionej'],
    ['r22', 'znajomość ról społecznych i związanych z nimi praw i obowiązków', 'ogolne.zasady psycholog.odpowiedzialnosc', 'poznawanie ról społecznych i związanych z nimi praw i obowiązków']
  ] },
  { id: 'psych', label: 'Sfera psychiczna', items: [
    ['r23', 'świadomość własnych ograniczeń i możliwości (akceptacja własnej niepełnosprawności)', 'psycholog.samoocena', 'podnoszenie świadomości własnych ograniczeń i możliwości (akceptacja własnej niepełnosprawności)'],
    ['r24', 'gotowość do szukania pomocy w sytuacji problemowej', 'psycholog.asertywnosc', 'utrwalanie nawyku szukania pomocy w sytuacji problemowej'],
    ['r25', 'odporność na stres w sytuacjach niepowodzenia', 'psycholog.regulacja', 'budowanie odporności na stres w sytuacjach niepowodzenia']
  ] }
].map((g) => ({ ...g, items: g.items.map(([id, text, skills, activity]) => ({ id, text, skills: S(skills), activity })) }));

// ─────────── Kwestionariusz oceny kompleksowej uczestnika WTZ (3 sfery, ocena w skali do 10) ───────────
const COMPLEX_FORM = [
  { id: 'z1', label: 'Stopień zdolności do samodzielnego wykonywania czynności życia codziennego', items: [
    ['Samodzielność dotycząca dbania o czystość ciała i odzieży', 'ogolne.higiena ogolne.wyglad gospodarstwo.pranie'],
    ['Stopień samodzielności dotyczący potrzeb fizjologicznych', 'ogolne.higiena'],
    ['Stopień samodzielności dotyczący ubierania się i dobierania stroju w zależności od warunków i sytuacji', 'ogolne.wyglad'],
    ['Umiejętność zaplanowania i wykonania prostych posiłków (wybór, zakupy itp.)', 'gospodarstwo.planowanie gospodarstwo.zimne gospodarstwo.cieple gospodarstwo.sklep'],
    ['Obsługa urządzeń AGD', 'gospodarstwo.czajnik gospodarstwo.kuchenka gospodarstwo.robot gospodarstwo.pralka'],
    ['Umiejętność poruszania się po znanym terenie (dom – WTZ) z użyciem środków komunikacji', 'ogolne.uslugi'],
    ['Umiejętność poruszania się po mieście i odnajdywania określonych punktów', 'ogolne.uslugi psycholog.orientacja'],
    ['Umiejętność radzenia sobie w sytuacjach życia codziennego (wizyta u lekarza, kino itp.)', 'ogolne.uslugi ogolne.pieniadze logopeda.sytuacje']
  ] },
  { id: 'z2', label: 'Umiejętności interpersonalne, komunikowanie się, współpraca w grupie', items: [
    ['Nawiązywanie i utrzymywanie kontaktów w grupie', 'psycholog.relacje ogolne.rozmowa'],
    ['Umiejętność współpracy w grupie', 'ogolne.wspolpraca'],
    ['Umiejętność dystansowania się do konfliktów', 'psycholog.konflikty'],
    ['Umiejętność rozwiązywania konfliktów, negocjacji', 'psycholog.konflikty'],
    ['Umiejętność oddzielania własnych emocji od cudzych', 'psycholog.rozpoznawanie psycholog.empatia'],
    ['Umiejętność oddzielania spraw prywatnych od służbowych', 'ogolne.zasady'],
    ['Umiejętność przyjmowania konstruktywnej krytyki', 'psycholog.regulacja'],
    ['Umiejętność proszenia o pomoc', 'psycholog.asertywnosc'],
    ['Umiejętność udzielania pomocy', 'psycholog.empatia'],
    ['Umiejętność zachowania postawy asertywnej', 'psycholog.asertywnosc'],
    ['Emocjonalne zaangażowanie w kontakty z innymi', 'psycholog.relacje'],
    ['Wywieranie (niewywieranie) negatywnego wpływu na innych', 'ogolne.zasady']
  ] },
  { id: 'z3', label: 'Umiejętności niezbędne do podjęcia zatrudnienia', items: [
    ['Przestrzeganie dyscypliny czasu', 'ogolne.punktualnosc'],
    ['Doprowadzanie zadanej pracy do końca', 'ogolne.koncentracja'],
    ['Podatność na motywacje', 'psycholog.zaangazowanie'],
    ['Podejście do warsztatu pracy (troska o narzędzia i materiały)', 'ogolne.jakosc'],
    ['Umiejętność (możliwość) długotrwałej koncentracji na zadaniu', 'ogolne.koncentracja psycholog.uwaga'],
    ['Staranność (dokładność) w wykonywaniu pracy', 'ogolne.jakosc'],
    ['Niezakłócanie pracy innym', 'ogolne.zasady'],
    ['Umiejętność ciągłej (regularnej) pracy', 'ogolne.punktualnosc'],
    ['Odporność na zmęczenie', 'ogolne.koncentracja psycholog.zaangazowanie'],
    ['Odporność na dystraktory', 'psycholog.uwaga'],
    ['Umiejętność kontynuacji pracy bez wsparcia instruktora lub pod jego nieobecność', 'ogolne.samodzielnosc'],
    ['Przestrzeganie przepisów BHP', 'ogolne.zasady ogolne.jakosc'],
    ['Wykorzystywanie w pracy wcześniej nabytych umiejętności', 'ogolne.samodzielnosc'],
    ['Umiejętność dostosowania się do nowych warunków i wymagań (zmiana stanowiska i rodzaju pracy)', 'psycholog.zmiana'],
    ['Zachowanie stałej jakości pracy niezależnie od zmian w środowisku pracy', 'ogolne.jakosc psycholog.zmiana'],
    ['Rozumienie i wykonywanie otrzymanych poleceń', 'ogolne.polecenia logopeda.polecenia'],
    ['Czerpanie satysfakcji z wykonywanej pracy', 'psycholog.samoocena']
  ] }
].map((g) => ({ ...g, items: g.items.map(([text, skills], i) => ({ id: `${g.id}k${i + 1}`, text, skills: S(skills) })) }));

// Decyzja rady programowej na stronie tytułowej oceny kompleksowej (art. 10a ust. 5 ustawy o rehabilitacji).
const COMPLEX_DECISIONS = [
  { id: '1', text: 'skierowaniu [uczestnika|uczestniczki] do podjęcia zatrudnienia i kontynuowania rehabilitacji zawodowej w warunkach pracy chronionej lub na przystosowanym stanowisku pracy;' },
  { id: '2', text: 'skierowaniu [uczestnika|uczestniczki] do ośrodka wsparcia, w rozumieniu przepisów o pomocy społecznej, ze względu na brak postępów w rehabilitacji i złe rokowania co do możliwości osiągnięcia postępów uzasadniających podjęcie zatrudnienia i kontynuowanie rehabilitacji zawodowej w warunkach pracy chronionej lub na rynku pracy po odbyciu dalszej rehabilitacji w warsztacie;' },
  { id: '3', text: 'przedłużeniu uczestnictwa w terapii ze względu na:', subs: [
    { id: 'a', text: 'pozytywne rokowania co do przyszłych postępów w rehabilitacji, umożliwiających podjęcie zatrudnienia i kontynuowanie rehabilitacji zawodowej w warunkach pracy chronionej lub na rynku pracy,' },
    { id: 'b', text: 'okresowy brak możliwości podjęcia zatrudnienia,' },
    { id: 'c', text: 'okresowy brak możliwości skierowania osoby do ośrodka wsparcia.' }
  ] }
];

// ─────────── Roczny program terapii psychologicznej (dla wszystkich uczestników) ───────────
const PSYCH_PROGRAM = {
  goals: PSYCH_IPR.reduce((acc, g) => {
    const key = g.id.startsWith('spol') ? 'spol' : g.id;
    const name = { emo: 'ROZWIJANIE UMIEJĘTNOŚCI W SFERZE EMOCJONALNEJ', mot: 'ROZWIJANIE UMIEJĘTNOŚCI W SFERZE MOTYWACYJNEJ', spol: 'ROZWIJANIE UMIEJĘTNOŚCI W SFERZE SPOŁECZNEJ', psych: 'ROZWIJANIE UMIEJĘTNOŚCI W SFERZE PSYCHICZNEJ' }[key];
    let row = acc.find((r) => r[0] === name);
    if (!row) { row = [name, '', 'cały rok']; acc.push(row); }
    row[1] = [row[1], ...g.items.map((it) => '– ' + it.activity)].filter(Boolean).join('\n');
    return acc;
  }, []),
  tasks: [
    ['Obserwacja psychologiczna uczestników', '– zbieranie danych poprzez obserwację behawioralną uczestników w czasie pracy na zajęciach oraz w czasie wolnym', 'cały rok'],
    ['Konsultacje z terapeutami na temat funkcjonowania uczestników', '– omawianie spostrzeżeń terapeutów dotyczących bieżących zmian w funkcjonowaniu uczestników\n– poszukiwanie we współpracy z terapeutami efektywnych oddziaływań terapeutycznych\n– wspólne rozwiązywanie napotykanych trudności wychowawczych\n– wspieranie merytoryczne terapeutów', 'cały rok'],
    ['Indywidualne zajęcia terapeutyczne z uczestnikami', '– pomoc psychologiczna w rozwiązywaniu bieżących problemów bytowych oraz trudności występujących w relacjach rodzinnych', 'cały rok'],
    ['Kontakt z rodzicami / opiekunami', '– przekazywanie informacji o postępach uczestnika w realizacji Indywidualnego Programu Rehabilitacji i Terapii\n– przekazywanie informacji o zmianach zachowania uczestnika wynikających z nasilenia objawów chorobowych lub poważnych naruszeń regulaminu WTZ\n– zbieranie informacji o warunkach bytowych i materialnych uczestnika\n– informowanie o możliwych formach wsparcia poza WTZ (placówki specjalistyczne, formy terapii, zagadnienia związane z leczeniem)', 'cały rok'],
    ['Zajęcia redukujące zmęczenie fizyczne i napięcie emocjonalne', '– muzykoterapia\n– relaksacja\n– aromaterapia', 'cały rok'],
    ['Psychoedukacja', '– omawianie zagadnień związanych z orzecznictwem osób niepełnosprawnych\n– promowanie zdrowego trybu życia – rozwijanie prawidłowych nawyków żywieniowych i higienicznych\n– profilaktyka uzależnień', 'cały rok'],
    ['Interwencje, mediacje', '– rozmowy dyscyplinujące\n– pomoc w rozwiązywaniu konfliktów między uczestnikami', 'cały rok, według potrzeb']
  ],
  results: [
    'wzrost kompetencji interpersonalnych uczestników (poprawa zdolności komunikacyjnych, podnoszenie umiejętności współdziałania w grupie, usprawnianie percepcji norm społecznych i standardów zachowań w grupie)',
    'większą świadomość posiadanych mocnych i słabych stron; rozwinięcie samoświadomości oraz wglądu wewnętrznego',
    'wzmocnienie postawy zawodowej uczestników (utrwalanie prawidłowych postaw i zachowań przydatnych w miejscu pracy)',
    'nawiązanie i utrzymywanie dobrej współpracy z rodzicami / opiekunami na rzecz uczestników',
    'stałe monitorowanie kondycji psychofizycznej uczestników i czynionych przez nich postępów dzięki wymianie informacji z terapeutami'
  ],
  changes: ['hospitalizacja uczestnika', 'istotne pogorszenie się stanu zdrowia', 'zmiana funkcjonowania wynikająca ze specyfiki niepełnosprawności'],
  week: [
    ['Obserwacja psychologiczna uczestników podczas zajęć w pracowniach oraz konsultacje z terapeutami na temat ich funkcjonowania (zbieranie informacji, omawianie przyczyn trudności, poszukiwanie efektywnych oddziaływań terapeutycznych)', '2'],
    ['Indywidualne zajęcia terapeutyczne z uczestnikami (pomoc w rozwiązywaniu bieżących problemów, rozwijanie umiejętności społecznych i zawodowych)', '3'],
    ['Kontakt z rodzicami / opiekunami (omawianie sytuacji domowej uczestnika, ustalanie wspólnych metod i form oddziaływania)', '1'],
    ['Zajęcia redukujące zmęczenie fizyczne i napięcie emocjonalne (muzykoterapia, relaksacja, aromaterapia)', '1,5'],
    ['Psychoedukacja (orzecznictwo i zatrudnienie osób niepełnosprawnych, zdrowy tryb życia, świadomość własnych ograniczeń i możliwości, adekwatny obraz własnej osoby)', '1'],
    ['Rozmowy dyscyplinujące, interwencje według potrzeb', '1'],
    ['Prowadzenie dokumentacji uczestników', '0,5']
  ]
};

// Diagnoza funkcjonalna – 5 punktów; obszary profili, z których powstają podpowiedzi opisów.
const DIAGNOSIS = [
  { id: 'd1', heading: 'Warunki życia opisujące miejsce zamieszkania, stan rodziny oraz warunki mieszkaniowe uczestnika', areas: [], hint: 'Miejsce zamieszkania, z kim mieszka uczestnik, warunki mieszkaniowe, sytuacja rodzinna (opis z wywiadu – bez AI).' },
  { id: 'd2', heading: 'Zaradność i samodzielność', areas: ['ogolne.samo', 'ogolne.zar', 'gospodarstwo.posilki', 'gospodarstwo.agd', 'gospodarstwo.porzadek', 'gospodarstwo.zakupy'] },
  { id: 'd3', heading: 'Poziom rozwoju społecznego i emocjonalnego (opracowuje psycholog)', areas: ['psycholog.emocje', 'psycholog.spoleczne', 'psycholog.motywacja', 'ogolne.spol'] },
  { id: 'd4', heading: 'Rozwój poznawczy i komunikacja (opracowuje psycholog)', areas: ['psycholog.poznawcze', 'logopeda.rozumienie', 'logopeda.nadawanie', 'logopeda.komunikacja', 'ogolne.kom'] },
  { id: 'd5', heading: 'Umiejętności i kompetencje zawodowe', areas: ['ogolne.praca', '@workshop'] }
];

// ─────────── Plany pracowni (wzory z dokumentacji warsztatu) ───────────
// Miesięczny plan pracy pracowni: cele działań, tematy przewodnie zajęć, metody, formy, materiały, przewidywane efekty.
// Roczny plan rehabilitacji i terapii pracowni (załącznik do rocznych planów warsztatu): koszt materiałów,
// cele główne, zakres działań w ciągu roku, przewidywane efekty dla uczestników.
// Nazwy miejscowości, instytucji i wydarzeń lokalnych z przesłanych planów zastąpiono ogólnymi.

const PLAN_METHODS = [
  ['Pokaz z instruktażem słownym', 'prezentowanie kolejnych etapów wykonywania prac i zadań w pracowni'],
  ['Metoda ćwiczeń praktycznych', 'samodzielne wykonywanie prac pod nadzorem terapeuty'],
  ['Metoda naśladowcza', 'odtwarzanie czynności prezentowanych przez terapeutę'],
  ['Metoda zadaniowa', 'realizowanie zadań indywidualnych i grupowych'],
  ['Rozmowa kierowana', 'omawianie tematu zajęć, przebiegu pracy i wyjść'],
  ['Obserwacja bezpośrednia', 'poznawanie otoczenia, przedmiotów, materiałów i lokalnych wydarzeń'],
  ['Trening ekonomiczny', 'nauka planowania zakupów, porównywania cen i dokonywania prostych obliczeń'],
  ['Instruktaż bezpieczeństwa', 'przypominanie zasad bezpiecznej pracy w pracowni i podczas wyjść']
];

const PLAN_FORMS = [
  ['Praca indywidualna', 'dostosowana do możliwości, potrzeb i tempa uczestnika'],
  ['Praca w parach', 'rozwijanie współpracy i wzajemnej pomocy'],
  ['Praca w małych grupach', 'wspólne wykonywanie zadań i prac porządkowych'],
  ['Praca zespołowa', 'realizacja zadań wymagających współdziałania całej grupy'],
  ['Zajęcia w terenie', 'obserwacja i poznawanie lokalnego środowiska'],
  ['Wyjścia integracyjne i edukacyjne', 'udział w wydarzeniach regionalnych, targach, konkursach i przeglądach twórczości']
];

// Cele działań wspólne dla każdej pracowni (z miesięcznych planów warsztatu).
const MONTH_GOALS = [
  'Rozwijanie sprawności manualnej dłoni i palców.',
  'Doskonalenie koordynacji wzrokowo-ruchowej.',
  'Wydłużanie czasu koncentracji uwagi.',
  'Kształtowanie cierpliwości, dokładności i systematyczności.',
  'Rozwijanie samodzielności podczas wykonywania powierzonych zadań.',
  'Kształtowanie odpowiedzialności za miejsce i narzędzia pracy.',
  'Rozwijanie kreatywności i wyobraźni twórczej.',
  'Wyrabianie nawyku dbania o czystość i porządek w pracowni oraz częściach wspólnych placówki.',
  'Kształtowanie umiejętności współpracy i wzajemnej pomocy.',
  'Rozwijanie umiejętności gospodarowania pieniędzmi w ramach treningu ekonomicznego.',
  'Kształtowanie właściwego zachowania w miejscach publicznych.'
];

const MONTH_FIRST = ['Organizacja pracy i zasady BHP w pracowni', 'omówienie planu pracy, zasad bezpiecznego korzystania z narzędzi i urządzeń, przygotowanie stanowisk pracy'];
const MONTH_LAST = ['Podsumowanie miesiąca', 'omówienie wykonanych prac, udziału w wydarzeniach oraz porządkowanie i segregowanie materiałów'];

const WORKSHOP_PLANS = {
  ogrodnicza: {
    monthGoals: {
      11: ['Rozwijanie zainteresowań florystycznych i ogrodniczych.', 'Kształtowanie poczucia estetyki i wrażliwości na piękno otoczenia.', 'Nauka planowania zakupów i racjonalnego gospodarowania środkami finansowymi.', 'Przygotowanie uczestników do aktywnego udziału w kiermaszu świątecznym.', 'Rozwijanie zainteresowań kulturalnych i uwrażliwianie na sztukę.'],
      12: ['Rozwijanie zainteresowań florystycznych i ogrodniczych.', 'Kształtowanie poczucia estetyki i wrażliwości na piękno otoczenia.', 'Przygotowanie uczestników do aktywnego udziału w kiermaszu świątecznym.']
    },
    themes: {
      7: [
        ['Organizacja i porządkowanie pracowni ogrodniczo-florystycznej', 'porządkowanie po zakończonych zajęciach'],
        ['Pielęgnacja roślin doniczkowych', 'podlewanie, nawożenie, czyszczenie liści i usuwanie suchych części roślin'],
        ['Przesadzanie roślin doniczkowych', 'przygotowanie odpowiedniego podłoża'],
        ['Kontrola stanu zdrowotnego roślin', 'rozpoznawanie objawów przesuszenia oraz przelania'],
        ['Pielęgnacja rabat kwiatowych', 'odchwaszczanie, spulchnianie gleby i podlewanie roślin'],
        ['Przycinanie przekwitłych kwiatów', 'nawożenie roślin rabatowych'],
        ['Spacer po materiał roślinny', 'zbieranie traw ozdobnych, liści, gałązek, kwiatów i ziół do suszenia'],
        ['Segregowanie i przygotowanie materiału roślinnego', 'suszenie i przechowywanie'],
        ['Rozpoznawanie roślin', 'po liściach, kwiatach i owocach'],
        ['Wykonywanie letnich kompozycji florystycznych', 'z materiału świeżego'],
        ['Tworzenie bukietów i dekoracji', 'z roślin świeżych i suszonych'],
        ['Przygotowanie dekoracji do części wspólnych warsztatu', 'dobór materiałów i aranżacja'],
        ['Tworzenie etykiet do roślin doniczkowych', 'oznaczanie stanowisk'],
        ['Trening ekonomiczny', 'przygotowanie listy zakupów do pracowni, wyjście do sklepu ogrodniczego po ziemię, nawozy i materiały florystyczne'],
        ['Porównywanie cen produktów', 'planowanie wydatków związanych z pracownią'],
        ['Prace porządkowe w pracowni', 'mycie narzędzi, doniczek i pojemników, porządkowanie magazynku']
      ],
      9: [
        ['Powitanie po przerwie wakacyjnej', 'omówienie planu pracy i zasad bezpieczeństwa w pracowni ogrodniczo-florystycznej'],
        ['Porządkowanie pracowni i pomieszczeń warsztatowych', 'segregowanie materiałów, czyszczenie narzędzi i przygotowanie stanowisk pracy'],
        ['Rozpoznawanie jesiennych kwiatów, liści i owoców', 'poznawanie darów jesieni'],
        ['Wykonywanie kompozycji florystycznych', 'z wykorzystaniem materiałów naturalnych'],
        ['Przygotowywanie dekoracji jesiennych', 'z liści, szyszek, żołędzi i kasztanów'],
        ['Pielęgnacja roślin doniczkowych', 'usuwanie suchych liści, podlewanie i przygotowanie roślin do jesieni'],
        ['Wykonywanie stroików i dekoracji z suszonych roślin', 'dobór materiałów i kolorystyki'],
        ['Trening ekonomiczny', 'planowanie zakupów materiałów florystycznych, porównywanie cen i gospodarowanie przyznanymi środkami'],
        ['Wyjście do sklepu ogrodniczego lub kwiaciarni', 'poznawanie asortymentu, cen roślin i materiałów dekoracyjnych'],
        ['Udział w lokalnym święcie plonów', 'poznawanie tradycji związanych z plonami'],
        ['Udział w wydarzeniu poświęconym tradycyjnemu rękodziełu', 'poznawanie rękodzieła i kultury regionu'],
        ['Wycieczka do lasu', 'poznawanie jesiennej przyrody, obserwacja lasu i utrwalanie zasad bezpiecznego zachowania'],
        ['Udział w targach regionalnych', 'poznawanie produktów regionalnych, roślin, wyrobów rękodzielniczych i oferty wystawców'],
        ['Udział w przeglądzie twórczości', 'prezentowanie prac, integracja i udział w wydarzeniu kulturalnym']
      ],
      10: [
        ['Przypomnienie zasad BHP i organizacji pracy w pracowni ogrodniczo-florystycznej', 'omówienie zasad bezpiecznego korzystania z narzędzi, przygotowanie stanowisk oraz segregowanie materiałów florystycznych; utrwalanie odpowiedzialności za powierzone zadania i właściwe gospodarowanie materiałami'],
        ['Rozpoznawanie jesiennych materiałów florystycznych i dekoracyjnych', 'poznawanie kwiatów, liści, gałązek, suszu oraz innych elementów wykorzystywanych do wykonywania kompozycji; dobieranie materiałów pod względem kolorystyki, wielkości i przeznaczenia'],
        ['Przygotowanie podkładów do kompozycji nagrobnych', 'zapoznanie z rodzajami podkładów florystycznych, przygotowanie mis, donic i baz sztucznych; nauka mocowania gąbki florystycznej oraz przygotowywania jej do dalszej pracy'],
        ['Wykonywanie kompozycji nagrobnych na podkładach sztucznych', 'dobieranie kwiatów sztucznych, zieleni i dodatków dekoracyjnych; ćwiczenie techniki rozmieszczania kwiatów, zachowania proporcji i tworzenia estetycznych kompozycji'],
        ['Wykonywanie kompozycji nagrobnych na podkładach naturalnych', 'przygotowanie naturalnych baz, rozmieszczanie materiału roślinnego oraz mocowanie kwiatów i dekoracji; doskonalenie umiejętności florystycznych i staranności wykonania'],
        ['Tworzenie wiązanek i stroików nagrobnych z wykorzystaniem różnych materiałów', 'komponowanie kwiatów w odpowiednich zestawieniach kolorystycznych, dobieranie dodatków oraz wykańczanie prac wstążkami i innymi elementami ozdobnymi'],
        ['Przygotowanie wyrobów florystycznych na kiermasz', 'wykonywanie, poprawianie i wykańczanie wiązanek oraz stroików nagrobnych; kontrola estetyki produktów, przygotowanie ich do ekspozycji i sprzedaży']
      ]
    },
    materials: ['Liście, szyszki, żołędzie, kasztany, gałązki, trawy i suszone kwiaty.', 'Kwiaty jesienne, rośliny doniczkowe i materiał roślinny.', 'Doniczki, osłonki, koszyki, podstawki i pojemniki dekoracyjne.', 'Podłoże ogrodnicze, ziemia uniwersalna i keramzyt.', 'Narzędzia ogrodnicze: łopatki, grabki ręczne, konewki i spryskiwacze.', 'Narzędzia florystyczne: nożyczki, sekatory i druciki florystyczne.', 'Materiały dekoracyjne: wstążki, sznurki, sizal, rafia, kora i elementy ozdobne.', 'Kleje, klej na gorąco obsługiwany zgodnie z zasadami bezpieczeństwa, papier i tektura.', 'Rękawice ochronne, fartuchy i środki do utrzymania czystości.', 'Koszyki i pojemniki do zbierania materiałów przyrodniczych.', 'Materiały informacyjne, ilustracje, zdjęcia i przykładowe kompozycje.', 'Środki wykorzystywane podczas treningu ekonomicznego oraz materiały do zapisywania wydatków.', 'Środki transportu i materiały organizacyjne potrzebne podczas wyjść.'],
    effects: {
      autumn: ['Uczestnik zna podstawowe zmiany zachodzące w przyrodzie jesienią.', 'Rozpoznaje wybrane jesienne kwiaty, liście i owoce.', 'Wykonuje prostą dekorację lub kompozycję florystyczną z materiałów naturalnych.', 'Potrafi wykonywać podstawowe czynności pielęgnacyjne przy roślinach doniczkowych.', 'Przestrzega zasad bezpieczeństwa i higieny pracy.', 'Utrzymuje porządek na stanowisku pracy i właściwie segreguje materiały.', 'Rozwija samodzielność oraz umiejętność współpracy z innymi uczestnikami.', 'Doskonali umiejętność gospodarowania pieniędzmi i planowania prostych zakupów.', 'Poznaje wybrane tradycje, zwyczaje i rękodzieło regionalne.', 'Uczestniczy w wydarzeniach lokalnych i integracyjnych zgodnie ze swoimi możliwościami.', 'Rozwija zainteresowania przyrodnicze, kulinarne i florystyczne.', 'Potrafi omówić wykonane prace i wskazać własne osiągnięcia.']
    },
    yearGoals: ['Nauka i utrwalanie zasad bezpieczeństwa i higieny pracy.', 'Rozwijanie sprawności manualnej i motoryki małej poprzez prace florystyczne i ogrodnicze.', 'Kształtowanie estetyki, poczucia porządku i odpowiedzialności.', 'Uwrażliwienie na piękno natury i sztuki florystycznej.', 'Przygotowanie uczestników do podjęcia pracy zarobkowej lub aktywności społecznej.', 'Rozwijanie umiejętności współpracy, komunikacji i odpowiedzialności podczas wspólnych działań w pracowni.', 'Doskonalenie praktycznych umiejętności – zakupy, planowanie kosztów oraz kontrola wydatków.'],
    yearScope: ['Usamodzielnianie uczestników podczas wykonywania czynności florystyczno-ogrodniczych.', 'Ćwiczenia z narzędziami stosowanymi w florystyce i ogrodnictwie.', 'Wykonywanie kompozycji florystycznych dostosowanych do pór roku i okazji (święta, uroczystości rodzinne, wydarzenia lokalne).', 'Łączenie materiałów naturalnych i sztucznych różnymi technikami, dobieranie kolorów i projektowanie wzorów.', 'Rozpoznawanie i nazywanie roślin oraz kwiatów.', 'Uprawa roślin – sianie nasion, sadzenie, pielęgnacja, prowadzenie ogródka.', 'Doskonalenie posługiwania się narzędziami ogrodniczymi.', 'Wyrabianie nawyku dokładności, staranności i wytrwałości w pracy.', 'Rozwijanie poczucia odpowiedzialności za pracę, produkt, pracownię, materiały i narzędzia.', 'Przestrzeganie regulaminu WTZ i zasad współpracy w grupie.', 'Sprzątanie stanowiska pracy i dbanie o porządek.', 'Rozwój wrażliwości na piękno natury oraz umiejętność estetycznego komponowania dekoracji.', 'Poznawanie surowców naturalnych (drewno, wiklina, sznurek, taśma słomiana) i ich zastosowania.', 'Tworzenie dekoracji okolicznościowych – stroiki, wieńce, ozdoby świąteczne.', 'Rozwój kompetencji poznawczo-edukacyjnych obejmujący działania wspierające procesy myślenia, zapamiętywania i rozumowania, naukę czytania i pisania oraz ćwiczenia z zakresu liczenia i podstaw matematyki.'],
    yearEffects: ['Rozwój motoryki małej i sprawności dłoni.', 'Umiejętność samodzielnego wykonywania prostych prac florystycznych i ogrodniczych.', 'Kształtowanie estetyki, poczucia porządku i odpowiedzialności.', 'Rozwój kreatywności i wrażliwości artystycznej.', 'Wzrost samodzielności i systematyczności w pracy.', 'Integracja społeczna poprzez wspólne działania i udział w wydarzeniach lokalnych.', 'Rozwój funkcji intelektualnych – myślenie, zapamiętywanie, rozumowanie, czytanie, pisanie.', 'Przygotowanie do aktywności zawodowej w obszarze florystyki i ogrodnictwa.']
  },
  multimedialna: {
    yearGoals: ['Nauka obsługi komputera, programów biurowych i graficznych.', 'Rozwijanie umiejętności korzystania z Internetu i nowoczesnych form komunikacji.', 'Rozwijanie umiejętności związanych z planowaniem pracy, organizacją obowiązków oraz przygotowaniem do funkcjonowania w środowisku zawodowym.', 'Przygotowanie uczestników do aktywności zawodowej poprzez ćwiczenia praktyczne.', 'Wykorzystanie urządzeń biurowych i multimedialnych w pracy twórczej i dokumentacyjnej.', 'Integracja społeczna i rozwój kreatywności poprzez projekty multimedialne.'],
    yearScope: ['Nauka podstaw obsługi komputera i systemu operacyjnego.', 'Obsługa urządzeń biurowych: ksero, drukarka, laminator, bindownica.', 'Zapoznanie z programami internetowymi i komunikatorami (poczta elektroniczna, komunikatory, wideorozmowy).', 'Wypełnianie wniosków i druków urzędowych na komputerze.', 'Nauka pisania CV, podań o pracę, symulacje rozmów kwalifikacyjnych.', 'Obsługa sprzętu fotograficznego, wykonywanie zdjęć i ich edycja komputerowa.', 'Tworzenie prezentacji multimedialnych, gazetki warsztatowej, ulotek i broszurek o działalności WTZ.', 'Wykonywanie kartek okolicznościowych, zaproszeń i wizytówek w programach graficznych oraz różnymi technikami plastycznymi (np. kolaż, wyklejanie różnymi dostępnymi materiałami artystycznymi, malowanie, decoupage, prace z bibuły i filcu).', 'Segregowanie kart pracy wszystkich uczestników – nauka porządkowania dokumentów, tworzenie teczek i archiwów.', 'Wykonywanie notesów – projektowanie okładek w programach graficznych, drukowanie i bindowanie (obsługa urządzeń: bindownica, drukarka, gilotyna).', 'Spotkania z przedstawicielami zawodów – przygotowywanie wytworów multimedialnych inspirowanych poznanym zawodem (plakaty, prezentacje, kartki tematyczne, makrama, decoupage itp.).', 'Gry komputerowe rozwijające pamięć, uwagę i refleks.', 'Nauka korzystania z doradztwa zawodowego i instytucji rynku pracy.', 'Korzystanie z Internetu w celu wyszukiwania i przetwarzania informacji.', 'Planowanie pracy – nauka wyznaczania celów, ustalania kolejności zadań, przewidywania czasu wykonania.', 'Podział zadań i obowiązków – ćwiczenia w pracy zespołowej, rozdzielanie ról, odpowiedzialność za wykonanie powierzonych czynności.', 'Organizacja stanowiska pracy – dbanie o porządek, przygotowanie narzędzi i materiałów, przestrzeganie zasad bezpieczeństwa.', 'Kształtowanie nawyków zawodowych – punktualność, systematyczność, rzetelność, kultura pracy.', 'Symulacje i praktyczne ćwiczenia – wykonywanie prostych zadań produkcyjnych, usługowych lub porządkowych w warunkach warsztatowych.', 'Rozwijanie kompetencji miękkich – komunikacja, współpraca, odpowiedzialność, radzenie sobie w sytuacjach problemowych.'],
    yearEffects: ['Umiejętności techniczne: obsługa komputera, programów biurowych i graficznych, urządzeń biurowych.', 'Twórczość multimedialna: wykonywanie kartek okolicznościowych, notesów, zaproszeń, wizytówek, prezentacji i gazetki warsztatowej.', 'Rozwój kompetencji edukacyjnych: procesy myślenia, zapamiętywania, rozumowania, czytania, pisania i liczenia.', 'Rozwój zawodowy: umiejętność pisania CV, podań o pracę, korzystania z portali pracy i doradztwa zawodowego.', 'Rozwój społeczny: integracja poprzez wspólne projekty, dokumentowanie życia warsztatów, udział w spotkaniach z przedstawicielami zawodów.', 'Rozwój poznawczy: lepsza pamięć, uwaga, kreatywność, zdolność planowania pracy.', 'Przygotowanie do pracy: zdobyte umiejętności umożliwią podjęcie zatrudnienia np. w zakładzie poligraficznym, biurze czy instytucjach wymagających podstawowej obsługi komputera i urządzeń biurowych.', 'Samodzielne zaplanowanie prostych zadań i określenie ich kolejności.', 'Współpraca w grupie poprzez podział obowiązków.', 'Nabycie nawyku systematycznej pracy i odpowiedzialności za powierzone zadania.', 'Rozwijanie umiejętności praktycznych przygotowujących do aktywności zawodowej i społecznej.']
  }
};

// Kolejność załączników w zbiorze rocznych planów pracowni (jak w planach warsztatu).
const ANNEX_ORDER = ['multimedialna', 'ogrodnicza', 'artystyczna', 'gospodarstwo'];

module.exports = { PSYCH_BANK, PSYCH_IPR, COMPLEX_FORM, COMPLEX_DECISIONS, PSYCH_PROGRAM, DIAGNOSIS, PLAN_METHODS, PLAN_FORMS, MONTH_GOALS, MONTH_FIRST, MONTH_LAST, WORKSHOP_PLANS, ANNEX_ORDER };
