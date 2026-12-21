'use strict';
// Zestaw startowy profili Sheherezady – po jednym dla każdej roli w warsztacie terapii zajęciowej:
//  • specjaliści: psycholog, logopeda,
//  • terapeuci zajęciowi czterech pracowni: multimedialnej i aktywizacji zawodowej, gospodarstwa domowego,
//    artystyczno-integracyjnej, ogrodniczo-florystycznej,
//  • profil „Umiejętności ogólne” – wspólny dla wszystkich uczestników (bloki ogólne rozkładu dnia).
//
// Profil = obszary z umiejętnościami + bank zajęć. Plany powstają WYŁĄCZNIE z banku zajęć profilu,
// a oceny dotyczą umiejętności z profilu. Każdy profil jest w pełni edytowalny w aplikacji.
//
// Oznaczenia obszarów (według Standardów funkcjonowania WTZ, PFRON 2024):
//  ipr – dział indywidualnego programu rehabilitacji:
//        I   samodzielne wykonywanie czynności życia codziennego,
//        II  umiejętności interpersonalne, komunikowanie się, współpraca w grupie,
//        III umiejętności potrzebne do podjęcia zatrudnienia;
//  zat – część oceny gotowości do zatrudnienia w ocenie kompleksowej:
//        a sprawność psychofizyczna, b dojrzałość społeczna, c dojrzałość zawodowa, d sfera emocjonalno-motywacyjna.
// Zajęcia mogą mieć listę miesięcy (1–12), w których mają sens (np. wysiew nasion – luty–kwiecień).

function W(id, meta, description, goals, areas, activities) {
  const skillId = (s) => `${id}.${s}`;
  return {
    id, ...meta, description, instructor: '', goals,
    areas: areas.map(([aid, aname, skills, tags]) => ({ id: `${id}.${aid}`, name: aname, ...(tags || {}), skills: skills.map(([sid, sname]) => ({ id: skillId(sid), name: sname })) })),
    activities: activities.map(([aname, skills, goal, methods, materials, months], i) => ({ id: `${id}.z${i + 1}`, name: aname, skills: skills.map(skillId), goal, methods, materials, ...(months ? { months } : {}) }))
  };
}

const PRAKTYKA = 'pokaz, instruktaż słowny, ćwiczenia praktyczne, praca indywidualna i w parach';
const ALL = undefined; // zajęcia całoroczne

// Rozkład dnia specjalisty (psycholog, logopeda): bloki „activity” = zajęcia grupowe z banku profilu,
// „fixed” = stały punkt dnia (zajęcia indywidualne według harmonogramu, konsultacje, dokumentacja).
// Dzień specjalisty z tymi samymi przerwami co warsztat (10:30–10:45 i 13:30–13:45, czasem dłuższe o 5–10 minut).
const SPECIALIST_DAY = (group1, indiv, group2, other) => [
  { start: '08:30', end: '09:00', kind: 'prep', label: 'Przedstawienie planu dnia, wprowadzenie i przygotowanie materiałów do zajęć' },
  { start: '09:00', end: '10:30', kind: 'activity', label: group1 },
  { start: '10:30', end: '10:45', kind: 'fixed', label: 'Przerwa śniadaniowa uczestników (bywa dłuższa o 5–10 minut)' },
  { start: '10:45', end: '12:30', kind: 'fixed', label: indiv },
  { start: '12:30', end: '13:30', kind: 'activity', label: group2 },
  { start: '13:30', end: '13:45', kind: 'fixed', label: 'Przerwa obiadowa uczestników (bywa dłuższa o 5–10 minut)' },
  { start: '13:45', end: '14:30', kind: 'fixed', label: other }
];
const PSY_DAY = ['Zajęcia grupowe z psychologiem', 'Zajęcia i konsultacje indywidualne z uczestnikami (według harmonogramu)', 'Zajęcia grupowe z psychologiem', 'Konsultacje z rodzinami i opiekunami, współpraca z terapeutami, dokumentacja'];
const LOG_DAY = ['Zajęcia logopedyczne grupowe', 'Terapia logopedyczna indywidualna (według harmonogramu)', 'Zajęcia grupowe – komunikacja w codziennych sytuacjach', 'Konsultacje, przygotowanie pomocy (tablice komunikacyjne), dokumentacja'];
// rozkład z poprzedniej wersji – do migracji niezmienionych rozkładów specjalistów
const OLD_SPECIALIST_DAY = (group1, indiv, group2, other) => [
  { start: '08:30', end: '09:30', kind: 'activity', label: group1 },
  { start: '09:30', end: '12:00', kind: 'fixed', label: indiv },
  { start: '12:30', end: '13:30', kind: 'activity', label: group2 },
  { start: '13:30', end: '14:30', kind: 'fixed', label: other }
];
const OLD_SCHEDULES = { psycholog: OLD_SPECIALIST_DAY(...PSY_DAY), logopeda: OLD_SPECIALIST_DAY(...LOG_DAY) };

const WORKSHOPS = [
  // ─────────────────────────── umiejętności ogólne ───────────────────────────
  W('ogolne', { name: 'Umiejętności ogólne (wszystkie pracownie)', general: true, kind: 'general', short: 'Ogólne' },
    'Obszary wspólne dla wszystkich uczestników warsztatu: samoobsługa, komunikacja, funkcjonowanie społeczne, zaradność życiowa i przygotowanie do pracy. Zajęcia z tego profilu trafiają do bloków ogólnych rozkładu dnia (np. rozmowa poranna, trening umiejętności społecznych).',
    ['Rozwijanie zaradności osobistej i samodzielności w codziennym funkcjonowaniu.', 'Rozwijanie umiejętności komunikacyjnych i społecznych.', 'Kształtowanie postaw i nawyków potrzebnych do podjęcia pracy.'],
    [
      ['samo', 'Samoobsługa i higiena', [['higiena', 'Higiena osobista'], ['wyglad', 'Dbałość o wygląd i odpowiedni ubiór'], ['posilki', 'Samodzielne i kulturalne spożywanie posiłków']], { ipr: 'I' }],
      ['kom', 'Komunikacja', [['potrzeby', 'Wyrażanie potrzeb, opinii i emocji'], ['polecenia', 'Rozumienie i wykonywanie poleceń'], ['rozmowa', 'Prowadzenie rozmowy i słuchanie innych']], { ipr: 'II' }],
      ['spol', 'Funkcjonowanie społeczne', [['wspolpraca', 'Współpraca w grupie'], ['zasady', 'Przestrzeganie zasad i norm społecznych'], ['emocje', 'Radzenie sobie z emocjami i sytuacjami trudnymi']], { ipr: 'II', zat: 'b' }],
      ['zar', 'Zaradność życiowa', [['czas', 'Orientacja w czasie i posługiwanie się kalendarzem'], ['pieniadze', 'Posługiwanie się pieniędzmi'], ['uslugi', 'Korzystanie z komunikacji publicznej i usług']], { ipr: 'I' }],
      ['praca', 'Przygotowanie do pracy', [['punktualnosc', 'Punktualność i obowiązkowość'], ['koncentracja', 'Koncentracja na zadaniu i wytrwałość'], ['samodzielnosc', 'Samodzielność w wykonywaniu zadań'], ['jakosc', 'Dbałość o jakość i efekt pracy']], { ipr: 'III', zat: 'c' }]
    ],
    [
      ['Rozmowa poranna – kalendarz, pogoda, plan dnia', ['czas', 'rozmowa', 'potrzeby'], 'Orientacja w czasie, planowanie dnia i swobodna wypowiedź na forum grupy.', 'rozmowa kierowana, praca z kalendarzem i planem dnia', 'kalendarz, plan dnia z piktogramami'],
      ['Trening umiejętności społecznych – scenki sytuacyjne', ['wspolpraca', 'zasady', 'rozmowa'], 'Ćwiczenie właściwych zachowań w typowych sytuacjach społecznych.', 'drama, odgrywanie ról, omówienie', 'karty sytuacji, rekwizyty'],
      ['Trening ekonomiczny – liczenie pieniędzy i porównywanie cen', ['pieniadze', 'koncentracja'], 'Doskonalenie rozpoznawania nominałów, liczenia pieniędzy i planowania wydatków.', 'ćwiczenia praktyczne, symulacja zakupów', 'monety i banknoty treningowe, gazetki reklamowe'],
      ['Trening higieniczny i dbałość o wygląd', ['higiena', 'wyglad'], 'Utrwalanie nawyków higienicznych i dbałości o estetyczny wygląd.', 'pokaz, instruktaż, ćwiczenia praktyczne', 'środki higieniczne, lustro, plansze'],
      ['Rozmowa o emocjach i zajęcia relaksacyjne', ['emocje', 'potrzeby'], 'Rozpoznawanie i nazywanie emocji, poznawanie sposobów radzenia sobie ze stresem.', 'rozmowa, techniki relaksacyjne, ćwiczenia oddechowe', 'karty emocji, muzyka relaksacyjna'],
      ['Gry stolikowe wspierające współpracę', ['wspolpraca', 'zasady', 'koncentracja'], 'Przestrzeganie reguł gry, oczekiwanie na swoją kolej, współdziałanie.', 'gry i zabawy grupowe', 'gry planszowe i karciane'],
      ['Wyjście do instytucji – poczta, urząd, biblioteka', ['uslugi', 'rozmowa', 'zasady'], 'Praktyczne załatwianie spraw w instytucjach i właściwe zachowanie w miejscach publicznych.', 'trening w naturalnym środowisku', 'dokumenty, lista spraw do załatwienia'],
      ['Trening orientacji – trasa komunikacją miejską', ['uslugi', 'czas'], 'Planowanie trasy, korzystanie z rozkładu jazdy i bezpieczne poruszanie się.', 'trening w naturalnym środowisku, praca z rozkładem jazdy', 'rozkład jazdy, bilety, mapa'],
      ['Rozmowa o pracy – zawody, obowiązki pracownika', ['punktualnosc', 'jakosc', 'rozmowa'], 'Poznawanie zawodów i kształtowanie postaw pracowniczych.', 'pogadanka, film, rozmowa kierowana', 'karty zawodów, materiały wideo'],
      ['Wykonywanie poleceń wieloetapowych', ['polecenia', 'koncentracja', 'samodzielnosc'], 'Rozumienie i samodzielne wykonywanie poleceń złożonych z kilku etapów.', 'ćwiczenia praktyczne z instrukcją słowną i obrazkową', 'instrukcje obrazkowe, materiały do zadań'],
      ['Wspólne drugie śniadanie – kultura stołu', ['posilki', 'higiena', 'wspolpraca'], 'Samodzielne i kulturalne spożywanie posiłku, higiena przed jedzeniem, rozmowa przy stole.', 'trening w naturalnej sytuacji, modelowanie', 'zastawa, serwetki, posiłki uczestników'],
      ['Samoocena – podsumowanie tygodnia', ['potrzeby', 'jakosc', 'rozmowa'], 'Ocena własnej pracy i zachowania, wyznaczanie celów na kolejny tydzień.', 'rozmowa, karta samooceny', 'karty samooceny']
    ]),

  // ─────────────────────────── psycholog ───────────────────────────
  W('psycholog', {
    kind: 'specialist', role: 'psycholog', short: 'Psycholog', name: 'Psycholog',
    schedule: SPECIALIST_DAY(...PSY_DAY)
  },
    'Wsparcie psychologiczne uczestników warsztatu: rozwijanie funkcji poznawczych, umiejętności rozpoznawania i regulowania emocji, kompetencji społecznych, motywacji i samostanowienia. Zajęcia grupowe (trening umiejętności społecznych, relaksacja, psychoedukacja, trening poznawczy) oraz praca indywidualna.',
    ['Wspieranie rozwoju i podtrzymywanie sprawności funkcji poznawczych.', 'Rozwijanie umiejętności rozpoznawania, nazywania i regulowania emocji.', 'Kształtowanie umiejętności społecznych, asertywności i konstruktywnego rozwiązywania konfliktów.', 'Wzmacnianie motywacji, poczucia własnej wartości i prawa do samostanowienia (self-adwokatura).', 'Przygotowanie emocjonalne i motywacyjne do podjęcia zatrudnienia.'],
    [
      ['poznawcze', 'Funkcje poznawcze', [['uwaga', 'Koncentracja i podzielność uwagi'], ['pamiec', 'Zapamiętywanie i odtwarzanie informacji'], ['myslenie', 'Logiczne myślenie i rozwiązywanie problemów'], ['orientacja', 'Orientacja w czasie, miejscu i sytuacji']], { ipr: 'I', zat: 'a' }],
      ['emocje', 'Funkcjonowanie emocjonalne', [['rozpoznawanie', 'Rozpoznawanie i nazywanie emocji własnych i innych osób'], ['regulacja', 'Radzenie sobie z emocjami, stresem i frustracją'], ['samoocena', 'Adekwatna samoocena i poczucie własnej wartości']], { ipr: 'II', zat: 'd' }],
      ['spoleczne', 'Umiejętności społeczne', [['relacje', 'Nawiązywanie i podtrzymywanie relacji'], ['asertywnosc', 'Zachowania asertywne, proszenie o pomoc i odmawianie'], ['konflikty', 'Rozwiązywanie konfliktów bez agresji'], ['empatia', 'Empatia i uwzględnianie potrzeb innych']], { ipr: 'II', zat: 'b' }],
      ['motywacja', 'Motywacja i samostanowienie', [['zaangazowanie', 'Motywacja do udziału w zajęciach i pracy'], ['decyzje', 'Podejmowanie decyzji i dokonywanie wyborów'], ['odpowiedzialnosc', 'Odpowiedzialność za własne działania'], ['zmiana', 'Radzenie sobie ze zmianą i nowymi sytuacjami']], { ipr: 'III', zat: 'd' }]
    ],
    [
      ['Trening umiejętności społecznych – rozpoznawanie emocji', ['rozpoznawanie', 'relacje', 'empatia'], 'Rozpoznawanie emocji po mimice, gestach i sytuacji; nazywanie własnych uczuć.', 'trening umiejętności społecznych, karty emocji, scenki, omówienie w kręgu', 'karty emocji, zdjęcia, lustro'],
      ['Trening umiejętności społecznych – asertywna odmowa i prośba o pomoc', ['asertywnosc', 'relacje'], 'Ćwiczenie asertywnego wyrażania odmowy, próśb i własnego zdania.', 'odgrywanie ról, modelowanie, informacja zwrotna', 'karty sytuacji, nagrania wideo'],
      ['Rozwiązywanie konfliktów – scenki i analiza sytuacji', ['konflikty', 'empatia', 'myslenie'], 'Poznawanie sposobów rozwiązywania sporów bez agresji i szukanie kompromisu.', 'drama, analiza przypadków, burza mózgów', 'historyjki obrazkowe, karty sytuacji'],
      ['Trening relaksacyjny – oddech, Jacobson, wizualizacja', ['regulacja'], 'Poznanie i ćwiczenie technik obniżania napięcia i stresu.', 'trening relaksacyjny Jacobsona, ćwiczenia oddechowe, wizualizacja', 'maty, muzyka relaksacyjna'],
      ['Trening poznawczy – uwaga i pamięć', ['uwaga', 'pamiec'], 'Usprawnianie koncentracji, podzielności uwagi i pamięci.', 'ćwiczenia z kartami pracy, gry pamięciowe, programy komputerowe', 'karty pracy, gry memory, komputer'],
      ['Łamigłówki i historyjki – logiczne myślenie', ['myslenie', 'uwaga'], 'Rozwijanie myślenia przyczynowo-skutkowego i rozwiązywania problemów.', 'zagadki, układanie historyjek obrazkowych, łamigłówki', 'historyjki obrazkowe, łamigłówki, układanki'],
      ['Orientacja w rzeczywistości – kalendarz i wydarzenia', ['orientacja', 'pamiec'], 'Utrwalanie orientacji w czasie, miejscu i bieżących wydarzeniach.', 'rozmowa kierowana, praca z kalendarzem, przegląd wiadomości', 'kalendarz, gazety, plan tygodnia'],
      ['Psychoedukacja – stres i sposoby radzenia sobie', ['regulacja', 'zmiana'], 'Poznanie źródeł stresu i bezpiecznych sposobów radzenia sobie z nim.', 'mini-wykład, rozmowa, praca w małych grupach', 'plansze, karty pracy'],
      ['Moje mocne strony – budowanie poczucia własnej wartości', ['samoocena', 'zaangazowanie'], 'Dostrzeganie własnych zasobów i sukcesów, wzmacnianie pozytywnego obrazu siebie.', 'ćwiczenia indywidualne, rozmowa w kręgu, portfolio sukcesów', 'karty pracy, zdjęcia prac uczestników'],
      ['Trening podejmowania decyzji – wybory, plusy i minusy', ['decyzje', 'odpowiedzialnosc', 'myslenie'], 'Ćwiczenie dokonywania wyborów i przewidywania ich konsekwencji.', 'analiza sytuacji, metoda „za i przeciw”, rozmowa', 'karty decyzji, tablica'],
      ['Grupa wsparcia – rozmowa o trudnościach i sukcesach', ['relacje', 'empatia', 'samoocena'], 'Dzielenie się doświadczeniami, udzielanie i przyjmowanie wsparcia.', 'krąg rozmowy, zasady grupy, wsparcie rówieśnicze', 'kontrakt grupy'],
      ['Moje cele – wyznaczanie celów i samoocena postępów (self-adwokatura)', ['zaangazowanie', 'decyzje', 'odpowiedzialnosc'], 'Udział uczestnika w planowaniu własnej rehabilitacji i ocenie postępów IPR.', 'rozmowa indywidualna i grupowa, karta celów, samoocena', 'karty celów, uproszczony IPR'],
      ['Nowa sytuacja – przygotowanie do zmian (praktyka, rozmowa o pracę)', ['zmiana', 'regulacja', 'asertywnosc'], 'Oswajanie z nowymi sytuacjami i obniżanie lęku przed zmianą.', 'symulacja, odgrywanie ról, wizualizacja', 'scenariusze sytuacji, rekwizyty'],
      ['Emocje w kolorach i dźwiękach – elementy arteterapii', ['rozpoznawanie', 'regulacja'], 'Wyrażanie emocji za pomocą plastyki i muzyki.', 'arteterapia, muzykoterapia, rozmowa o pracach', 'farby, papier, instrumenty, nagrania']
    ]),

  // ─────────────────────────── logopeda ───────────────────────────
  W('logopeda', {
    kind: 'specialist', role: 'logopeda', short: 'Logopeda', name: 'Logopeda',
    schedule: SPECIALIST_DAY(...LOG_DAY)
  },
    'Terapia logopedyczna uczestników warsztatu: rozwijanie rozumienia i nadawania mowy, usprawnianie aparatu artykulacyjnego, oddechu i fonacji, komunikacja funkcjonalna w codziennych sytuacjach oraz komunikacja wspomagająca i alternatywna (AAC).',
    ['Usprawnianie sprawności aparatu mowy, oddechu i fonacji.', 'Rozwijanie rozumienia mowy i słownika biernego oraz czynnego.', 'Doskonalenie budowania wypowiedzi i prowadzenia dialogu.', 'Wprowadzanie i utrwalanie komunikacji wspomagającej i alternatywnej (AAC).', 'Rozwijanie komunikacji funkcjonalnej potrzebnej w życiu codziennym i w pracy.'],
    [
      ['rozumienie', 'Rozumienie mowy', [['polecenia', 'Rozumienie poleceń prostych i złożonych'], ['pytania', 'Rozumienie pytań i dłuższych wypowiedzi'], ['pojecia', 'Rozumienie pojęć (słownik bierny)'], ['sluch', 'Słuch fonemowy i percepcja słuchowa']], { ipr: 'II' }],
      ['nadawanie', 'Nadawanie mowy', [['slownik', 'Słownik czynny – nazywanie przedmiotów, czynności i cech'], ['zdania', 'Budowanie zdań i wypowiedzi'], ['opowiadanie', 'Opowiadanie i relacjonowanie wydarzeń']], { ipr: 'II' }],
      ['artykulacja', 'Artykulacja i sprawność aparatu mowy', [['oddech', 'Oddychanie i fonacja (siła i barwa głosu)'], ['motoryka', 'Sprawność narządów artykulacyjnych'], ['wymowa', 'Wymowa głosek i wyrazistość mowy'], ['prozodia', 'Tempo, rytm i płynność mowy']], { ipr: 'II', zat: 'a' }],
      ['komunikacja', 'Komunikacja funkcjonalna', [['dialog', 'Prowadzenie dialogu i przestrzeganie zasad rozmowy'], ['aac', 'Korzystanie z komunikacji wspomagającej (gesty, symbole, tablice, komunikatory)'], ['sytuacje', 'Komunikacja w sytuacjach społecznych (sklep, urząd, telefon)']], { ipr: 'II', zat: 'b' }],
      ['czytanie', 'Czytanie i pisanie funkcjonalne', [['napisy', 'Czytanie globalne i ze zrozumieniem (napisy, instrukcje)'], ['pisanie', 'Pisanie funkcjonalne (podpis, dane osobowe, lista zakupów)']], { ipr: 'I', zat: 'c' }]
    ],
    [
      ['Ćwiczenia oddechowe i fonacyjne', ['oddech', 'prozodia'], 'Wydłużanie fazy wydechowej, kontrola siły i barwy głosu.', 'ćwiczenia oddechowe z rekwizytami, śpiew samogłosek, zabawy dźwiękonaśladowcze', 'piórka, słomki, wiatraczki, piłeczki'],
      ['Gimnastyka narządów artykulacyjnych przed lustrem', ['motoryka', 'wymowa'], 'Usprawnianie ruchomości warg, języka i podniebienia.', 'ćwiczenia artykulacyjne naśladowcze, praca przed lustrem', 'lustra, szpatułki, karty ćwiczeń'],
      ['Słuch fonemowy – rozpoznawanie dźwięków i różnicowanie głosek', ['sluch', 'wymowa'], 'Rozwijanie percepcji słuchowej i różnicowanie głosek podobnych.', 'zabawy słuchowe, pary wyrazów, nagrania', 'nagrania dźwięków, obrazki, instrumenty'],
      ['Utrwalanie poprawnej wymowy w wyrazach i zdaniach', ['wymowa', 'zdania'], 'Przenoszenie poprawnej artykulacji do mowy spontanicznej.', 'powtarzanie, gry obrazkowe, czytanie z logopedą', 'karty obrazkowe, gry logopedyczne'],
      ['Słownik tematyczny – zakupy, kuchnia, praca', ['slownik', 'pojecia'], 'Poszerzanie słownika biernego i czynnego w zakresie codziennych tematów.', 'nazywanie, kategoryzowanie, gry słowne', 'przedmioty codziennego użytku, ilustracje, gazetki'],
      ['Wykonywanie poleceń słownych – zabawy zadaniowe', ['polecenia', 'pytania'], 'Rozumienie i wykonywanie poleceń o rosnącej złożoności.', 'zabawy ruchowe i stolikowe z instrukcją słowną', 'przedmioty, karty poleceń'],
      ['Historyjki obrazkowe – układanie i opowiadanie', ['opowiadanie', 'zdania', 'pytania'], 'Budowanie spójnej wypowiedzi i odpowiadanie na pytania do historyjki.', 'praca z historyjką obrazkową, pytania pomocnicze', 'historyjki obrazkowe, zdjęcia z zajęć'],
      ['Scenki dialogowe – w sklepie, u lekarza, w urzędzie', ['dialog', 'sytuacje', 'slownik'], 'Ćwiczenie prowadzenia rozmowy w typowych sytuacjach społecznych.', 'odgrywanie ról, modelowanie wypowiedzi', 'rekwizyty, karty ról'],
      ['Rozmowa telefoniczna – zamówienie, umówienie wizyty', ['sytuacje', 'dialog'], 'Przygotowanie i przeprowadzenie krótkiej rozmowy telefonicznej.', 'symulacja rozmowy, scenariusz rozmowy, nagranie i omówienie', 'telefony, scenariusze rozmów'],
      ['Komunikacja wspomagająca – tablice i symbole, komunikatory', ['aac', 'polecenia'], 'Korzystanie z symboli, tablic i komunikatorów do wyrażania potrzeb i wyborów.', 'nauka symboli, modelowanie na tablicy, komunikacja w naturalnych sytuacjach', 'tablice komunikacyjne, symbole PCS, komunikatory'],
      ['Czytanie globalne – napisy informacyjne, etykiety, instrukcje', ['napisy', 'pojecia'], 'Rozpoznawanie i rozumienie napisów potrzebnych w codziennym życiu.', 'czytanie globalne, dopasowywanie napisów do obrazków, spacer informacyjny', 'karty wyrazowe, etykiety, zdjęcia znaków'],
      ['Pisanie funkcjonalne – formularz, lista zakupów', ['pisanie', 'napisy'], 'Wypełnianie prostych formularzy i pisanie krótkich notatek.', 'ćwiczenia praktyczne, wzory dokumentów', 'formularze, kartki, długopisy'],
      ['Rytm i tempo mowy – wierszyki, rymowanki, śpiew', ['prozodia', 'oddech'], 'Kształtowanie płynności, rytmu i melodii mowy.', 'recytacja, śpiew, wystukiwanie rytmu', 'teksty piosenek i wierszy, instrumenty perkusyjne'],
      ['Gry językowe – kalambury, zagadki, skojarzenia', ['slownik', 'zdania', 'sluch'], 'Rozwijanie słownika i sprawności językowej w zabawie.', 'gry i zabawy grupowe', 'karty do kalamburów, gry słowne']
    ]),

  // ─────────────────────────── pracownia multimedialna i aktywizacji zawodowej ───────────────────────────
  W('multimedialna', { kind: 'workshop', role: 'terapeuta zajęciowy', short: 'Multimedialna', name: 'Pracownia multimedialna i aktywizacji zawodowej' },
    'Rozwijanie umiejętności obsługi komputera, smartfona i urządzeń biurowych, tworzenia dokumentów i multimediów, bezpiecznego korzystania z internetu oraz przygotowanie do wejścia na rynek pracy: poznawanie zawodów i własnych predyspozycji, dokumenty aplikacyjne, rozmowa kwalifikacyjna, praktyki i stanowiska próbne.',
    ['Nauka samodzielnej obsługi komputera, smartfona i urządzeń biurowych.', 'Rozwijanie umiejętności tworzenia dokumentów, grafiki i materiałów multimedialnych.', 'Bezpieczne korzystanie z internetu i komunikacji elektronicznej.', 'Przygotowanie do podjęcia zatrudnienia: poznawanie zawodów, dokumenty aplikacyjne, rozmowa kwalifikacyjna.', 'Kształtowanie postaw pracowniczych i umiejętności pracy w zespole.'],
    [
      ['obsluga', 'Obsługa komputera i urządzeń', [['start', 'Uruchamianie, logowanie i zamykanie systemu'], ['mysz', 'Posługiwanie się myszą i klawiaturą'], ['pliki', 'Zapisywanie, odnajdywanie i porządkowanie plików'], ['smartfon', 'Obsługa smartfona i aplikacji'], ['biuro', 'Obsługa drukarki, skanera i kserokopiarki']], { ipr: 'III', zat: 'c' }],
      ['dokumenty', 'Tworzenie dokumentów', [['pisanie', 'Pisanie i poprawianie tekstu'], ['formatowanie', 'Formatowanie tekstu i wstawianie obrazów'], ['tabele', 'Proste tabele i zestawienia']], { ipr: 'III', zat: 'c' }],
      ['siec', 'Internet i komunikacja', [['wyszukiwanie', 'Wyszukiwanie informacji w internecie'], ['poczta', 'Korzystanie z poczty e-mail i komunikatorów'], ['bezpieczenstwo', 'Bezpieczeństwo w sieci i ochrona danych'], ['eurzad', 'Załatwianie spraw przez internet (e-usługi)']], { ipr: 'I' }],
      ['multimedia', 'Grafika i multimedia', [['grafika', 'Tworzenie prostych grafik'], ['zdjecia', 'Fotografowanie i obróbka zdjęć'], ['film', 'Nagrywanie i montaż krótkich filmów'], ['prezentacje', 'Przygotowywanie prezentacji']], { ipr: 'III', zat: 'c' }],
      ['zawod', 'Aktywizacja zawodowa', [['zawody', 'Znajomość zawodów i własnych predyspozycji'], ['cv', 'Przygotowanie CV i listu motywacyjnego'], ['oferty', 'Wyszukiwanie ofert pracy i instytucji rynku pracy'], ['rozmowa', 'Przygotowanie do rozmowy kwalifikacyjnej'], ['prawa', 'Znajomość praw i obowiązków pracownika']], { ipr: 'III', zat: 'c' }],
      ['postawy', 'Postawy pracownicze', [['instrukcja', 'Wykonywanie zadań według instrukcji i w wyznaczonym czasie'], ['zespol', 'Współpraca w zespole przy wspólnym zadaniu'], ['praktyka', 'Praca na stanowisku próbnym lub w czasie praktyki']], { ipr: 'III', zat: 'b' }]
    ],
    [
      ['Ćwiczenia z myszą i klawiaturą – gry edukacyjne', ['mysz', 'start'], 'Usprawnianie precyzji ruchów i znajomości klawiatury.', 'ćwiczenia praktyczne przy komputerze', 'komputery, programy edukacyjne'],
      ['Pisanie listu lub ogłoszenia w edytorze tekstu', ['pisanie', 'formatowanie', 'pliki'], 'Tworzenie, formatowanie i zapisywanie krótkiego dokumentu.', 'pokaz, instruktaż, praca indywidualna', 'edytor tekstu'],
      ['Projekt zaproszenia lub plakatu z grafiką i wydruk', ['formatowanie', 'grafika', 'biuro'], 'Wstawianie obrazów, formatowanie i drukowanie.', 'pokaz, praca indywidualna', 'edytor tekstu, program graficzny, drukarka'],
      ['Tabela – lista zakupów, grafik dyżurów, budżet', ['tabele', 'pisanie'], 'Tworzenie prostych tabel i zestawień potrzebnych na co dzień.', 'pokaz, ćwiczenia praktyczne', 'arkusz kalkulacyjny lub edytor tekstu'],
      ['Wyszukiwanie informacji – rozkład jazdy, pogoda, przepisy', ['wyszukiwanie'], 'Formułowanie zapytań i ocena znalezionych informacji.', 'ćwiczenia praktyczne, praca w parach', 'komputery z dostępem do internetu'],
      ['Poczta e-mail – wiadomość z załącznikiem', ['poczta', 'pliki'], 'Pisanie, wysyłanie i odbieranie wiadomości.', 'pokaz, ćwiczenia praktyczne', 'konta pocztowe uczestników'],
      ['Bezpieczeństwo w sieci – hasła, oszustwa, prywatność', ['bezpieczenstwo'], 'Rozpoznawanie zagrożeń i zasady bezpiecznego korzystania z internetu.', 'pogadanka, analiza przykładów, quiz', 'prezentacja, przykłady wiadomości'],
      ['E-usługi – profil zaufany, wizyta u lekarza, rozkład jazdy w aplikacji', ['eurzad', 'smartfon', 'bezpieczenstwo'], 'Poznanie sposobów załatwiania spraw przez internet z zachowaniem bezpieczeństwa.', 'pokaz, ćwiczenia praktyczne z pomocą terapeuty', 'komputer, smartfon, strony e-usług'],
      ['Fotografowanie i obróbka zdjęć z zajęć', ['zdjecia', 'pliki'], 'Wykonanie zdjęć, kadrowanie i poprawa jasności.', 'ćwiczenia praktyczne', 'aparat lub smartfon, program do zdjęć'],
      ['Krótki film o warsztacie – nagranie i montaż', ['film', 'zespol', 'zdjecia'], 'Zaplanowanie, nagranie i zmontowanie krótkiego filmu.', 'projekt grupowy, podział ról', 'smartfon lub kamera, program do montażu'],
      ['Prezentacja o pracowni lub wydarzeniu', ['prezentacje', 'zdjecia', 'pisanie'], 'Przygotowanie kilku slajdów z tekstem i zdjęciami.', 'praca w parach, prezentacja na forum grupy', 'program do prezentacji, rzutnik'],
      ['Smartfon na co dzień – kalendarz, budzik, mapy', ['smartfon'], 'Korzystanie z podstawowych funkcji telefonu w codziennym życiu.', 'pokaz, ćwiczenia praktyczne', 'smartfony uczestników'],
      ['Moje predyspozycje zawodowe – zainteresowania i karty zawodów', ['zawody'], 'Poznawanie zawodów i określenie własnych mocnych stron i zainteresowań.', 'kwestionariusz zainteresowań, karty zawodów, rozmowa', 'karty zawodów, filmy o zawodach'],
      ['Piszemy CV i list motywacyjny', ['cv', 'pisanie', 'formatowanie'], 'Przygotowanie własnego CV z pomocą terapeuty.', 'praca indywidualna, wzory dokumentów', 'edytor tekstu, wzory CV'],
      ['Szukamy pracy – portale z ofertami, urząd pracy, ZAZ', ['oferty', 'wyszukiwanie'], 'Poznanie źródeł ofert pracy i instytucji wspierających zatrudnienie.', 'ćwiczenia praktyczne, wizyta w urzędzie pracy', 'portale z ofertami, ulotki instytucji'],
      ['Symulacja rozmowy kwalifikacyjnej – nagranie i omówienie', ['rozmowa', 'zawody'], 'Przygotowanie do rozmowy z pracodawcą: autoprezentacja, pytania i odpowiedzi.', 'odgrywanie ról, nagranie wideo, informacja zwrotna', 'kamera, lista pytań'],
      ['Prawa i obowiązki pracownika – umowa, wynagrodzenie, BHP', ['prawa', 'instrukcja'], 'Poznanie podstawowych praw i obowiązków pracownika.', 'pogadanka, analiza przykładowej umowy, quiz', 'wzór umowy, plansze'],
      ['Wizyta u pracodawcy lub w zakładzie aktywności zawodowej', ['zawody', 'praktyka', 'oferty'], 'Poznanie realnego środowiska pracy i wymagań stanowiska.', 'wycieczka zawodoznawcza, rozmowa z pracownikami', 'lista pytań, karta obserwacji'],
      ['Stanowisko próbne – prace biurowe (kserowanie, skanowanie, segregowanie)', ['biuro', 'instrukcja', 'praktyka'], 'Wykonywanie powtarzalnych zadań biurowych według instrukcji i w wyznaczonym czasie.', 'trening stanowiskowy, instrukcja krok po kroku', 'kserokopiarka, skaner, segregatory'],
      ['Gazetka warsztatu – praca zespołowa', ['zespol', 'pisanie', 'zdjecia'], 'Wspólne przygotowanie numeru gazetki z podziałem zadań.', 'projekt zespołowy, podział ról', 'edytor tekstu, zdjęcia, drukarka']
    ]),

  // ─────────────────────────── pracownia gospodarstwa domowego ───────────────────────────
  W('gospodarstwo', { kind: 'workshop', role: 'terapeuta zajęciowy', short: 'Gospodarstwo domowe', name: 'Pracownia gospodarstwa domowego' },
    'Kształtowanie umiejętności niezbędnych do samodzielnego prowadzenia gospodarstwa domowego: przygotowywania posiłków, obsługi sprzętu AGD, utrzymania porządku, dbania o odzież, planowania wydatków, robienia zakupów i nakrywania do stołu.',
    ['Rozwijanie samodzielności w przygotowywaniu prostych posiłków.', 'Nauka bezpiecznej obsługi sprzętu gospodarstwa domowego.', 'Utrwalanie nawyków utrzymywania porządku i higieny w kuchni i mieszkaniu.', 'Kształtowanie umiejętności planowania posiłków, wydatków i robienia zakupów.'],
    [
      ['posilki', 'Przygotowywanie posiłków', [['mycie', 'Mycie i obieranie warzyw i owoców'], ['krojenie', 'Krojenie i posługiwanie się nożem'], ['zimne', 'Przygotowywanie potraw na zimno'], ['cieple', 'Przygotowywanie potraw na ciepło'], ['przepis', 'Korzystanie z przepisu i odmierzanie składników']], { ipr: 'I', zat: 'a' }],
      ['agd', 'Obsługa sprzętu AGD', [['czajnik', 'Obsługa czajnika elektrycznego'], ['kuchenka', 'Obsługa kuchenki i piekarnika'], ['robot', 'Obsługa robota kuchennego, miksera i blendera'], ['pralka', 'Obsługa pralki i zmywarki']], { ipr: 'I' }],
      ['porzadek', 'Porządek i higiena', [['zmywanie', 'Zmywanie i wycieranie naczyń'], ['sprzatanie', 'Sprzątanie stanowiska pracy i kuchni'], ['segregacja', 'Segregacja odpadów'], ['pranie', 'Pranie, prasowanie i składanie tekstyliów']], { ipr: 'I' }],
      ['zakupy', 'Planowanie, zakupy i stół', [['planowanie', 'Planowanie posiłku i sporządzanie listy zakupów'], ['sklep', 'Robienie zakupów i płacenie'], ['budzet', 'Planowanie wydatków w ramach budżetu'], ['stol', 'Nakrywanie do stołu i obsługa gości']], { ipr: 'I', zat: 'c' }]
    ],
    [
      ['Przygotowanie kanapek i sałatki warzywnej', ['mycie', 'krojenie', 'zimne'], 'Doskonalenie samodzielnego przygotowania prostego posiłku na zimno.', PRAKTYKA, 'pieczywo, warzywa, deski, noże, miski'],
      ['Gotowanie zupy jarzynowej', ['mycie', 'krojenie', 'cieple', 'kuchenka'], 'Przygotowanie zupy według przepisu z zachowaniem kolejności czynności i zasad bezpieczeństwa.', PRAKTYKA, 'warzywa, garnek, kuchenka, przepis obrazkowy', [1, 2, 3, 9, 10, 11, 12]],
      ['Pieczenie kruchych ciasteczek', ['kuchenka', 'robot', 'przepis'], 'Odmierzanie składników, przygotowanie ciasta i bezpieczna obsługa piekarnika.', PRAKTYKA, 'mąka, masło, cukier, mikser, foremki, piekarnik'],
      ['Przygotowanie herbaty i kawy dla grupy', ['czajnik', 'stol'], 'Bezpieczne posługiwanie się czajnikiem i podawanie napojów.', PRAKTYKA, 'czajnik, kubki, herbata, kawa, taca'],
      ['Planowanie jadłospisu i listy zakupów', ['planowanie', 'przepis'], 'Planowanie posiłków na kolejne zajęcia i sporządzanie listy potrzebnych produktów.', 'rozmowa kierowana, praca z przepisem i gazetką', 'przepisy, gazetki reklamowe, kartki'],
      ['Zakupy produktów do zajęć w sklepie', ['sklep', 'planowanie', 'budzet'], 'Robienie zakupów według listy, płacenie i sprawdzanie reszty.', 'trening w naturalnym środowisku', 'lista zakupów, portfel, torba'],
      ['Budżet tygodnia – ile wydajemy na jedzenie', ['budzet', 'planowanie'], 'Porównywanie cen i planowanie wydatków w ramach określonej kwoty.', 'ćwiczenia praktyczne, symulacja, praca z gazetkami', 'gazetki, kalkulatory, karty budżetu'],
      ['Nakrywanie do stołu i przyjmowanie gości', ['stol'], 'Estetyczne nakrywanie do stołu i zasady savoir-vivre przy posiłku.', PRAKTYKA, 'zastawa, sztućce, serwetki, obrus'],
      ['Zmywanie naczyń i porządkowanie kuchni', ['zmywanie', 'sprzatanie', 'pralka'], 'Utrwalanie nawyku sprzątania po posiłku, obsługa zmywarki.', PRAKTYKA, 'płyn do naczyń, gąbki, ściereczki, zmywarka'],
      ['Pranie i prasowanie fartuchów oraz ściereczek', ['pralka', 'pranie'], 'Sortowanie, pranie w pralce, prasowanie i składanie tekstyliów.', PRAKTYKA, 'pralka, proszek, żelazko, deska do prasowania'],
      ['Segregacja odpadów kuchennych', ['segregacja', 'sprzatanie'], 'Rozpoznawanie rodzajów odpadów i prawidłowe ich segregowanie.', 'pogadanka, ćwiczenia praktyczne', 'pojemniki do segregacji, plansze'],
      ['Koktajle owocowe z blendera', ['mycie', 'krojenie', 'robot'], 'Bezpieczna obsługa blendera i przygotowanie zdrowego napoju.', PRAKTYKA, 'owoce, jogurt, blender, kubki', [5, 6, 7, 8, 9]],
      ['Przetwory – dżem, kompot lub kiszone ogórki', ['mycie', 'krojenie', 'cieple'], 'Przygotowanie prostych przetworów i bezpieczne posługiwanie się gorącymi naczyniami.', PRAKTYKA, 'owoce lub ogórki, słoiki, przyprawy, garnek', [7, 8, 9]],
      ['Pierniki i potrawy wigilijne', ['przepis', 'kuchenka', 'stol'], 'Przygotowanie tradycyjnych świątecznych wypieków i potraw.', PRAKTYKA, 'składniki według przepisu, foremki, piekarnik', [12]],
      ['Wielkanocne przysmaki – pisanki, sałatka, babka', ['zimne', 'przepis', 'stol'], 'Przygotowanie świątecznych potraw i dekoracja stołu.', PRAKTYKA, 'jajka, warzywa, składniki na babkę', [3, 4]],
      ['Sprzątanie pomieszczeń – odkurzanie, mycie podłóg i okien', ['sprzatanie', 'segregacja'], 'Planowanie i wykonanie prac porządkowych w wyznaczonym pomieszczeniu.', PRAKTYKA, 'odkurzacz, mop, środki czystości, rękawice']
    ]),

  // ─────────────────────────── pracownia artystyczno-integracyjna ───────────────────────────
  W('artystyczna', { kind: 'workshop', role: 'terapeuta zajęciowy', short: 'Artystyczno-integracyjna', name: 'Pracownia artystyczno-integracyjna' },
    'Rozwijanie zdolności manualnych, wyobraźni i wrażliwości estetycznej poprzez techniki plastyczne i rękodzielnicze, a także muzykę, ruch i teatr. Pracownia przygotowuje wystawy, kiermasze, przedstawienia i wydarzenia integracyjne ze środowiskiem lokalnym.',
    ['Usprawnianie motoryki małej i koordynacji wzrokowo-ruchowej.', 'Poznawanie i doskonalenie technik plastycznych i rękodzielniczych.', 'Rozwijanie ekspresji twórczej przez muzykę, ruch i teatr.', 'Integracja ze środowiskiem lokalnym: wystawy, kiermasze, występy, udział w kulturze.', 'Kształtowanie dbałości o stanowisko pracy, materiały i staranność wykonania.'],
    [
      ['plastyka', 'Techniki plastyczne', [['rysunek', 'Rysowanie ołówkiem, kredkami i pastelami'], ['farby', 'Malowanie farbami (plakatowe, akwarele, akryle)'], ['wycinanie', 'Wycinanie, wydzieranie i klejenie'], ['masa', 'Formowanie z masy solnej, papierowej i gliny']], { ipr: 'III', zat: 'a' }],
      ['rekodzielo', 'Rękodzieło i dekoracje', [['decoupage', 'Decoupage i zdobienie przedmiotów'], ['drobne', 'Rękodzieło (filc, makrama, biżuteria, szycie ręczne)'], ['dekoracje', 'Wykonywanie dekoracji okolicznościowych']], { ipr: 'III', zat: 'a' }],
      ['muzyka', 'Muzyka, ruch i teatr', [['rytm', 'Poczucie rytmu i gra na prostych instrumentach'], ['spiew', 'Śpiew i udział w zajęciach muzycznych'], ['ruch', 'Ruch przy muzyce i taniec'], ['drama', 'Udział w dramie i przedstawieniach']], { ipr: 'II', zat: 'd' }],
      ['integracja', 'Integracja i aktywność społeczna', [['wystawy', 'Przygotowanie wystaw, kiermaszy i wydarzeń'], ['wystapienia', 'Prezentowanie swoich prac i występy przed publicznością'], ['projekt', 'Współpraca przy wspólnym projekcie'], ['kultura', 'Udział w życiu kulturalnym (kino, teatr, muzeum, koncert)']], { ipr: 'II', zat: 'b' }],
      ['organizacja', 'Organizacja i jakość pracy', [['stanowisko', 'Przygotowanie i porządkowanie stanowiska pracy'], ['estetyka', 'Estetyka, staranność i doprowadzanie pracy do końca']], { ipr: 'III', zat: 'c' }]
    ],
    [
      ['Martwa natura – rysunek pastelami', ['rysunek', 'estetyka'], 'Obserwacja i przedstawienie kształtów, dobór barw.', 'pokaz, ćwiczenia praktyczne, praca indywidualna', 'pastele, kartony, kompozycja z owoców'],
      ['Pejzaż akwarelą lub akrylami', ['farby', 'estetyka'], 'Poznanie technik malarskich i mieszania barw.', PRAKTYKA, 'farby, pędzle, papier, płótna'],
      ['Wydzieranka i kolaż', ['wycinanie', 'estetyka'], 'Usprawnianie precyzji ruchów dłoni, komponowanie obrazu z elementów.', PRAKTYKA, 'kolorowy papier, gazety, klej, karton'],
      ['Figurki i ozdoby z masy solnej lub gliny', ['masa', 'estetyka'], 'Formowanie prostych kształtów i ich malowanie po wyschnięciu.', PRAKTYKA, 'masa solna lub glina, foremki, farby'],
      ['Decoupage na drewnie, szkle lub doniczce', ['decoupage', 'estetyka', 'stanowisko'], 'Poznanie etapów techniki decoupage.', PRAKTYKA, 'przedmioty do zdobienia, serwetki, klej, lakier, pędzle'],
      ['Biżuteria i drobne rękodzieło – koraliki, filc, makrama', ['drobne', 'estetyka'], 'Wykonanie drobnych przedmiotów użytkowych i ozdobnych.', PRAKTYKA, 'koraliki, żyłka, filc, sznurek'],
      ['Dekoracje okolicznościowe do sali i na wydarzenie', ['dekoracje', 'wycinanie', 'projekt'], 'Wspólne wykonanie dekoracji związanych z porą roku lub świętem.', 'praca w grupie, ćwiczenia praktyczne', 'papier, bibuła, klej, nożyczki, materiały naturalne'],
      ['Kartki okolicznościowe', ['dekoracje', 'wycinanie', 'estetyka'], 'Projektowanie i wykonanie estetycznej kartki.', PRAKTYKA, 'karton, ozdoby, wstążki, klej'],
      ['Ozdoby bożonarodzeniowe na kiermasz', ['dekoracje', 'drobne', 'wystawy'], 'Wykonanie ozdób choinkowych i stroików na kiermasz świąteczny.', PRAKTYKA, 'bombki, filc, materiały naturalne, klej na gorąco', [11, 12]],
      ['Pisanki i ozdoby wielkanocne', ['dekoracje', 'farby', 'drobne'], 'Zdobienie jaj różnymi technikami i wykonanie stroików.', PRAKTYKA, 'jajka, farby, wosk, wstążki', [3, 4]],
      ['Zajęcia rytmiczne – instrumenty perkusyjne', ['rytm', 'ruch'], 'Rozwijanie poczucia rytmu i współdziałania w grupie muzycznej.', 'muzykoterapia, gra zespołowa, naśladowanie rytmu', 'bębenki, grzechotki, dzwonki'],
      ['Wspólne śpiewanie i karaoke', ['spiew', 'wystapienia'], 'Rozwijanie ekspresji głosowej i odwagi występowania.', 'śpiew zespołowy i solowy', 'nagłośnienie, teksty piosenek'],
      ['Taniec i ruch przy muzyce', ['ruch', 'rytm'], 'Rozwijanie koordynacji ruchowej i ekspresji przez taniec.', 'choreoterapia, zabawy ruchowe, układy taneczne', 'muzyka, chusty, wstążki'],
      ['Próby przedstawienia – drama i teatr', ['drama', 'wystapienia', 'projekt'], 'Przygotowanie scenki lub przedstawienia na uroczystość.', 'drama, praca nad rolą, próby', 'scenariusz, kostiumy, rekwizyty'],
      ['Przygotowanie wystawy prac lub kiermaszu', ['wystawy', 'projekt', 'estetyka'], 'Wybór prac, aranżacja ekspozycji, przygotowanie podpisów i cen.', 'projekt grupowy, podział ról', 'prace uczestników, sztalugi, podpisy'],
      ['Wyjście do kina, teatru, muzeum lub na koncert', ['kultura', 'wystapienia'], 'Udział w życiu kulturalnym i właściwe zachowanie w miejscach kultury.', 'wyjście integracyjne, rozmowa po wydarzeniu', 'bilety, program'],
      ['Spotkanie integracyjne ze szkołą lub stowarzyszeniem', ['projekt', 'wystapienia', 'kultura'], 'Wspólne działanie z osobami z otoczenia warsztatu.', 'warsztaty integracyjne, wspólna praca twórcza', 'materiały plastyczne, program spotkania'],
      ['Porządkowanie pracowni i konserwacja przyborów', ['stanowisko', 'estetyka'], 'Utrwalanie nawyku dbałości o narzędzia i porządek.', 'instruktaż, ćwiczenia praktyczne', 'pojemniki, ściereczki, woda']
    ]),

  // ─────────────────────────── pracownia ogrodniczo-florystyczna ───────────────────────────
  W('ogrodnicza', { kind: 'workshop', role: 'terapeuta zajęciowy', short: 'Ogrodniczo-florystyczna', name: 'Pracownia ogrodniczo-florystyczna' },
    'Nauka uprawy i pielęgnacji roślin, prac porządkowych w ogrodzie i na terenie warsztatu oraz florystyki: kompozycji z kwiatów ciętych i suszonych, stroików, wieńców i dekoracji sezonowych, z wykorzystaniem cykliczności pór roku. Wyroby trafiają na kiermasze i do dekoracji warsztatu.',
    ['Poznawanie zasad uprawy i pielęgnacji roślin w rytmie pór roku.', 'Nauka bezpiecznej obsługi narzędzi ogrodniczych i florystycznych.', 'Rozwijanie umiejętności florystycznych i wrażliwości estetycznej.', 'Kształtowanie odpowiedzialności za powierzone zadania i przygotowanie do pracy w zieleni.'],
    [
      ['uprawa', 'Uprawa roślin', [['wysiew', 'Wysiew nasion i pikowanie'], ['sadzenie', 'Sadzenie i przesadzanie roślin'], ['podlewanie', 'Podlewanie i nawożenie'], ['zbior', 'Zbiór plonów, ziół i kwiatów']], { ipr: 'III', zat: 'a' }],
      ['pielegnacja', 'Pielęgnacja roślin', [['pielenie', 'Pielenie i spulchnianie gleby'], ['przycinanie', 'Przycinanie roślin'], ['rozpoznawanie', 'Rozpoznawanie roślin, chwastów i szkodników']], { ipr: 'III', zat: 'c' }],
      ['porzadek', 'Prace porządkowe i narzędzia', [['grabienie', 'Grabienie i porządkowanie terenu'], ['kompost', 'Kompostowanie i segregacja odpadów zielonych'], ['narzedzia', 'Obsługa i konserwacja narzędzi ogrodniczych']], { ipr: 'III', zat: 'a' }],
      ['florystyka', 'Florystyka', [['bukiety', 'Wiązanie bukietów i kompozycji z kwiatów ciętych'], ['stroiki', 'Stroiki, wieńce i dekoracje sezonowe'], ['suszenie', 'Suszenie, przechowywanie i kompozycje z suszu'], ['doniczkowe', 'Aranżacje z roślin doniczkowych']], { ipr: 'III', zat: 'c' }],
      ['kiermasz', 'Wyroby i kiermasze', [['prezentacja', 'Przygotowanie i prezentacja wyrobów na kiermaszu'], ['obsluga', 'Obsługa klienta i sprzedaż wyrobów']], { ipr: 'II', zat: 'b' }]
    ],
    [
      ['Wysiew nasion warzyw i kwiatów do skrzynek', ['wysiew', 'podlewanie'], 'Przygotowanie podłoża i prawidłowy wysiew nasion.', PRAKTYKA, 'nasiona, ziemia, skrzynki, konewki', [2, 3, 4]],
      ['Pikowanie i przesadzanie rozsady', ['wysiew', 'sadzenie'], 'Delikatne przesadzanie młodych roślin.', PRAKTYKA, 'rozsada, doniczki, ziemia, pikownik', [3, 4, 5]],
      ['Szczypiorek i rzeżucha na parapecie', ['wysiew', 'podlewanie', 'rozpoznawanie'], 'Uprawa roślin w pomieszczeniu i obserwacja wzrostu.', PRAKTYKA, 'cebulki, nasiona rzeżuchy, pojemniki, ziemia', [1, 2, 3, 11, 12]],
      ['Sadzenie roślin na rabacie i w donicach', ['sadzenie', 'narzedzia', 'podlewanie'], 'Przygotowanie dołków i sadzenie roślin w odstępach.', PRAKTYKA, 'sadzonki, łopatki, konewki, donice', [4, 5, 6, 9]],
      ['Pielęgnacja roślin doniczkowych w warsztacie', ['podlewanie', 'przycinanie', 'rozpoznawanie'], 'Ocena potrzeb roślin, podlewanie i usuwanie suchych liści.', PRAKTYKA, 'rośliny doniczkowe, konewki, nawóz', ALL],
      ['Przesadzanie roślin doniczkowych', ['sadzenie', 'doniczkowe'], 'Dobór doniczki i podłoża, bezpieczne przesadzanie roślin.', PRAKTYKA, 'doniczki, ziemia, keramzyt, rękawice', [2, 3, 4, 9]],
      ['Pielenie i spulchnianie grządek', ['pielenie', 'rozpoznawanie'], 'Odróżnianie chwastów od roślin uprawnych.', PRAKTYKA, 'motyczki, rękawice, wiadra', [5, 6, 7, 8, 9]],
      ['Zbiór warzyw, owoców i ziół', ['zbior', 'rozpoznawanie'], 'Rozpoznawanie dojrzałych plonów i ich ostrożny zbiór.', PRAKTYKA, 'koszyki, nożyczki, sekatory', [6, 7, 8, 9, 10]],
      ['Grabienie liści i porządkowanie terenu', ['grabienie', 'narzedzia'], 'Systematyczne porządkowanie wyznaczonego terenu.', 'praca w grupie', 'grabie, worki, taczka', [3, 4, 10, 11]],
      ['Kompostownik – zakładanie i pielęgnacja', ['kompost', 'grabienie'], 'Poznanie zasad kompostowania i segregacji odpadów zielonych.', 'pogadanka, ćwiczenia praktyczne', 'kompostownik, widły, odpady zielone', [4, 5, 6, 7, 8, 9, 10]],
      ['Przycinanie krzewów i roślin', ['przycinanie', 'narzedzia'], 'Bezpieczne posługiwanie się sekatorem pod nadzorem.', 'pokaz, ćwiczenia praktyczne', 'sekatory, rękawice', [2, 3, 10, 11]],
      ['Bukiet z kwiatów ciętych – Dzień Kobiet, Dzień Matki', ['bukiety', 'rozpoznawanie'], 'Dobór kwiatów i wiązanie bukietu techniką spiralną.', PRAKTYKA, 'kwiaty cięte, zieleń, sznurek, papier florystyczny', [3, 5, 6]],
      ['Kompozycja z roślin sezonowych', ['bukiety', 'suszenie'], 'Wykonanie kompozycji w gąbce florystycznej z materiału sezonowego.', PRAKTYKA, 'rośliny, gąbka florystyczna, wstążki', ALL],
      ['Suszenie ziół i kwiatów', ['suszenie', 'zbior'], 'Zbiór, wiązanie i suszenie roślin.', PRAKTYKA, 'zioła, kwiaty, sznurek, papier', [6, 7, 8, 9]],
      ['Kompozycje i obrazki z suszu', ['suszenie', 'stroiki'], 'Wykorzystanie suszonych roślin w dekoracjach.', PRAKTYKA, 'susz, karton, klej, ramki', [1, 2, 11, 12]],
      ['Wieniec jesienny lub dożynkowy', ['stroiki', 'zbior'], 'Wykonanie wieńca z materiału naturalnego.', PRAKTYKA, 'obręcze, kłosy, jarzębina, liście, drut florystyczny', [8, 9, 10]],
      ['Wiązanki i stroiki na Wszystkich Świętych', ['stroiki', 'bukiety'], 'Wykonanie wiązanki lub stroika nagrobnego.', PRAKTYKA, 'gałązki iglaste, szyszki, gąbka, wstążki', [10]],
      ['Stroiki bożonarodzeniowe i wieńce adwentowe', ['stroiki', 'prezentacja'], 'Wykonanie świątecznych dekoracji na kiermasz.', PRAKTYKA, 'gałązki jodły, szyszki, świece, ozdoby, klej na gorąco', [11, 12]],
      ['Kompozycje wielkanocne – palmy, stroiki', ['stroiki', 'bukiety'], 'Przygotowanie wielkanocnych dekoracji roślinnych.', PRAKTYKA, 'bazie, bukszpan, owies, jajka, koszyczki', [3, 4]],
      ['Aranżacja ogródka w szkle lub na parapecie', ['doniczkowe', 'sadzenie'], 'Zaprojektowanie i wykonanie miniogrodu z sukulentów.', PRAKTYKA, 'słoje, sukulenty, żwirek, ziemia', ALL],
      ['Kiermasz – przygotowanie stoiska i sprzedaż', ['prezentacja', 'obsluga'], 'Aranżacja stoiska, wycena wyrobów i obsługa kupujących.', 'trening w naturalnym środowisku, podział ról', 'wyroby, stoły, cenniki, kasetka', [4, 5, 6, 12]],
      ['Konserwacja narzędzi ogrodniczych', ['narzedzia'], 'Czyszczenie, konserwacja i odkładanie narzędzi na miejsce.', 'ćwiczenia praktyczne', 'szczotki, olej, szmatki', [1, 2, 11, 12]]
    ])
];

// Rola = profil, z którego korzysta użytkownik (domyślni użytkownicy Sheherezady).
const ROLES = [
  { id: 'psycholog', label: 'Psycholog', icon: 'brain', color: '#b4304a', kind: 'specialist', title: 'psycholog', desc: 'Funkcje poznawcze, emocje, umiejętności społeczne, motywacja i samostanowienie. Zajęcia grupowe (TUS, relaksacja, psychoedukacja) i indywidualne.' },
  { id: 'logopeda', label: 'Logopeda', icon: 'speech', color: '#d0662a', kind: 'specialist', title: 'logopeda', desc: 'Rozumienie i nadawanie mowy, artykulacja, oddech i fonacja, komunikacja funkcjonalna i AAC, czytanie i pisanie funkcjonalne.' },
  { id: 'multimedialna', label: 'Multimedialna i aktywizacji zawodowej', icon: 'monitor', color: '#1d6fb2', kind: 'workshop', title: 'terapeuta zajęciowy', desc: 'Komputer, smartfon, dokumenty i multimedia, bezpieczeństwo w sieci; zawody, CV, rozmowa kwalifikacyjna, praktyki i stanowiska próbne.' },
  { id: 'gospodarstwo', label: 'Gospodarstwa domowego', icon: 'pot', color: '#b5871f', kind: 'workshop', title: 'terapeuta zajęciowy', desc: 'Posiłki, sprzęt AGD, porządek i pranie, planowanie wydatków, zakupy i nakrywanie do stołu.' },
  { id: 'artystyczna', label: 'Artystyczno-integracyjna', icon: 'palette', color: '#13898a', kind: 'workshop', title: 'terapeuta zajęciowy', desc: 'Techniki plastyczne i rękodzieło, muzyka, ruch i teatr; wystawy, kiermasze i wydarzenia integracyjne.' },
  { id: 'ogrodnicza', label: 'Ogrodniczo-florystyczna', icon: 'leaf', color: '#2e8b4e', kind: 'workshop', title: 'terapeuta zajęciowy', desc: 'Uprawa i pielęgnacja roślin w rytmie pór roku, prace porządkowe, florystyka: bukiety, stroiki, wieńce, kiermasze.' }
];

module.exports = { OLD_SCHEDULES, WORKSHOPS, ROLES, SPECIALIST_DAY };
