# Sheherezada

Sheherezada to aplikacja desktopowa dla **warsztatów terapii zajęciowej (WTZ)**. Działa na Windows 10/11, Windows 7/8.1 i Linuksie. Wcześniej nazywała się WTZ Helper. Jest siostrą Djina: ma baśniową okładkę – Księżniczkę Sheherezadę z magiczną lampą pod rozgwieżdżonym niebem pustyni, w karminowo-złotych barwach – i prosty ekran kolorowych kafelków, z którego od razu tworzy się gotowy dokument. Obszar roboczy ma motywy znane z Djina: tryb systemowy, jasny albo ciemny i jeden z sześciu kolorów przewodnich.

![Okładka](docs/zrzuty/1-okladka.jpg)

## Dla kogo

Przy pierwszym uruchomieniu wybierasz na dużych kafelkach swoją **rolę**. Ustawia ona profil, z którego powstają dokumenty: bank zajęć do planów, obszary ocen i grupę uczestników. Aplikacja **trzyma się tego wyboru** – nie pokazuje innych ról, pracowni ani ich funkcji. Rolę można zmienić w *Ustawienia → Ogólne → Zmień rolę*.

![Wybór roli](docs/zrzuty/9-wybor-roli.jpg)

Rola decyduje też, **czyje dokumenty widać**. Psycholog widzi tylko swoje plany, oceny i wzory, logopeda – swoje, a terapeuta pracowni – tylko dokumenty swojej pracowni (bez planów i ocen innych pracowni oraz wzorów psychologa). Dziennik ocen, nowe plany i Profile i zajęcia też pokazują tylko własny profil (i wspólne „Umiejętności ogólne”). Kierownik albo rada programowa może włączyć w *Ustawieniach* **widok kierownika** – wtedy widać dokumenty wszystkich ról i zbiór rocznych planów pracowni.

| Rola | Profil (obszary ocen) |
|---|---|
| **Psycholog** | funkcje poznawcze, funkcjonowanie emocjonalne, umiejętności społeczne, motywacja i samostanowienie |
| **Logopeda** | rozumienie i nadawanie mowy, artykulacja i sprawność aparatu mowy, komunikacja funkcjonalna i AAC, czytanie i pisanie funkcjonalne |
| **Pracownia multimedialna i aktywizacji zawodowej** | obsługa komputera i urządzeń, dokumenty, internet, multimedia, aktywizacja zawodowa, postawy pracownicze |
| **Pracownia gospodarstwa domowego** | posiłki, sprzęt AGD, porządek i higiena, planowanie, zakupy i budżet |
| **Pracownia artystyczno-integracyjna** | techniki plastyczne, rękodzieło, muzyka, ruch i teatr, integracja i aktywność społeczna |
| **Pracownia ogrodniczo-florystyczna** | uprawa i pielęgnacja roślin, prace porządkowe, florystyka, wyroby i kiermasze |

Wspólny dla wszystkich uczestników jest profil **Umiejętności ogólne**: samoobsługa, komunikacja, funkcjonowanie społeczne, zaradność i przygotowanie do pracy.

Każdy obszar jest przypisany do działu IPR według Standardów funkcjonowania WTZ (PFRON 2024):

- **I** – samodzielne wykonywanie czynności życia codziennego,
- **II** – umiejętności interpersonalne,
- **III** – umiejętności potrzebne do podjęcia zatrudnienia.

Dodatkowo obszar może mieć podpunkt oceny gotowości do zatrudnienia (a–d). Zajęcia sezonowe mają przypisane miesiące, np. wysiew nasion od lutego do kwietnia, a stroiki w listopadzie i grudniu.

## Pierwsze kroki

1. **Rola** – jeden kafelek.
2. **Uczestnicy** – wrzucasz ich dotychczasowe dokumenty, skany albo zdjęcia (albo wpisujesz dane ręcznie). Dodajesz wszystkich, którzy chodzą na zajęcia.
3. **Grupa miesiąca** (tylko pracownie) – zaznaczasz, kto jest pod Twoją opieką np. w styczniu. Psycholog i logopeda nie mają tego kroku.

Potem otwierają się kafelki.

### Grupa miesiąca

Plany pracy, oceny miesięczne, dziennik i komplet powstają dla osób wybranych na dany miesiąc. Miesiąc zmieniasz strzałkami na ekranie kafelków; po 20. dniu Sheherezada sama proponuje następny. Gdy miesiąc nie ma jeszcze wybranej grupy, podpowiada najbliższy wybrany (albo osoby przypisane do pracowni) i czeka na zatwierdzenie. Dokumenty za dłuższy okres (plan roczny, sprawozdanie) obejmują wszystkie osoby z wybranych miesięcy. Jeśli zmienisz grupę po utworzeniu planu, w planie pojawi się przycisk *Wczytaj grupę miesiąca*.

![Grupa miesiąca](docs/zrzuty/28-grupa-miesiaca.jpg)

### Kafelki

Kafelki są pogrupowane według rodzaju pracy: uczestnicy, plany pracy, oceny, IPR i diagnoza, komplet i wzory, aplikacja. Kolor oznacza grupę. Własne szablony też mają swoje kafelki. **Dostosuj kafelki** pozwala ukryć te, z których nie korzystasz, i w każdej chwili je przywrócić; każda rola ma własny układ.

| | |
|---|---|
| ![Kafelki](docs/zrzuty/2-kafelki.jpg) | ![Dostosuj kafelki](docs/zrzuty/30-dostosuj-kafelki.jpg) |

### Mój wzór czy od podstaw

Kafelek dokumentu najpierw pyta: **Masz gotowy wzór tego dokumentu?**

- **Tak, mam swój wzór** – wrzucasz dokument, który obowiązuje w Twoim WTZ (Word, plik tekstowy, PDF, skan albo zdjęcie, może być wypełniony). Sheherezada zamienia zmienne miejsca na pola, a wygląd zostawia taki, jaki był. Potem od razu wypełnia następny dokument: dane z karty i dziennika wpisują się same, a resztę podpowiada wrzucony dokument tej osoby (z oznaczeniem „sprawdź”). Następnym razem kafelek proponuje Twój wzór.
- **Nie, przygotuj od podstaw** – dokument powstaje z danych uczestników, dziennika ocen i banku zajęć.

*Nie pytaj więcej o ten dokument* zapamiętuje wybór; cofniesz go w *Ustawienia → Ogólne → Pytaj znowu*.

**Agent AI** (jeśli jest włączony w Centrum AI) pomaga w obu przypadkach: we wzorze poprawia nazwy pól, dobiera źródła danych, wskazuje przeoczone miejsca i błędy odczytu skanu, a w dokumencie proponuje treść. Zawsze tylko proponuje – przyjmujesz zaznaczone pozycje. Dostaje tekst bez danych osobowych; gdy nie da się ustalić, czyje dane są we wrzuconym dokumencie, najpierw pokazuje tekst do sprawdzenia. Bez AI wszystko działa dalej, tylko bez redakcji treści.

![Mój wzór czy od podstaw](docs/zrzuty/31-moj-wzor.jpg)

## Zapisz i odczytaj dane

Praca zapisuje się sama na komputerze. Przyciski **Zapisz** i **Odczytaj** u góry okna służą do kopii i przenoszenia danych w jednym zaszyfrowanym pliku `.shz`.

Przy odczycie wybierasz, **co** wczytać (karty, dokumenty i skany, dziennik ocen, oceny efektów terapii, modyfikacje IPR, oceny kompleksowe, inne dokumenty, plany, własne wzory) i **których uczestników**. Plik z innej pracowni nie wchodzi w całości: zaznaczone są tylko dane uczestników, plany i wzory trzeba dołączyć świadomie, a bank zajęć i grupy miesięczne innej pracowni nie są wczytywane. Osoby wpisane na obu komputerach łączą się po PESEL-u albo imieniu, nazwisku i dacie urodzenia; w istniejącej karcie uzupełniają się tylko puste pola. Wczytane oceny innej roli są widoczne na liście ocen. Cały plik (*Odtwórz cały plik*) można odtworzyć tylko w tej samej roli.

![Wybór danych z pliku](docs/zrzuty/32-wybor-danych.jpg)

## Usuwanie danych

- **Kilka naraz:** na listach planów, ocen i uczestników zaznaczasz pozycje (Shift + klik – cały zakres) i klikasz *Usuń zaznaczone*. Pole w nagłówku zaznacza całą listę. Tak samo zdejmiesz pliki wrzucone przez pomyłkę w *Dodaj uczestników*.
- **Wszystko:** kafelek *Usuwanie danych* zbiera w jednym miejscu uczestników, wczytane dokumenty i skany, plany, oceny, dziennik (miesiącami), własne szablony i kopie danych na dysku. Zaznaczasz pojedyncze pozycje, całe grupy albo wszystko. Ustawienia warsztatu i bank zajęć zostają.

Przed usunięciem widać dokładnie, ile czego zniknie. Usuwania nie da się cofnąć, dlatego przy większej liczbie pozycji trzeba wpisać słowo USUŃ, a obok jest przycisk do zapisania zaszyfrowanej kopii. Rola usuwa tylko swoje plany, oceny i dziennik; uczestnicy są wspólni, więc z osobą znikają też jej dokumenty z innych ról (okno podaje ich liczbę).

![Usuwanie danych](docs/zrzuty/29-usuwanie-danych.jpg)

## Komplet dokumentów: zaznacz, dodaj dane, przygotuj

1. **Moje dokumenty** – terapeuta, psycholog albo logopeda zaznacza dokumenty, które go obowiązują. Przy każdym wybiera:
   - **gotowy szablon** – przyjmuje go (*Zobacz* pokazuje przykład),
   - **Zmień** – własny tytuł, nazwy rozdziałów, ukrycie zbędnych, dodatkowe punkty na końcu; treść dalej wpisuje się sama,
   - **Mam swój** – wgrywa własny dokument (Word, LibreOffice, RTF, PDF, skan, zdjęcie). **Dokument terapeuty ma pierwszeństwo**: od tej chwili używają go kafelki, biblioteka i komplet. *Wróć do szablonu* cofa wybór.
2. **Dane uczestników** – karty wypełniają się z wrzuconych dokumentów.
3. **Przygotuj komplet** – jedno kliknięcie tworzy wszystkie zaznaczone dokumenty dla całej grupy. Lista pokazuje, co jest gotowe, a czego brakuje; *Następny do uzupełnienia* prowadzi po brakach. **Zapisz wszystkie do Worda** (albo PDF) zapisuje je do jednego folderu, z podfolderem dla każdej osoby. Ponowne przygotowanie nie tworzy kopii i nie kasuje poprawek.

| | |
|---|---|
| ![Moje dokumenty](docs/zrzuty/26-moje-dokumenty.jpg) | ![Komplet](docs/zrzuty/27-komplet.jpg) |

### Twój dokument zachowuje swój wygląd

Dokument, który wrzucisz, jest wzorem także pod względem wyglądu. Nowe dokumenty mają te same tabele, układ strony, czcionki, kolory, nagłówek i stopkę – Sheherezada wpisuje w nie tylko treść:

- **tabele** mają tyle wierszy co we wzorze, z tą samą wysokością i tłem; gdy treści jest więcej, dochodzą kolejne wiersze o tym samym wyglądzie,
- **wpisy** mają formę ze wzoru: zapis dat (`30.06.2026`, `30 czerwca 2026 r.`), wielkie litery, punktory, odstępy między akapitami, wykropkowane miejsca,
- **treść** dopasowuje się do rubryk: tabela z kolumnami *Data, Temat, Cel, Metody* wypełnia się z planu i banku zajęć, tabela *Cel, Działania, Efekt* – z celów uczestnika i dziennika, a opis zajmuje podobne miejsce co we wzorze (gdy pełny opis z dziennika jest dużo dłuższy, wchodzi podsumowanie). Kolumna, której Sheherezada nie rozpozna, zostaje pusta.

| Wrzucony plik | Układ nowych dokumentów |
|---|---|
| Word `.docx` | dokładnie ten sam plik, zmienia się tylko tekst |
| Plik tekstowy `.txt` | te same odstępy i ramki tabel; dłuższy tekst zawija się w swojej kolumnie. Zapis do `.txt` (w tym samym kodowaniu), Worda i PDF |
| `.doc`, `.odt`, `.rtf` | ten sam układ, jeśli na komputerze jest LibreOffice; bez niego – odtworzony z tekstu i tabel (aplikacja o tym uprzedza i radzi zapisać plik jako `.docx`) |
| PDF, skan, zdjęcie | odtworzony tekst, tabele i miejsca do wpisania; czcionka i odstępy mogą się różnić |

### Jednolity wygląd

Dokumenty tworzone przez Sheherezadę od podstaw mają wspólny szkielet: nagłówek z nazwą warsztatu, pracownią i terapeutą (linia w kolorze pracowni), stopkę z numerem strony, wspólną czcionkę, marginesy, tytuły i tabele. Wyłączysz go w *Ustawienia → Dokumenty*. Własny wzór dostaje ten wygląd tylko wtedy, gdy sam go wybierzesz (*Popraw → Wygląd: wspólny*).

*Mam swój → Tylko zamień na Word* zamienia skan, zdjęcie, PDF albo starszy plik na `.docx` bez robienia szablonu.

Rubryki druku „Umiejętność – Ocena” wypełniają się z dziennika, gdy nazwa zgadza się z umiejętnością w profilu. To, czego nie ma w danych, przechodzi z poprzedniego dokumentu tej osoby z oznaczeniem „sprawdź”.

## Dokumenty z kafelków

Każdy dokument ma swój kafelek na ekranie głównym.

**Plany pracy grupy**

- **Plan miesięczny szczegółowy** – każdy dzień zajęć w osobnej tabeli: godziny, zajęcia, cel i rozwijane umiejętności, metody, materiały, praca indywidualna (najsłabsza umiejętność każdego uczestnika, nadzór przy narzędziach). Do tego tematy tygodni i tabela dostosowań do rodzaju i stopnia niepełnosprawności. Psycholog i logopeda mają własny rozkład dnia: zajęcia grupowe z banku profilu i bloki zajęć indywidualnych.

Każdy dzień w planach dziennych, tygodniowych i miesięcznych ma rytm warsztatu (do zmiany w *Ustawienia → Rozkład dnia*):

| Godziny | Blok |
|---|---|
| 8:30–8:45 | powitanie i przedstawienie planu dnia |
| 8:45–9:30 | działania edukacyjne (z profilu Umiejętności ogólne, bez posiłków i wyjść) |
| 9:30–10:30 | wprowadzenie do zajęć praktycznych: omówienie zadania dnia, pokaz, zasady bezpieczeństwa, przygotowanie materiałów i miejsca pracy |
| 10:30–10:45 | przerwa śniadaniowa (bywa dłuższa o 5–10 minut) |
| 10:45–13:30 | praca właściwa – zajęcia praktyczne z banku pracowni |
| 13:30–13:45 | przerwa obiadowa (bywa dłuższa o 5–10 minut) |
| 13:45–14:30 | omówienie i wykończenie zadania, porządkowanie materiałów i stanowisk pracy |

Wprowadzenie i zakończenie opisują zadanie dnia i zmieniają się razem z nim (chyba że poprawisz je ręcznie). Psycholog i logopeda mają te same przerwy. Niezmienione rozkłady z wcześniejszych wersji zmieniają się na nowe same.

| | |
|---|---|
| ![Dzień w planie](docs/zrzuty/20-plan-dnia.jpg) | ![Dzień w dokumencie planu](docs/zrzuty/21-plan-dnia-dokument.jpg) |
- **Plan roczny ogólny** – miesiąc po miesiącu: tematyka i wydarzenia, 4–6 zajęć z banku (z uwzględnieniem pór roku), cele. Do tego cele roczne, zakres tematyczny, metody i formy, przewidywane efekty i sposób oceny.

Plan składa się **wyłącznie z zajęć z banku profilu**, a Sheherezada sprawdza tę zgodność. Najczęściej wracają umiejętności, w których grupa ma najniższe oceny.

**Oceny okresowe**, dla każdego uczestnika, z ocen w dzienniku:

- **Ocena półroczna** – ocena indywidualnych efektów rehabilitacji przy udziale uczestnika. Ma rubrykę na uwagi i podpis uczestnika.
- **Ocena roczna** – okresowa ocena realizacji IPR.

Obie mają układ wzoru „Ocena indywidualnych efektów realizacji IPR / okresowa ocena realizacji IPR”:

- tabela celów (dział, obszar, cel, ocena z diagnozy, ocena rezultatów, kontynuacja),
- opis efektów,
- ocena realizacji IPR,
- zaangażowanie uczestnika,
- czynniki wspierające i utrudniające,
- współpraca z osobami wspierającymi,
- wnioski.

Psycholog, logopeda i terapeuta pracowni piszą **swoją część** oceny. Można też zrobić ocenę **całościową** z podpisami rady programowej.

- **Modyfikacja IPR** – propozycje powstają z ocen z ostatnich 12 miesięcy:
  - cel opanowany – zakończenie,
  - spadek poziomu – modyfikacja,
  - najsłabszy obszar każdego profilu bez celu – nowy cel (z metodami z banku zajęć, efektem, terminem i osobą odpowiedzialną).

  Dokument ma układ schematu IPR: przyczyny modyfikacji, zmiany w programie, cele w działach I–III, zgoda uczestnika i podpisy. Przycisk *Do karty uczestnika* zapisuje nowe cele w karcie, a zakończone przenosi do historii programu.

**Ocena kompleksowa** – przygotowuje ją rada programowa, nie rzadziej niż co 3 lata (pierwsza po 3–6 miesiącach terapii). Obejmuje pracownię, obszary ogólne, psychologa i logopedę. Układ według wzoru ze Standardów:

1. samodzielność w czynnościach życia codziennego,
2. umiejętności interpersonalne,
3. gotowość do zatrudnienia:
   - a) sprawność psychofizyczna,
   - b) dojrzałość społeczna,
   - c) dojrzałość zawodowa,
   - d) sfera emocjonalno-motywacyjna,
   - podsumowanie pod kątem zatrudnienia.

Dalej są: realizacja IPR, wniosek, **stanowisko rady programowej** (art. 10a ust. 5 ustawy o rehabilitacji – zatrudnienie, kontynuacja z uzasadnieniem albo wsparcie poza warsztatem), załączniki i podpisy. Kafelek **Terminy ocen** pokazuje, kto czeka na ocenę półroczną, roczną albo kompleksową.

Wszystko zapisuje się jako **DOCX** i **PDF**.

| | |
|---|---|
| ![Plan roczny](docs/zrzuty/3-plan-roczny.jpg) | ![Modyfikacja IPR](docs/zrzuty/6-modyfikacja-ipr.jpg) |
| ![Ocena półroczna](docs/zrzuty/5-ocena-polroczna.jpg) | ![Terminy ocen](docs/zrzuty/8-terminy-ocen.jpg) |

## Wzory warsztatu

Część kafelków to dokumenty według wzorów stosowanych w warsztacie. Zbudowano je na podstawie przekazanej dokumentacji psychologa i rady programowej – z niej pochodzi wyłącznie układ i treść wzorów, bez żadnych danych osobowych. Kafelki zależą od roli (psycholog widzi swoje wzory, pracownie – plan pracy pracowni, roczny plan pracowni i kwestionariusz), a **Biblioteka wzorów** zawiera wszystkie:

| Wzór | Dla | Co podpowiada Sheherezada |
|---|---|---|
| **Ocena psychologiczna** | uczestnika | bank 47 zdań w 5 sferach (emocjonalnej, motywacyjnej, poznawczej, komunikacyjnej, społecznej) w parach: *postęp w ocenianym okresie* ↔ *wniosek do dalszej pracy*; zaznacza je z dziennika ocen (wzrost poziomu → postęp, poziom poniżej 4 → dalsza praca) |
| **IPR – terapia psychologiczna** | uczestnika | 25 umiejętności w sferach z oznaczeniem N/P/O (nauka, podtrzymywanie, opanowana) z poziomów w dzienniku; formy współpracy z rodziną, osoby odpowiedzialne |
| **Diagnoza funkcjonalna** | uczestnika | 5 punktów: warunki życia, zaradność, rozwój społeczny i emocjonalny, poznawczy i komunikacja, kompetencje zawodowe – opisy z ocen obszarów |
| **Kwestionariusz oceny kompleksowej** | uczestnika | strona decyzji rady programowej (art. 10a ust. 5, opcje 1–3 i a–c), 37 kryteriów w 3 sferach z opisem, podsumowania i ocena każdej sfery w skali do 10 |
| **Roczny program terapii psychologicznej** | grupy | cele i czynności w 4 sferach, pozostałe zadania psychologa, przewidywane efekty, możliwe modyfikacje, tygodniowy podział godzin z sumą, rada programowa |
| **Sprawozdanie roczne z pracy** | grupy (każda rola) | kogo objęto wsparciem (liczba osób, przyczyny niepełnosprawności), średni poziom i postęp w obszarach profilu, wnioski z najsłabszych umiejętności |
| **Plan pracy pracowni** (miesięczny) | grupy pracowni | układ planów pracowni: cele działań, tematy przewodnie zajęć (z opisem), metody pracy, formy pracy, materiały i pomoce dydaktyczne, przewidywane efekty. Tematy to zajęcia z banku pracowni pasujące do miesiąca – najpierw sezonowe, potem te, których umiejętności grupa ma najsłabiej opanowane – z otwierającym tematem BHP i podsumowaniem miesiąca. Dla pracowni ogrodniczo-florystycznej w lipcu–październiku tematy pochodzą z dokumentacji warsztatu |
| **Roczny plan pracowni** | grupy pracowni | załącznik do rocznych planów warsztatu: koszt materiałów i źródło finansowania, cele główne, zakres działań w ciągu roku, przewidywane efekty dla uczestników (dla pracowni multimedialnej i ogrodniczo-florystycznej – z dokumentacji warsztatu, dla pozostałych – z profilu) |
| **Roczne plany pracowni – zbiór** | warsztatu | strona tytułowa „Roczne plany pracowni … na rok …” z listą załączników i roczne plany wszystkich pracowni, każdy od nowej strony – z zapisanych rocznych planów pracowni albo z profili |

Teksty automatyczne odświeża przycisk **Z ocen**; tekst poprawiony ręcznie zostaje. Wszystko można zmienić przed zapisem do DOCX lub PDF.

| | |
|---|---|
| ![Biblioteka wzorów](docs/zrzuty/10-wzory.jpg) | |
| ![Ocena psychologiczna](docs/zrzuty/12-ocena-psychologiczna.jpg) | ![Dokument oceny psychologicznej](docs/zrzuty/13-ocena-psychologiczna-dokument.jpg) |
| ![IPR psychologa](docs/zrzuty/14-ipr-psycholog.jpg) | ![Kwestionariusz oceny kompleksowej](docs/zrzuty/11-kwestionariusz.jpg) |
| ![Plan pracy pracowni](docs/zrzuty/15-plan-pracowni.jpg) | ![Dokument planu pracowni](docs/zrzuty/16-plan-pracowni-dokument.jpg) |

| | |
|---|---|
| ![Zaszyfrowany plik z danymi](docs/zrzuty/17-szyfrowanie.jpg) | ![Ustawienia – tryb ciemny i kolor przewodni](docs/zrzuty/18-ustawienia-ciemny.jpg) |

## Dodawanie uczestników z dokumentów

Kafelek **Dodaj uczestników** (albo *Uczestnicy → Z dokumentów*): wrzucasz naraz wiele dotychczasowych plików albo cały folder, a Sheherezada odczytuje **imię i nazwisko, datę urodzenia oraz rodzaj i stopień niepełnosprawności**.

- **Rodzaje plików:** Word (`.docx`, `.docm` i stary `.doc`), LibreOffice (`.odt`), `.rtf`, `.txt`, `.html`, PDF, skany i zdjęcia (JPG, PNG, WEBP), wykazy w tabeli Worda, Excelu i CSV. Skan wklejony do pliku Word też jest odczytywany.
- **Zdjęcia i skany** przechodzą OCR na komputerze: prostowanie krzywych stron i perspektywy, wyrównanie cieni, strony zeskanowane bokiem, tabele i kratki ☒/☐.
- Pliki **tej samej osoby łączą się** w jeden wiersz. Gdy dokumenty się różnią (np. inny stopień), wiersz jest oznaczony, a pierwszeństwo ma orzeczenie.
- **Tabela do sprawdzenia:** dane niepewne i brakujące są podświetlone, a po najechaniu widać fragment dokumentu, z którego pochodzą. Stopień i symbol ustalony tylko z opisu (np. „epilepsja”, „II grupa inwalidzka”) jest propozycją do potwierdzenia.
- Zapis tworzy karty z orzeczeniem i dostosowaniami albo uzupełnia puste pola osób z kartoteki; dokumenty dołączają się do kart (wykazy z danymi wielu osób – nie).

Wszystko dzieje się na komputerze, bez AI i bez internetu.

![Dodaj z dokumentów](docs/zrzuty/23-dodaj-z-dokumentow.jpg)

## Moje szablony – z dotychczasowych druków

*Wzory warsztatu → Nowy szablon z dokumentu*: wrzucasz druk, którego używa warsztat – plik Word, LibreOffice, tekstowy, PDF, **skan albo zdjęcie** – także wypełniony. Sheherezada zamienia go na szablon:

1. **Rozpoznaje pola:** dane uczestnika, daty i okres, kropki do wypełnienia, kratki, opisy pod nagłówkami, tabele (o stałych wierszach albo z dowolną liczbą wierszy). Dołożenie drugiego egzemplarza tego samego druku pokazuje dokładnie, co się zmienia.
2. **Poprawiasz na podglądzie:** klikasz pole albo zaznaczasz tekst, który ma być polem. Pola zielone wypełnią się same – z karty uczestnika, Ustawień i dziennika ocen (opis funkcjonowania, wnioski).
3. **Używasz:** *Utwórz* → jedna albo kilka osób naraz → Word lub PDF.

Układ zostaje taki jak we wrzuconym pliku (patrz [Twój dokument zachowuje swój wygląd](#twój-dokument-zachowuje-swój-wygląd)); ze skanu i PDF-a odtwarzane są tekst, tabele i miejsca do wpisania. Danych osoby z wrzuconego dokumentu szablon nie przechowuje; przed zapisem strażnik wskazuje miejsca, w których jeszcze zostały (razem z komentarzami i śledzonymi zmianami, które są usuwane). Szablon można też zapisać jako plik Word z polami `{{Imię i nazwisko}}`, przerobić i wczytać ponownie.

| | |
|---|---|
| ![Szablon z dokumentu](docs/zrzuty/24-wlasny-szablon.jpg) | ![Dokument z szablonu](docs/zrzuty/25-dokument-z-szablonu.jpg) |

## Dziennik ocen

Oceny powstają z **ocen cząstkowych** w skali 0–4:

- 0 – nie podejmuje,
- 1 – pełna pomoc,
- 2 – częściowa pomoc,
- 3 – ukierunkowanie,
- 4 – samodzielnie.

Oceny wystawia się w siatce *umiejętność × uczestnik* za dany dzień. Kto nie prowadzi dziennika na bieżąco, klika w ocenie **Oceń teraz** i zaznacza obecne poziomy. Opisy obszarów, podsumowanie i zalecenia powstają same. Twoje poprawki zostają po przeliczeniu, a przycisk *Przywróć z ocen* odtwarza tekst automatyczny.

## Dodatki

Pozostałe kafelki:

- **Karty uczestników** – karta z orzeczeniem, dostosowaniami, celami IPR (z obszarem i działem) i wsparciem psychologa i logopedy. Import z dokumentów, Excela, CSV, XML albo wklejonej tabeli (także kolumny ze stopniem i symbolem).
- **Dokumenty i skany** – OCR orzeczeń i poprzednich ocen działa na komputerze (Tesseract, pdf.js).
- **Mój bank zajęć** – obszary, umiejętności, działy IPR, zajęcia z miesiącami, rozkład dnia specjalisty. Są też szablony pracowni z WTZ Helpera: plastyczna, stolarska, komputerowa, krawiecka, ceramiczna.
- **Centrum AI** i **Ustawienia** – nagłówek warsztatu, skład rady, tytuły dokumentów, skala i zdania opisów, stanowiska rady, rozkład dnia, tematy miesięcy.

Działają też plany dzienne i tygodniowe oraz ocena miesięczna.

## AI i prywatność

- AI jest **opcjonalne**. Wszystkie dokumenty powstają z profili i ocen bez AI.
- Sposób pracy wybiera się wyłącznie w **Centrum AI**:
  - bez AI,
  - model lokalny (Ollama),
  - konto ChatGPT, Gemini albo Claude (na darmowym planie działa tryb próbny),
  - klucz API Claude – płatny, tylko po Twoim wyborze.
- Do AI trafia tekst bez imion, nazwisk, PESEL, dat urodzenia i adresów. **Strażnik prywatności** blokuje wysyłkę, jeśli dane osobowe zostały w tekście.
- Okno aplikacji nie ma dostępu do internetu, a skany nigdy nie wychodzą z komputera.

## Dane

- Wszystko jest w jednym pliku `sheherezada-dane.json` w folderze danych (*Ustawienia → Ogólne*).
- **Zaszyfrowany plik z danymi** (przyciski *Zapisz* i *Odczytaj* albo *Ustawienia → Ogólne → Dane*) – wszystkie wprowadzone i przetworzone dane (uczestnicy, oceny cząstkowe, plany, oceny, modyfikacje IPR, dokumenty ze wzorów, własne szablony, profile, ustawienia dokumentów i skany) w jednym pliku `.shz`, do przeniesienia na inny komputer:
  - klucz z hasła wyprowadza **Argon2id** (RFC 9106: 128 MiB pamięci, 3 przebiegi, 4 tory, losowa sól 32 B), dane szyfruje **AES-256-GCM** z losowym nonce i kontrolą integralności – każda zmiana pliku albo złe hasło kończy się odmową,
  - w jawnej części pliku są tylko parametry szyfrowania (bez nazw, dat i liczby rekordów); zawartość jest skompresowana przed szyfrowaniem,
  - hasło musi mieć co najmniej 14 znaków i przejść ocenę siły; najprościej użyć **„Wygeneruj silne hasło”** (120 bitów). Hasło nie jest nigdzie zapisywane – bez niego danych nie da się odzyskać. Przekaż je inną drogą niż plik,
  - na drugim komputerze: *Odczytaj* → hasło → wybór danych i uczestników albo **Odtwórz cały plik**. Obecne dane trafiają wcześniej do kopii w folderze danych. Konta i klucze AI nie są przenoszone.
- Wersja przenośna trzyma dane obok pliku `.exe`, w folderze „Sheherezada - dane”.
- **Dane z WTZ Helpera przenoszą się same** przy pierwszym uruchomieniu: uczestnicy, oceny, plany i skany. Profile gospodarstwa domowego i ogrodniczej dostają nową treść, ale zachowują dotychczasowe umiejętności, więc stare oceny nie giną. Nowe profile ról są dodawane.

## Pobieranie

GitHub Actions buduje przy każdej zmianie:

- **Windows 10/11**: instalator `Sheherezada-…-instalator.exe` i wersję przenośną `Sheherezada-…-portable.exe`,
- **Windows 7/8/8.1** (x64): `Sheherezada-…-win7-portable.exe` (Electron 22),
- **Linux**: AppImage i pakiet deb.

Pliki są w zakładce *Actions → przebieg → Artifacts*. Przy tagu `v*` trafiają do wydania.

## Dla programistów

```bash
npm install
npm test                                                    # testy logiki bez Electrona
xvfb-run -a -s "-screen 0 1400x900x24" npm run test:e2e     # cała aplikacja w Electronie
SHZ_ELECTRON=/ścieżka/electron-22 npm run test:e2e          # to samo na Electronie 22 (Windows 7)
npm start
```

Struktura:

- `src/main/workshops-default.js` – profile ról (obszary z działami IPR, bank zajęć, miesiące, rozkład dnia specjalistów) i lista `ROLES`; `workshops-extra.js` – szablony pracowni z WTZ Helpera,
- `planner.js` – plany dzienne, tygodniowe, miesięczne (szczegółowe) i roczne, sezonowość, dokumenty planów,
- `assessment.js` – oceny miesięczne, półroczne, roczne i kompleksowe (układy według Standardów WTZ),
- `ipr.js` – modyfikacja IPR (propozycje, dokument, przeniesienie do karty); `deadlines.js` – terminy ocen,
- `store.js` – dane, migracja z WTZ Helpera i rozkładu dnia (wersja danych 4), `snapshot()`/`importData()` do przenoszenia danych; `vault.js` – zaszyfrowany plik `.shz` (Argon2id z `hash-wasm` + AES-256-GCM); `compat.js` – zgodność z Electronem 22,
- `render.js` – DOCX i HTML/PDF; `documents.js` – odczyt orzeczeń, pseudonimizacja, dostosowania; `ai/` – tryby AI i strażnik,
- `readers.js` – odczyt `.docx`, `.doc`, `.odt`, `.rtf`, `.txt`, `.html` do wspólnych bloków (akapity, tabele); `people.js` – dane uczestników z tekstu, łączenie plików jednej osoby,
- `docx.js` + `xml.js` – edycja plików Worda bez utraty układu, podgląd HTML/PDF; `own.js` – własne szablony (wykrywanie pól, źródła danych, wypełnianie, strażnik); `own-content.js` – treść tabel i opisów według rubryk druku; `plain.js` – druki w plikach `.txt`; `office.js` – zamiana starszych formatów i PDF przez LibreOffice; `ipc-own.js` – kanały `intake:*` i `own:*`,
- `kit.js`, `ipc-kit.js`, `src/renderer/kit.js` – zestaw dokumentów roli, zmiany szablonów, komplet; `skeleton.js` – jednolity wygląd (dokumenty Sheherezady, a własne `.docx` tylko na życzenie),
- `src/renderer/layout.js` – układ skanów i PDF-ów (prostowanie, linie, tabele, kratki); `intake.js` – dodawanie z dokumentów; `own.js` – ekrany szablonów,
- `src/main/transfer.js` + `src/renderer/transfer.js` – wybiórcze wczytywanie pliku `.shz`; `src/main/ai/agent.js`, `src/main/agent-fields.js`, `src/renderer/agent.js` – pytanie o wzór i agent dokumentów,
- `src/renderer/groups.js` – grupa miesiąca i miesiąc roboczy (wspólne dla okna i procesu głównego), `month.js` – ekran grupy; `bulk.js` + `src/main/cleanup.js` – zaznaczanie i usuwanie danych,
- `src/renderer/shell.js` i `shell.css` – okładka, wybór roli, pierwsze kroki, kafelki, pasek górny; `scene.js` – ilustracje SVG (okładka, godło),
- `src/renderer/app.js` – obszar roboczy: plany, oceny, modyfikacja IPR, terminy, dziennik, uczestnicy, profile, Centrum AI, ustawienia,
- `test/run-tests.js`, `test/e2e.js`, `test/seed.js` (dane pokazowe).

Zrzuty ekranu w trybie deweloperskim:

```bash
node test/seed.js /tmp/dane gospodarstwo nocover
SHZ_DATA_DIR=/tmp/dane SHZ_SHOTS=/tmp/zrzuty SHZ_STEPS="kafelki,plan=<encodeURIComponent(JS)>" \
  xvfb-run -a node_modules/electron/dist/electron . --no-sandbox
```

Okładka to obraz `src/renderer/assets/okladka.jpg` (1376×768; księżniczka po lewej, tekst na niebie po prawej), a baner ekranu kafelków to jego kadr `baner.jpg`. Bez tych plików Sheherezada rysuje okładkę w SVG (`scene.js`). Ikonę – twarz księżniczki z okładki – tworzy `npm run icon` (wymaga `pip install pillow`).
