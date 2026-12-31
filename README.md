# Diamenciki

Gra logiczna na iPhone’a: zamieniasz sąsiednie kamienie, żeby ułożyć trzy lub więcej takich samych w rzędzie albo w kolumnie.
Działa w Safari i po dodaniu do ekranu początkowego także bez internetu (PWA).

Zagraj: https://mrzewucki.github.io/diamenciki/

## Tryby i poziomy

- **Klasyczny**: bez limitu czasu. Gra kończy się, gdy na planszy nie ma już żadnego ruchu.
  Wszystkie poziomy mają 7 kolorów. Poziom określa, ile razy plansza zostanie przetasowana, zanim brak ruchu zakończy grę: łatwy 3 razy, średni raz, trudny wcale.
- **Na czas**: zdobywasz punkty, aż skończy się czas. Łatwy ma 120 s i 6 kolorów, średni 90 s i 7 kolorów, trudny 60 s i 7 kolorów.
  Czas rusza po pierwszym ruchu. Brak ruchu nie kończy gry, bo plansza tasuje się sama.
- **Wyzwania**: 30 kolejnych poziomów z limitem ruchów i celami. Ukończenie poziomu odblokowuje następny.
  - Cele: zbić określoną liczbę kamieni danego koloru, skruszyć lód, utworzyć kamienie liniowe, bomby lub gwiazdę, zdobyć punkty.
  - Lód leży pod kamieniami i pęka, gdy zbijesz kamień, który na nim stoi. Gruby lód trzeba uderzyć dwa razy.
  - Za każdy niewykorzystany ruch jest +100 pkt. Za wynik dostajesz od 1 do 3 gwiazdek.
  - 💡 w wyzwaniach podpowiada ruchy, które przybliżają do celów.

Liczby kolorów dobrano symulacją rozgrywki. Przy 7 kolorach partia klasyczna trwa zwykle 50–100 ruchów na jedno tasowanie, przy 6 kolorach setki ruchów.

Limity ruchów i progi gwiazdek w wyzwaniach też pochodzą z symulacji (`scripts/symulacja-wyzwan.js`).
Gracz w symulacji zawsze wybiera ruch z podpowiedzi. Na pierwszych poziomach wygrywa około 95% partii, na ostatnich około 55%.
Dwie gwiazdki dostaje się za wynik powyżej mediany wygranych partii, trzy za wynik powyżej 85. percentyla.
Uwaga przy projektowaniu nowych poziomów: lód w dolnych rzędach i w rogach kruszy się kilka razy wolniej niż na środku planszy.

## Zasady

- Ruch jest dozwolony, jeśli powstaje trójka. Wyjątkiem są gwiazda i para kamieni specjalnych, które można zamienić zawsze.
- Kamienie specjalne:
  - 4 w poziomie dają kamień czyszczący wiersz;
  - 4 w pionie dają kamień czyszczący kolumnę;
  - układ L albo T daje bombę, która wybucha w polu 3×3;
  - 5 w linii daje tęczową gwiazdę, która usuwa wszystkie kamienie jednego koloru.
- Połączenia kamieni specjalnych:
  - dwie linie czyszczą krzyż;
  - linia z bombą czyści trzy wiersze i trzy kolumny;
  - dwie bomby dają wybuch 5×5;
  - gwiazda z kamieniem specjalnym zmienia cały kolor w takie kamienie;
  - dwie gwiazdy czyszczą całą planszę.
- Punkty: 10 za kamień plus premie za czwórki, układy L/T i piątki. Wszystko jest mnożone przez numer fali kaskady.
- 💡 pokazuje najlepszy ruch według silnika. Po 7 s bez ruchu podpowiedź pojawia się sama, co można wyłączyć w ustawieniach.
- Przerwana gra zapisuje się sama. Rozpoczęcie nowej gry kończy przerwaną i zapisuje ją w statystykach.

Każdy kolor ma inny kształt (ośmiokąt, poduszka, romb, szmaragd, koło, trójkąt, sześciokąt), więc kamienie da się rozróżnić także bez rozróżniania barw.
Grafika jest rysowana w kodzie na canvasie, gra nie używa plików graficznych ani dźwięku.

## Pliki

| Plik | Zawartość |
|---|---|
| `js/engine.js` | Silnik: plansza, dopasowania, kamienie specjalne, kaskady, tasowanie, podpowiedź, wyzwania (`CHALLENGES`). Bez interfejsu, losowanie z ziarnem w stanie |
| `js/gems.js` | Rysowanie kamieni (kształty, fasety, połysk) z pamięcią podręczną obrazków |
| `js/board.js` | Plansza na canvasie: animacje kroków silnika, efekty, cząsteczki, sterowanie palcem |
| `js/store.js` | Zapis w localStorage: ustawienia, statystyki, rekordy, postęp wyzwań, przerwana gra |
| `js/ui.js` | Ekrany i przebieg partii (menu, nowa gra, plansza, pauza, wynik, rekordy, statystyki, zasady, ustawienia) |
| `css/style.css` | Wygląd i motywy (Noc, Ocean, Śliwka) |
| `sw.js` | Działanie bez internetu. Przy każdym wydaniu zmień `CACHE` |
| `scripts/symulacja-wyzwan.js` | Dobór ruchów i progów gwiazdek dla wyzwań: `jsc js/engine.js scripts/symulacja-wyzwan.js` (ok. 40 s), wynik wkleja się do `CHALLENGES` w silniku |
| `scripts/ikona.html` | Generator ikony (otwórz w Chrome i zrób zrzut 512×512) |
| `scripts/serwer.sh` | Serwer w sieci domowej do grania na iPhonie |
| `tests/engine.js` | Testy silnika |

## Testy

```sh
./tests/run.sh
```

Testy uruchamia JavaScriptCore, czyli silnik JS Safari, bez instalowania czegokolwiek. Sprawdzają reguły, kamienie specjalne i połączenia,
punkty i kaskady, tasowanie, koniec gry, wyzwania (cele, lód, wygrana i przegrana, rozegranie wszystkich 30 poziomów)
oraz niezmienniki w tysiącach losowych ruchów.

## Wersje

Numer wersji jest w `js/ui.js` (`VERSION`) i w `sw.js` (`CACHE`). Przy każdym wydaniu zmień oba.
