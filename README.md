# Potop

Prototyp gry o odkrywaniu lochów, w której grasz na zmianę z botem albo z innymi osobami przy tym samym komputerze (1–8 graczy): pseudo-3D z pierwszej osoby, pixelart „ze sprayu", a w lochach pikselowe postacie i potwory w prawdziwym 3D. React + Vite, działa lokalnie w przeglądarce.

## Uruchomienie

```
npm install
npm run dev
```

Gra otworzy się pod adresem `http://localhost:5173/`. Obraz rysuje karta graficzna, więc przeglądarka musi obsługiwać WebGL2 (każdy aktualny Chrome, Edge, Firefox i Safari).

## Ekran tytułowy

Obok zamku w Kamieńcu Podolskim jest pięć pozycji menu. „Graj” uruchamia zejście do lochu i wybór postaci w grze z botem, „Gra lokalna” pyta o liczbę graczy (1–6, także klawiszem z cyfrą) i zaczyna grę przy jednym komputerze, „Opcje” otwierają ustawienia, „Autorzy” pokazują twórcę gry, a „Wyjście” prosi o potwierdzenie zamknięcia karty. Tło powstaje ze zdjęcia `public/kamieniec-podolski.png`, które gra przemalowuje na pikselowy zmierzch: chmury i mgła płyną, w oknach migocze ogień, a kamera kołysze się jak trzymana w rękach. Stoisz na skarpie i to ona, w tym samym obrazie, zapada się po „Graj”. Gdy system ma włączone ograniczanie animacji, kamera stoi.

Wybieraj myszką, strzałkami, klawiszami `W` `S` / `A` `D` albo `Tab` i `Shift` + `Tab`. Zatwierdź kliknięciem, klawiszem `Enter` lub spacją. Klawisz `Esc` wraca do menu.

## Dźwięk

Słychać kroki, przesuwane płytki, rozstępujący się mrok, kości, ciosy, potwory, zaklęcia, umiejętności postaci i kliknięcia, a w tle wiatr na skarpie albo głuchy loch. Poza kliknięciem w menu (`public/button_click.mp3`) wszystko powstaje na żywo w przeglądarce, bez plików. Głośność ustawisz w opcjach, a pauza zatrzymuje dźwięk razem z grą. Przeglądarka pozwala grać dopiero po pierwszym kliknięciu albo naciśnięciu klawisza.

## Wybór postaci

Na omszałą ziemię lochu, w smugę światła, spada kukła z worka i siana. Wstępuje w nią duch, worek się unosi, a nad nim krążą bez ciężaru postacie. Ta dokładnie nad workiem jest wybrana i nad nią widać opis jej umiejętności. `D` przenosi na środek postać z lewej, `A` tę z prawej; można też kliknąć postać z boku. `Enter` albo kliknięcie środkowej zatwierdza: postać wchodzi w worek, a na niego spada następny, dla kolejnego gracza. Bot wybiera sam. Gdy wybiorą wszyscy, ustawiasz świat, a potem worki zamieniają się w postacie i zaczyna się intro.

W intro wszyscy patrzą w dziurę w suficie, zapalają świece i idą przez ciemność, a światło po kolei pokazuje ich twarze: „Gracz 1, Papug”. Na końcu stają przed grobem Zebera. Potem zapada się pod nimi ziemia i gra zaczyna się od wstawania na płytce startowej. Trwa to około 15–20 sekund. Gdy gra pies spawacz, opowiada przy grobie żart i intro jest o 8 sekund dłuższe. `Enter`, spacja albo kliknięcie „pomiń” kończy je od razu.

## Ustawienia świata

Okno pojawia się po wyborze postaci. Ustawienia obowiązują do końca gry; domyślne są pogrubione.

| Ustawienie | Możliwości |
| --- | --- |
| wielkość lochu | ***zwykły***: 128 płytek; *dwa razy większy*: 256 płytek i dwa razy więcej potworów, skrzyń, źródeł i teleportów. Zeber i tak jest jeden |
| agresywność potworów | *statyczne* nie ruszają się z miejsca; ***niespokojne*** krążą po ciemnych korytarzach, do 4 pól na turę; *żądne krwi* gonią najbliższego gracza, który stoi na nogach, do 8 pól na turę. Zeber chodzi dwa razy dalej |
| potwory w grze | każdego można odznaczyć; **domyślnie są wszystkie**. Miejsca odznaczonych zajmują po równo pozostali, ale kluczników nie przybywa. Bez klucznika nie ma kluczy, więc skrzynie zostają zamknięte. Bez Zebera gra nie ma końca. Gdy odznaczysz wszystkie, w komnatach są same skrzynie |
| źródła światła | *ciemność*: pochodnie płoną tylko na płytce startowej; ***loch***: światło trafia się czasem; *trasa turystyczna*: świeci się ponad połowa lochu; *wystawa*: nie ma ciemnych miejsc |

## Sterowanie

| Klawisz | Co robi |
| --- | --- |
| mysz | rozglądanie się; pierwsze kliknięcie chwyta kursor (bez chwytania: przytrzymaj przycisk i przesuń) |
| `A` `D` / `←` `→` | przytrzymaj, żeby się obrócić |
| `W` `S` / `↑` `↓` | przytrzymaj, żeby iść w przód lub w tył; `W` prowadzi też przez przejścia na sąsiednie płytki i w teleport |
| `E` albo kliknięcie rzeczy na środku ekranu | podnieś przedmiot, zamień broń lub zwój, zespawaj broń, otwórz skrzynię, zapal świecę, uzdrów się |
| `F` | u Łowcy Bestii przemiana, a po niej łowy; u Papuga zaglądanie do ciemnego przejścia; u Wernyhory róg, czyli wsiadanie i zsiadanie; u krasnala księga klątw |
| `R` | Papug leci na ramię innego gracza; Wernyhora z siodła zasypuje pole za sobą |
| `G` | wyrzuć rzecz na ziemię, bez utraty ruchu |
| `E` po rzucie Łowcy | gwóźdź: cofnij czas i rzuć jeszcze raz (`Spacja` przyjmuje wynik) |
| `Z` `X` `C` `V` `B` | unik: wciśnij klawisz z ekranu, a gdy świeci się kilka, wszystkie naraz; w wykończeniówce: wciśnij klawisz, gdy przelatuje przez pole na środku |
| `Spacja` / `Enter` / kliknięcie | rzut kostką |
| `E` / kliknięcie / `1`–`4` | zaklęcie z plecaka, gdy potwór jest ogłuszony (u krasnala `4`–`6` to echa); gdy masz różne zwoje, `A` `D` wskazuje, który rzucisz; `T` rezygnuje |
| `1`–`4` albo kliknięcie zwoju poza walką | czar śmierci za 1 ruch albo zwój ozdrowienia, także wtedy, gdy nie masz już ruchów (u krasnala `6` to echo ozdrowienia) |
| `T` | oddaj turę (gdy zostały ruchy, naciśnij dwa razy) |
| `P` albo przycisk na dole | w turze bota: przejdź na swoją postać albo wróć na podgląd |
| `H` | karta z nazwami i opisami rzeczy oraz sterowaniem: naciśnij, żeby ją rozwinąć lub zwinąć, albo przytrzymaj, żeby tylko zajrzeć |
| `M` | mapa lochu: `W` `A` `S` `D` albo mysz przesuwa, `+` `-` albo kółko przybliża, spacja wraca do aktywnego gracza |
| `Esc` | pauza, a w niej opcje: czułość myszy, szybkość obrotu `A` `D` i głośność; przeglądarka pamięta je na tym komputerze |
| `+` `−` | przybliż lub oddal małą mapę |

Na ekranie klawisz jest zawsze przy rzeczy, której dotyczy: żółty, gdy można jej teraz użyć, a szary, gdy nie. Pod środkiem ekranu pojawia się tylko to, co możesz zrobić z rzeczą przed sobą.

W oknach:

| Okno | Klawisze |
| --- | --- |
| wybór postaci | `A` `D` albo kliknięcie zmienia postać, `Enter` ją bierze, `Esc` wraca na ekran tytułowy, a w grze lokalnej do wyboru poprzedniego gracza |
| zmiana gracza | `Enter`, `Spacja` albo kliknięcie: nowa osoba siedzi już przy komputerze |
| ustawienia świata | `W` `S` zmienia wiersz, `A` `D` wybór, `Spacja` zaznacza potwora, `Enter` zaczyna grę, `Esc` wraca do wyboru postaci; działa też mysz |
| nowa płytka | `A` `D` obraca, `Enter` kładzie (nie da się tego cofnąć), `1` `2` przełącza płytki Szamanki |
| zamiana broni | `1` `2` wyrzuca broń z tego miejsca, `Esc` zostawia wszystko, jak było |
| wyrzucanie | `A` `D`, cyfra albo mysz wskazuje rzecz, `Enter` ją wyrzuca, `Esc` zostawia |
| lot Papuga | `A` `D` wybiera gracza, `Enter` leci, `Esc` zostaje |
| znak zaklęcia | przytrzymaj przycisk myszy i narysuj znak od S do K; puszczenie go wcześniej kasuje rysunek; `Esc` zwija pergamin |
| łowy | `A` `D` wybiera pas krwi, `Enter` rusza za nim (1 ruch), `Esc` czeka |
| rabunek | `A` `D`, cyfra albo mysz wskazuje rzecz, `Enter` ją zabiera |
| teleport | `A` `D`, cyfra albo kliknięcie na mapie wybiera cel, `Enter` przenosi, `Esc` rezygnuje |

## Gra lokalna

„Gra lokalna” jest dla 1–8 osób przy jednym komputerze, bez bota. Każdy po kolei wybiera postać (każda może być w grze tylko raz), a potem gra swoją turę. Po ostatnim graczu ruszają się potwory.

- Kolory: gracz 1 jest niebieski, 2 różowy, 3 zielony, 4 żółty, 5 pomarańczowy, 6 turkusowy, 7 czerwony, 8 biały. Kolor gracza mają jego imię, pas i rękaw postaci, znacznik nad jej głową w lochu, znaczek na mapie i ramka okna zmiany.
- Przed turą następnej osoby ekran gaśnie i pojawia się okno z jej kolorem i postacią. Gra czeka, aż potwierdzi, że siedzi przy komputerze.
- To samo okno pojawia się, gdy w turze potworów ktoś zostaje napadnięty: dopiero po potwierdzeniu zaczynają się uniki.
- Jedna osoba gra sama: nie ma bota ani okna zmiany.
- Latające oko należy do gry z botem, więc tu go nie ma.

## Bot i podgląd

Ten rozdział dotyczy gry z pozycji „Graj”.


Grasz jako gracz 1. Gracz 2 to bot: gdy wybierzesz postać, losuje jedną z pozostałych. Gra na tych samych zasadach co Ty. Odkrywa płytki, walczy, zbiera broń, klucze i zaklęcia, otwiera skrzynie i czasem rzuca na Ciebie czar śmierci. Nie wie, co jest na nieodkrytych polach. Czasem myli się przy uniku albo przy rysowaniu znaku.

W jego turze sam włącza się podgląd:

- Patrzysz z góry, spod sklepienia płytki, na której jest bot. Widok powoli za nim podąża, a gdy bot przejdzie na następną płytkę, od razu przeskakuje razem z nim. Walkę widać z góry, pod kątem.
- `P` przenosi Cię do własnej postaci. Możesz się rozejrzeć (`A` `D` albo przeciąganie myszą), ale nie możesz chodzić ani używać rzeczy. Bot gra w tym czasie dalej. Drugie `P` wraca na podgląd.
- Mapa (`M`) i pauza (`Esc`) działają w obu widokach. Mapa nie zatrzymuje bota, pauza tak.

W Twojej turze podgląd bota widać jako latające oko. Podąża za Tobą, a w walce patrzy na Ciebie zza potwora.

## Zasady

### Postacie

Przed grą wybierasz postać, a bot bierze jedną z pozostałych. W grze lokalnej każdy wybiera sam.

**Kmicic**

- *Czołganie.* Gdy padnie, może przeczołgać się po odkrytych płytkach o 4 pola, nawet pod potworem, a w następnej turze znowu o 4. Musi tylko spod niego wyjść. Na polu uzdrowienia od razu wstaje z pełnym życiem i ma jeszcze 2 ruchy, ale tylko raz na turę. Jeśli nie dojdzie, odzyskuje siły jak każdy.
- *Fechmistrz.* Gdy ma miecz, odkłada świecę i w drugiej ręce trzyma drugi miecz. Do każdego ataku dorzuca kostkę czworościenną (1–4). Bez miecza wraca do niego świeca, ale zgaszona.

**Szamanka**

- *Wróżba.* W ciemności losuje dwie płytki i wybiera, którą położy.
- *Magia światła.* Zgaszoną świecę zapala sama w dowolnym miejscu. Po bezbłędnej sekwencji uników, przed zjawą albo w walce, rozświetla swoje pole i osiem wokół: strach spada o 3, a do końca tury te pola działają jak miejsca z pochodniami. W walce światło oślepia też potwora i jego następny cios to na pewno pudło.

**Czarna dama**

- *Widmo.* Jeśli za ścianą albo zawałem leży odkryta płytka, przenika na nią na wprost przez mur. Kosztuje to ruch, jak zwykłe przejście. W takiej ścianie widzi wyrwę, a gdy skończą jej się ruchy, zostają z niej same pęknięcia. Ściana z teleportem działa jak teleport.
- *Nieskończona udręka.* Ma cztery miejsca na zaklęcia i jedno na broń, w którym zmieści się wszystko oprócz topora. Do każdego ataku dorzuca też własną kostkę czworościenną (✕ ✕ 1 2). Zwoje, którymi rani potwora (zaklęcie bólu i czar śmierci), się nie zużywają: każdy działa raz na walkę. Czar śmierci rzucony na gracza i zwój ozdrowienia znikają jak u innych. Po udanym zaklęciu, jeśli ma jeszcze nieużyty zwój, od razu może go rzucić. Każde udane zaklęcie wydłuża czas na następne o 3 sekundy, do końca walki.

**Łowca Bestii**

- *Kulawy.* Chodzi o lasce, więc ma tylko 3 ruchy na turę.
- *Egzorcyzm czasoprzestrzenny.* W walce, po swoim rzucie, może wbić sobie gwóźdź w rękę (`E`): czas się cofa i rzuca jeszcze raz. Pierwszy gwóźdź w walce wchodzi płytko i nic nie kosztuje. Każdy następny w tej samej walce przebija dłoń na wylot: najpierw prawą, potem lewą. Potem nie ma już czego przebić.
- *Przebita dłoń.* Każda zabiera 1 z rzutu i premię jednej broni. Przy różnych broniach odpada słabsza. Dziury widać w dłoniach i na miejscach na broń. Goi je źródło, płytka startowa albo zwój ozdrowienia.
- *Łowy.* Gdy inny gracz ma 1 życie albo gdy Łowca pokona 3 przeciwników, może zmienić się w bestię (`F`), także w walce przed swoim rzutem. Bestia dorzuca do ataku kostkę sześciościenną (✕ ✕ 2 2 3 3) i widzi w ciemności, ale nie używa egzorcyzmu ani premii z broni.
- *Pasy krwi.* Bestia widzi je na podłodze i na mapie: prowadzą do gracza z 1 życiem i do każdego ujawnionego potwora, do którego jest droga. Wybiera jeden i biegnie nim do końca za 1 ruch. Potwory po drodze omija, a gdy się nie da, przeskakuje. Gracza powala bez walki i zabiera mu jedną rzecz; jeśli nie ma na nią miejsca, rzecz zostaje na ziemi. Tego samego gracza nie zaatakuje drugi raz, a jego krew nie budzi bestii, dopóki się nie uzdrowi przy źródle, na płytce startowej albo zwojem ozdrowienia. Samo wstanie z 1 życiem nie wystarcza. Z potworem walczy jak zwykle.
- *Powrót.* Po powaleniu gracza albo po walce, wygranej lub przegranej, wraca do ludzkiej postaci. Gdy bestię obudziły trzy zwycięstwa, liczą się od nowa od chwili, w której znów jest człowiekiem. Przeciwnicy pokonani jako bestia się nie liczą. Przemiana, którą obudziła krew gracza z 1 życiem, licznika nie zeruje.
- *Kac bestii.* Po powrocie do ludzkiej postaci nie zmieni się znowu do końca tej tury ani w następnej, choćby ktoś ledwie żył. Uzdrowienie od razu usuwa kaca. W tym czasie zatacza się na boki, a licznik przy świecy jest zielony.

**Papug**

- *Bagnet.* Zawsze ma w rękach pistolet z bagnetem i jedno miejsce na broń, którą na nim osadza. Jej premia liczy się podwójnie: sztylety dają 2, miecz 4, a topór 6.
- *Strzał w nogę.* Po bezbłędnej sekwencji uników strzela i zabiera potworowi 1 życie. Potem leci druga, błyskawiczna sekwencja: bezbłędna to drugi strzał za 1 życie, a pomyłka nic nie kosztuje.
- *Wabienie.* Raz na turę (`F`) odkrywa płytkę bez wchodzenia na nią: macha w progu skrzydłami i ćwierka. Nie traci na to ruchu. Potwór, który tam siedział, wychodzi zdezorientowany i w najbliższej turze potworów stoi w miejscu.
- *Na ramię.* `R` przenosi go na ramię innego gracza, na jego pole, i leczy tego gracza o 1. Trzeba mieć wszystkie ruchy, a po lądowaniu zostaje mu 1.

**Wernyhora**

- *Jazda na zeberopodobnym.* Dmie w róg (`F`) i wskakuje na wierzchowca, najwyżej 2 razy na turę, także gdy sam nie ma już ruchów. Wierzchowiec ma własne 8 ruchów, ale tylko po odkrytych płytkach, a zawały przebija z rozpędu za 1 ruch. Rzeczy zbiera z siodła bez utraty ruchu. `F` w siodle to zejście: pieszo ma osobne 3 ruchy na turę. Wierzchowiec ucieka, gdy pojawi się potwór albo zjawa.
- *Gruz.* Raz na turę, z siodła, może zasypać pole, z którego przyjechał (`R`). Nie kosztuje to ruchu. Kto tam stoi, traci 1 życie i przesuwa się na najbliższe wolne pole, w miarę możliwości nie na to z Wernyhorą. Nie da się zasypać płytki startowej, źródła, teleportu ani pola z potworem.
- *Kopanie.* Każdy gracz może przebić się przez zawał albo zasypane pole. Wystarczy na nie iść: kopanie kilofem kosztuje 2 ruchy i zawsze się udaje. Nie da się przekopać ściany, za którą jest teleport, ani brzegu lochu, gdy wszystkie płytki są już odkryte. Gruz na swojej drodze rozbijają też potwory.

**Pies spawacz**

- *Spawanie.* Ma jedno miejsce na broń. Gdy na ziemi leży taka sama, `E` spawa obie w mocniejszą: sztylety w miecz, miecze w topór, a topory w miecz rozpierdolu, który dodaje do rzutu 5. Z miecza i sztyletów też robi topór. Nie kosztuje to ruchu.
- *Magiczna spawarka.* W ogóle nie zna strachu, więc nie ma zwidów, paniki ani zjaw. Nie nosi świecy: maskę ma zawsze na pysku i widzi przez nią wszystko na zielono, a drogę oświetla mu spawarka.
- *Podpalenie.* Potwora, którego odkryje w ciemnej komnacie, na początku walki podpala. Potwór traci 1 życie na początku każdej ze swoich trzech najbliższych tur. Ogień gaśnie, gdy walka się kończy.

**Krasnal**

- *Niezdara.* Ma 5 ruchów na turę, ale na początku walki nie robi uników: potyka się o własną brodę, a potwór zawsze trafia pierwszy. Przed zjawami ucieka jak każdy.
- *Echo zaklęć.* Każde zaklęcie rzucone w tej grze przez kogokolwiek zostawia jedno echo. Gdy krasnal ogłuszy potwora we własnej turze, może za 1 ruch rzucić zaklęcie z tej puli, także gdy nie ma żadnego zwoju. Echo ozdrowienia rzuci też poza walką. Użyte echo znika z puli i nie zostawia nowego.
- *Księga klątw.* Poza walką `F` otwiera księgę. Każda klątwa spala wybrany zwój z plecaka i kosztuje 1 ruch (opętanie samego ruchu nie zabiera). Ofiarę zawsze wybiera krasnal. Każda klątwa jest w grze jedna i przechodzi na nową ofiarę, ale ktoś może mieć naraz kilka różnych.

| Klątwa | Co robi |
| --- | --- |
| spowolnienie | zabiera 2 ruchy w następnej turze (zostaje co najmniej 1) |
| rozbrojenie: broń | w następnej turze broń nic nie dodaje |
| rozbrojenie: zwoje | w następnej turze nie można czytać zwojów |
| opętanie | krasnal robi do 2 ze swoich ruchów w cudzym ciele, a potem wraca do siebie i gra dalej. W walce zawsze pudłuje, a po pierwszych obrażeniach ucieka i wraca |

### Plecak

- Każdy ma 3 miejsca na zaklęcia, 2 na broń i osobne miejsce na 1 klucz. Czarna dama ma 4 na zaklęcia i 1 na broń, a Papug i pies spawacz po 1 na broń.
- Gdy miejsca na zwoje są zajęte, `E` nad zwojem otwiera okno zamiany, tak jak przy broni.
- `G` wyrzuca wybraną rzecz na ziemię. Nie kosztuje to ruchu, a podnieść może ją każdy.

### Tura i loch

- Po płytce chodzisz swobodnie i za darmo. Ruch kosztuje dopiero przejście na sąsiednią płytkę, a w turze masz 4 ruchy (Łowca 3, a Wernyhora 3 pieszo i osobne 8 w siodle).
- Na sąsiednią płytkę wychodzi się tylko przodem. Na odkrytą płytkę wchodzisz, schylając się pod łukiem. Przy wejściu w nieznane mrok zamyka się na progu i rozstępuje za nim.
- Wejście w ciemność losuje płytkę. Ty decydujesz, jak ją obrócić, byle dało się do niej wejść. Podgląd pokazuje, jak łączy się z sąsiednimi.
- Zwykły loch ma 128 płytek i startową: 64 zwykłe komnaty i 64 miejsca na korytarze. Z tych drugich 8 zajmują komnaty ze źródłem, 8 komnaty z teleportem, a 48 prawdziwe korytarze. Kształt mapy zależy od was. Gdy odkryjecie ostatnią płytkę, wszystkie pozostałe wyjścia okazują się zawalone. Ile już znacie, widać nad dużą mapą (`M`).
- W każdej zwykłej komnacie czeka potwór albo skrzynia skarbów. Los decyduje tylko o kolejności, bo na cały loch przypada: 12 skrzyń, 12 kluczników, 7 wąpierzy, po 6 szczurów i utopców, po 5 biesów, lich, szkieletów z mieczem i toporników oraz jeden Zeber. W dwa razy większym lochu wszystkiego poza Zeberem jest dwa razy więcej. Skrzynia otwarta kluczem daje 1 punkt zwycięstwa i znika.
- Wzrok sięga dwóch płytek w przód. Trzecią kryje mroczna aura, chyba że coś tam świeci: pochodnie, czary, czynny teleport albo świeca drugiego gracza.
- Bez życia uciekasz na najbliższe pole bez potwora i padasz. Następną turę oddajesz, żeby odzyskać 1 punkt życia, a wstajesz w kolejnej. Dopóki leżysz, obraz się rozmywa, a powieki co chwilę ciężko opadają. Omdlenie zeruje strach i zdejmuje udrękę.

### Uzdrowienie i teleporty

- Na płytce startowej i przy źródle `E` przywraca całe życie i zdejmuje udrękę, kaca oraz wszystkie klątwy. Nie kosztuje to ruchu.
- Teleport jest w ścianie komnaty. Budzi się, gdy w lochu są co najmniej dwa.
- Wejście w teleport otwiera mapę z wyborem celu. Podróż kosztuje 1 ruch.

### Tura potworów

- Gdy obaj gracze skończą, ruszają się potwory, które już się ujawniły. Ich tura robi się sama.
- To, jak chodzą, zależy od ustawień świata. Statyczne stoją, więc ich tury nie ma.
- Niespokojne przechodzą 1–4 pola po ciemnych, odkrytych korytarzach. Nie wchodzą do komnat ani w światło pochodni. Zeber przechodzi 1–8 pól.
- Żądne krwi idą najkrótszą drogą do najbliższego stojącego gracza, najwyżej 8 pól (Zeber 16), także przez światło i komnaty. Gdy obaj leżą, nikogo nie gonią.
- Gdy wejdzie na pole gracza, który stoi, zaczyna się walka. Przez pole leżącego może przejść, ale się na nim nie zatrzyma.

### Wykończeniówki

Gdy potwór traci ostatnie życie, stoi jeszcze ogłuszony, a dookoła robi się ciemno. Z lewej na prawą lecą klawisze, coraz szybciej. Wciśnij każdy, gdy co najmniej połowa jest w polu na środku. Każde trafienie to kolejny cios i nowe ujęcie kamery. Każdy potwór ma trzy własne finisze i gra losuje jeden z nich: jednych się depcze, innych przepoławia, wbija w ścianę albo rozszarpuje, a niektóre wybuchają. Ciosów jest od 2 (szczur) do 6 (Zeber). Pomyłka nic nie kosztuje: potwór po prostu pada. Udana wykończeniówka kończy się wielkim napisem FATALITY.

### Zeber i koniec gry

- Zanim ktoś go spotka, daje o sobie znać: wrzeszczy i drapie w oddali, korytarzami przelatują wrony, a z ciemnych, odkrytych komnat czasem wystaje jego głowa. Znika, gdy tam wejdziesz.
- Gdy ktoś go odkryje, przez cały loch płynie rzeka krwi, a wszędzie kłębi się czarna mgła. Biega po ścianach i suficie, a czasem straszy znienacka. Te strachy nic nie zabierają i nie ma ich, gdy system ogranicza animacje.
- Pierwsze spotkanie to osobna scena: nachyla się z sufitu, skrzeczy w twarz, rzuca się na ściany i drapie wszystko wokół. Każdy inny potwór też ma własne wejście przy pierwszym spotkaniu.
- Na początku tury każdego gracza pije krew z ziemi i odzyskuje 3 życia, najwyżej do 15.
- Zeber to boss: jest jeden na cały loch i może się trafić dopiero, gdy odkryta jest ponad połowa płytek lochu. Ślady po nim widać i słychać wcześniej. Potem chodzi jak inne potwory, tylko dwa razy dalej.
- Gdy kogoś dopadnie, zamyka piórami wszystkie wyjścia i skacze mu prosto w twarz. Walkę zawsze zaczyna on, a jego cios potrafi powalić od razu z pełnego życia.
- Ze zwojem ozdrowienia można się stamtąd wymknąć jako nietoperz. Kto padnie, ucieka jak po każdej przegranej walce.
- Z pokonanego Zebera wylatuje skarb wart 1,5 punktu, który od razu bierze pogromca. Na tym gra się kończy: wygrywa ten, kto ma najwięcej punktów ze skrzyń i skarbu. Przy równej liczbie jest remis.
- Bot sam szuka Zebera dopiero, gdy ma pełne życie, dobrą broń, a skarb dałby mu zwycięstwo.

### Potwory

| Potwór | Życie | Kostka (✕ to pudło) | Ataki do uniknięcia | Czas na unik | Klawisze naraz | Zostawia |
| --- | --- | --- | --- | --- | --- | --- |
| Szczur | 6 | ✕ ✕ 1 1 2 2 | 1–5 | 2 s | 1 | sztylety |
| Szkielet klucznik | 8 | ✕ 1 1 1 2 2 | 3–5 | 1,65 s | 1–2 | klucz |
| Szkielet z mieczem | 9 | ✕ ✕ 1 1 2 3 | 2–5 | 1,48 s | 1–3 | miecz |
| Topornik | 10 | ✕ ✕ ✕ 2 2 3 | 2–4 | 1,3 s | 1–3 | topór |
| Młody bies | 8 | ✕ ✕ 1 1 2 2 | 2–4 | 1,65 s | 1–3 | zaklęcie bólu |
| Licho, co nigdy nie śpi | 7 | ✕ ✕ 1 1 2 3 | 3–6 | 1,83 s | 1–3 | czar śmierci |
| Wąpierz | 9 | ✕ 1 1 1 2 3 | 3–5 | 1,48 s | 1–3 | zwój ozdrowienia |
| Utopiec | 8 | ✕ 1 1 1 2 2 | 2–5 | 1,65 s | 1–3 | kłódka |
| **Zeber** (boss) | 15 | 2 2 3 3 4 5 | 3–5 | 1,15 s | 1–3 | skarb: 1,5 punktu |

Im więcej życia ma potwór na początku walki, tym mniej czasu na unik, ale nigdy mniej niż 1,15 s. Rany go nie przyspieszają ani nie spowalniają.

Utopiec pływa w kałuży na środku komnaty i nigdy z niej nie wychodzi. Kto go zabije, ma 15 sekund na narysowanie kłódki; może próbować kilka razy. Potem wybiera gracza, którego nią zamknie. Zamknięty nie rzuca zaklęć, nie czyta zwojów i nie używa umiejętności postaci. Kłódka jest w grze tylko jedna: nowa zdejmuje poprzednią. Znika też po uzdrowieniu. Kto gra sam, kłódki nie dostaje.

Unikniesz wszystkich ataków: zaczynasz walkę. Pomylisz klawisz albo nie zdążysz: zaczyna potwór. Potem rzucacie na zmianę.

### Zaklęcia

Każdy zwój zajmuje miejsce w plecaku i działa raz (tylko Czarna dama zachowuje te, którymi rani potwora).

| Zaklęcie | W walce | Poza walką, za 1 ruch |
| --- | --- | --- |
| zaklęcie bólu (z biesa) | zabiera potworowi 2 punkty życia | nie działa |
| czar śmierci (z licha) | zabiera potworowi 3 punkty życia | trafia innego gracza: zabiera mu 1 punkt życia i nakłada udrękę |
| zwój ozdrowienia (z wąpierza) | uciekasz jako nietoperz, a potwór zostaje | lecisz jako nietoperz do najbliższego źródła albo na start |

- Ofiary czaru śmierci nie wybierasz. Losuje ją gra spośród innych graczy, którzy stoją na nogach, a im bliżej ktoś jest, tym większą ma szansę. We dwoje zawsze jest to drugi gracz.
- *Udręka* zabiera 1 punkt życia na początku każdej tury przeklętego gracza. Zdejmuje ją źródło, płytka startowa, zwój ozdrowienia albo omdlenie. Mała czaszka przy życiu i punktach pokazuje, kogo dręczy.
- Przemianę i początek lotu widzisz z zewnątrz, a potem kamera wlatuje w nietoperza i dalej lecisz jego oczami.
- Nietoperz ląduje przy źródle i wraca do własnej postaci: ma pełne życie, a strach, panika i udręka znikają.
- Celny cios ogłusza potwora: kręci mu się w głowie i skacze z nogi na nogę. Kto ma zaklęcie, ma wtedy 10 sekund, żeby je dorzucić. Gdy wybierze zwój, czas na rysowanie liczy się od nowa, ale tylko raz na każdy zwój. Bez zaklęcia potwór od razu oddaje cios.
- Na pergaminie trzeba jedną kreską narysować znak, od S do K. Kto oderwie rękę przed K, zaczyna od nowa. Gdy pokryje się w co najmniej 50%, pergamin płonie, a zaklęcie działa. Liczy się kierunek, a zbędne kreski obniżają wynik.
- Nieudany znak nie zużywa ani zaklęcia, ani ruchu. W walce można próbować, dopóki nie minie czas, a poza nią bez pośpiechu.

### Broń

- Sztylety dodają do rzutu 1, miecz 2, a topór 3. Miecz rozpierdolu dodaje 5, ale nie leży nigdzie w lochu: może go zespawać tylko pies spawacz.
- Są na nią dwa osobne miejsca (Czarna dama, Papug i pies spawacz mają jedno). Premie z obu się sumują.
- Gdy oba są zajęte, `E` nad bronią otwiera okno zamiany. Wyrzucona broń zostaje na ziemi i każdy może ją podnieść.

### Światło i świeca

- Komnaty są przeważnie ciemne: pochodnie płoną mniej więcej w co siódmej, a w korytarzach w co trzecim. Tak jest w „lochu"; inne ustawienie światła to zmienia. W „ciemności" nie świecą nawet źródła.
- W niektórych ciemnych komnatach wieje silny wiatr i gasi świecę.
- Zapalisz ją na płytce startowej, w każdej komnacie i w każdym korytarzu z pochodniami oraz od płonącej świecy gracza, który stoi na tym samym polu. Nie kosztuje to ruchu.

### Wystrój

Loch wygląda jak wielkie gniazdo: ceglany i omszały, ale leżą w nim siano, gniazda, szkielety pisklaków i ptasie kupy. Rzadko trafia się napis na murze, na przykład „ZEBER WAS WIDZI” albo „UCIEKAJ”. To tylko ozdoby.

### Strach, panika i zjawy

- Strach (0–10) rośnie po każdym przejściu na ciemną płytkę o tyle, ile płytek dzieli Cię od najbliższych pochodni. Z zapaloną świecą rośnie cztery razy wolniej. Wejście na płytkę z pochodniami zabiera 3 punkty strachu.
- Im większy strach, tym więcej zwidów. Nic nie robią, tylko straszą.
- Przy 10 punktach każdy Twój atak jest słabszy o 1, zanim doliczysz premię z broni. Jedynka bez broni w ręce to pudło.
- Dopiero wtedy ładuje się też drugi pasek, panika: o jedną piątą za każde przejście na ciemną płytkę. Wejście w światło od razu go opróżnia.
- Przy pełnym strachu mniej więcej co piąte takie przejście zwabia zjawę. Najpierw miga wykrzyknik: z lewej, z prawej albo za Tobą.
- Masz 2 sekundy, żeby na niego spojrzeć, a przy pełnej panice 1,7 sekundy. Wystarczy, że będzie najwyżej 35 stopni od środka ekranu. Jeśli nie zdążysz, tracisz 1 punkt życia.
- Jeśli zdążysz, zjawa i tak wyskoczy, ale możesz zrobić uniki jak przed szczurem. Czas na każdy skraca się wraz z paniką z 2 sekund do 1. Udane: nic Ci nie robi. Nieudane: tracisz 1 punkt życia.

### Mapa

Jasne płytki to miejsca z pochodniami, ciemne to miejsca bez światła, niebieskie to komnaty, w których wieje, a turkusowe to pola rozświetlone przez Szamankę. Na mapie widać też graczy, żywe potwory, skrzynie, leżące przedmioty, źródła i teleporty. Legenda jest w dużej mapie pod `M`. Otwiera się ona zawsze na aktywnym graczu, którego pole ma żółtą ramkę.

W samym lochu przejścia też się różnią: nieodkryte okala fioletowy wir iskier, zawalone jest zabite deskami i sypie się z niego pył, a przez wolne prowadzą ślady butów. Tak samo jest ze znakiem na podłodze: fioletowa strzałka, czerwony krzyżyk i zielona strzałka. Na mapie nieodkryte przejście jest fioletowe, a zawał czerwony.

## Strojenie

Wszystkie liczby są w `src/game/config.ts`. Najczęściej przydadzą się:

| Stała | Co zmienia |
| --- | --- |
| `MONSTERS`, `WEAPON_BONUS` | życie, kostki, uniki i liczba klawiszy naraz oraz premie z broni |
| `SPELLS`, `STUN_TIME`, `SPELL_ACCURACY`, `SPELL_FINISH` | obrażenia zaklęć, czas ogłuszenia, wymagane pokrycie znaku i jak blisko K trzeba dojechać |
| `CURSE` | ile życia zabiera czar śmierci i udręka |
| `REACTION` | ile czasu na unik daje potwór, ile zabiera każdy punkt jego życia i ile zostaje zawsze |
| `SIZES`, `BOSS_AFTER` | ile razy większy jest loch i po jakiej części odkrytych płytek może się pojawić Zeber |
| `TREASURE`, `pace` w `MONSTERS` | ile punktów daje skarb Zebera i ile razy dłuższe ma ruchy |
| `PANIC_STEP`, `SCARE_TIME`, `FEAR_PENALTY` | jak szybko rośnie panika, ile daje czasu i o ile strach osłabia ataki |
| `DEFAULT_WORLD` | domyślne ustawienia świata |
| `LIGHTS` | jak często trafia się światło przy każdym ustawieniu |
| `TILE_LIMITS`, `SPRINGS` | ile jest korytarzy i komnat oraz ile miejsc na korytarze zajmują źródła |
| `CHESTS`, `count` w `MONSTERS` | ile jest skrzyń i każdego potwora; razem tyle, ile zwykłych komnat |
| `WIND_CHANCE`, `PORTAL_CHANCE` | jak często trafia się wiatr i teleport |
| `SCARE_CHANCE` | jak często w totalnym lęku pojawia się zjawa |
| `PROWL_STEPS` | do ilu pól na turę przechodzą potwory przy każdej agresywności |
| `BOT` | jak często bot myli uniki i znaki, dostrzega zjawy i rzuca czar śmierci |
| `CRAWL_STEPS`, `FENCER_DIE`, `FORESEEN_TILES`, `GLOW_REACH` | umiejętności Kmicica i Szamanki |
| `BEAST_DIE`, `BEAST_KILLS`, `PREY_HP` | kostka bestii, ilu przeciwników ją budzi i przy ilu życiach czuje krew gracza |
| `GHOST_DIE`, `SPELL_TIME_BONUS` | kostka Czarnej damy i dodatkowy czas za każde jej udane zaklęcie |
| `HERO_RULES`, `HANGOVER` | ruchy i miejsca w plecaku każdej postaci oraz długość kaca bestii |
| `RIDE`, `RUBBLE` | jazda Wernyhory, gruz i kopanie |
| `POSSESSION`, `REVIVAL`, `AFTER_FLIGHT` | ruchy w opętanym ciele, po wstaniu Kmicica i po locie Papuga |
| `WELDS`, `BURN` | co z czego spawa pies spawacz i jak długo płonie potwór |
| `LOCK_TIME`, `SLOWNESS` | czas na kłódkę i ile ruchów zabiera spowolnienie |
| `PARADE` | długość intra |
| `BAYONET`, `SHOT_DAMAGE`, `RAPID`, `PERCH_HEAL` | umiejętności Papuga |
| `FINISHERS`, `FINISH` | ile ciosów ma wykończeniówka i jak szybko lecą klawisze |
| `drinks` w `MONSTERS`, `FEAR_CANDLE` | ile życia odzyskuje Zeber i o ile świeca spowalnia strach |
| `WALK_SPEED`, `TURN_SPEED`, `MOUSE_QUARTER`, `GAZE` | szybkość chodzenia i kamery oraz zasięg spojrzenia |
| `DURATION` | długość animacji |

Ziarno sprayu ustawia się w `src/render/shaders.ts`: `GRAIN` na murach i podłodze, `DROPLET` w dymie. Większa liczba to grubsze ziarno.

Adres z ziarnem, np. `http://localhost:5173/?seed=819`, daje przy tych samych wyborach zawsze ten sam loch i te same rzuty. Przydaje się do powtarzania sytuacji.

## Gdzie co jest

- `src/game/` – zasady gry, bez grafiki; decyzje bota i to, jak długo się namyśla, są w `bot.ts`
- `src/render/` – kamera, mury, światło, walka, zjawy i rysunki; programy karty graficznej są w `shaders.ts`
- `src/ui/` – okna i elementy ekranu
- `src/audio/` – dźwięk: `sounds.ts` to przepisy na dźwięki i ich głośność, `score.ts` mówi, co i kiedy gra, a `mixer.ts` je tworzy

Postacie i potwory to modele 3D zbudowane w kodzie: gracze w `figures.ts`, potwory w `monsters.ts`, broń w `armory.ts`. Łowcę i bestię buduje `hunter.ts`, a części wspólne dla wszystkich postaci są w `body.ts`. Przebieg egzorcyzmu i cofający się zegar są w `exorcism.ts`, a okna łowów i rabunku w `src/ui/HuntPanel.tsx` i `src/ui/LootWindow.tsx`. Dłonie gracza i świeca w widoku z oczu są w `hands.ts`, a płomień świecy zostaje rysunkiem (`drawFlame` w `sprites.ts`). Modele rysuje `model.ts`: dzieli światło na kilka tonów i dodaje obrys, żeby wyglądały jak ruchomy rysunek w pikselach gry. Znaki zaklęć i ocena rysunku są w `src/game/spells.ts`, a pergamin i animacje w `src/render/spells.ts`. Nietoperza rysuje `src/render/bat.ts`, a jego trasę liczy `flightOf` w `walking.ts`. Wyrwę w murze, którą widzi Czarna dama, rysuje `src/render/breach.ts`, a to, jak często krzyczy i ma tiki, ustawia `fitAt` w `figures.ts`. Zamek ze zdjęcia, skarpę i upadek po „Graj” rysuje `src/render/castle.ts`, a przyciski są w `src/ui/TitleScreen.tsx`. Wybór postaci nad workiem i mruganie przy przebudzeniu rysuje `src/render/rite.ts`. Okno ustawień świata jest w `src/ui/WorldChoice.tsx`, a trasy potworów liczą `prowlPaths` i `huntPath` w `src/game/dungeon.ts`. Podgląd cudzej tury ustawia `src/render/spectator.ts`, ruchy oglądanej postaci są w `acting.ts`, a latające oko w `eye.ts`. Upadek, wstawanie, oberwanie, uniki i mruganie leżącego są w `src/render/poses.ts`: każdy ruch ma tam wersję z zewnątrz i z oczu gracza, a `DODGES` mówi, jakie uniki robi która postać. Gdy system ma włączone ograniczanie animacji, obraz nie obraca się przy przewrocie, a leżący nie mruga. Zeber, jego skok w twarz, zasłony z piór i skarb są w `src/render/zeber.ts`, a okno z wynikiem w `src/ui/FinaleWindow.tsx`. To, kiedy wystawia głowę, przelatują wrony i gdzie na ścianach siedzi, ustala `src/render/haunting.ts`. Ciosy, rozrywanie i ujęcia wykończeniówek są w `src/render/finisher.ts`, a pas z klawiszami w `src/ui/FinishLane.tsx`. Papuga buduje `src/render/papug.ts`, Wernyhorę i zeberopodobnego `wernyhora.ts`, psa spawacza `spawacz.ts`, krasnala `krasnal.ts`, a utopca `utopiec.ts` (jego kałużę `puddle.ts`). Księga klątw i wybór ofiary są w `src/ui/HexWindow.tsx`. Intro rysuje `parade.ts`, pierwsze wejścia potworów `entrance.ts`, gniazda i siano `nest.ts`, a napisy na murach `graffiti.ts`. Żeby podmienić potwora, zmień jego wpis w `MONSTERS` w `src/render/monsters.ts`.
