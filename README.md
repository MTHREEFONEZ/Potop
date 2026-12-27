# Potop

Prototyp gry o odkrywaniu lochów dla dwóch osób przy jednym komputerze: pseudo-3D z pierwszej osoby, pixelart „ze sprayu". React + Vite, działa lokalnie w przeglądarce.

## Uruchomienie

```
npm install
npm run dev
```

Gra otworzy się pod adresem `http://localhost:5173/`. Obraz rysuje karta graficzna, więc przeglądarka musi obsługiwać WebGL2 (każdy aktualny Chrome, Edge, Firefox i Safari).

## Sterowanie

| Klawisz | Co robi |
| --- | --- |
| `W` / `↑` | krok przed siebie, a w ciemność: wybór płytki |
| `A` `D` / `←` `→` | obrót |
| mysz | przytrzymaj przycisk i przesuń, żeby się obrócić; klucz i skrzynię można kliknąć |
| `1` `2` | wybór jednej z dwóch płytek; nie da się go cofnąć |
| klawisz z ekranu | unik przed szczurem, 2 sekundy na reakcję |
| `Spacja` / `Enter` | rzut kostką |
| `E` | podnieś klucz, otwórz skrzynię, zapal świecę w czerwonym kręgu |
| `T` | oddaj turę |
| `M` | mapa lochu |

## Zasady

- Tura to najwyżej 4 kroki. Obracanie się nic nie kosztuje.
- W nowej komnacie czeka szczur albo skrzynia skarbów.
- Szczur atakuje od 1 do 5 razy. Unikniesz wszystkiego: zaczynasz walkę. Pomylisz klawisz albo nie zdążysz: zaczyna szczur. Potem rzucacie na zmianę.
- Pokonany szczur zostawia klucz. Klucz otwiera skrzynię, a skrzynia daje 1 punkt zwycięstwa i znika.
- Komnaty są przeważnie ciemne: pochodnie płoną mniej więcej w co siódmej, a w korytarzach w co trzecim.
- W niektórych ciemnych komnatach wieje silny wiatr i gasi świecę. Zapalisz ją tylko w czerwonym kręgu na płytce startowej. Nie kosztuje to ruchu.
- Wzrok sięga dwóch płytek w przód. Trzecią kryje mroczna aura, chyba że coś tam świeci: pochodnie albo świeca drugiego gracza.
- Strach (0–10) rośnie po każdym kroku w ciemność o tyle, ile płytek dzieli Cię od najbliższych pochodni. Krok w miejsce z pochodniami zabiera 3 punkty strachu.
- Im większy strach, tym więcej zwidów. Nic nie robią, tylko straszą.
- Przy 10 punktach zaczyna się totalny lęk: każdy następny krok w ciemność zabiera 1 punkt życia.
- Bez życia uciekasz na najbliższe pole bez potwora, padasz i tracisz następną turę, żeby odzyskać 1 punkt życia. Strach spada wtedy do zera.

## Strojenie

Wszystkie liczby (życie szczura, kostki, strach, szanse na komnaty, światło i wiatr, czas na unik, długość animacji) są w `src/game/config.ts`.

Adres z ziarnem, np. `http://localhost:5173/?seed=819`, daje przy tych samych wyborach zawsze ten sam loch i te same rzuty. Przydaje się do powtarzania sytuacji.

## Gdzie co jest

- `src/game/` – zasady gry, bez grafiki
- `src/render/` – kamera, mury, światło, walka, zwidy i rysunki; programy karty graficznej są w `shaders.ts`
- `src/ui/` – okna i elementy ekranu
