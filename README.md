# Potop

Prototyp gry o odkrywaniu lochów dla dwóch osób przy jednym komputerze: pseudo-3D z pierwszej osoby, pixelart „ze sprayu". React + Vite, działa lokalnie w przeglądarce.

## Uruchomienie

```
npm install
npm run dev
```

Gra otworzy się pod adresem `http://localhost:5173/`.

## Sterowanie

| Klawisz | Co robi |
| --- | --- |
| `W` / `↑` | krok przed siebie, a w ciemność: wybór płytki |
| `A` `D` / `←` `→` | obrót |
| mysz | przytrzymaj przycisk i przesuń, żeby się obrócić; klucz i skrzynię można kliknąć |
| `1` `2` | wybór jednej z dwóch płytek (`Esc` – wróć) |
| klawisz z ekranu | unik przed szczurem, 2 sekundy na reakcję |
| `Spacja` / `Enter` | rzut kostką |
| `E` | podnieś klucz, otwórz skrzynię |
| `T` | oddaj turę |
| `M` | mapa lochu |

## Zasady

- Tura to najwyżej 4 kroki. Obracanie się nic nie kosztuje.
- W nowej komnacie czeka szczur albo skrzynia skarbów.
- Szczur atakuje od 1 do 5 razy. Unikniesz wszystkiego: zaczynasz walkę. Pomylisz klawisz albo nie zdążysz: zaczyna szczur. Potem rzucacie na zmianę.
- Pokonany szczur zostawia klucz. Klucz otwiera skrzynię, a skrzynia daje 1 punkt zwycięstwa.
- Bez życia uciekasz na najbliższe pole bez potwora, padasz i tracisz następną turę, żeby odzyskać 1 punkt życia.

## Strojenie

Wszystkie liczby (życie szczura, kostki, szanse na komnaty i światło, czas na unik, długość animacji) są w `src/game/config.ts`.

Adres z ziarnem, np. `http://localhost:5173/?seed=819`, daje przy tych samych wyborach zawsze ten sam loch i te same rzuty. Przydaje się do powtarzania sytuacji.

## Gdzie co jest

- `src/game/` – zasady gry, bez grafiki
- `src/render/` – kamera, spray i rysunki
- `src/ui/` – okna i elementy ekranu
