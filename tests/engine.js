/* Testy silnika Diamencików (JavaScriptCore). */
(function () {
  const E = globalThis.DM.E;
  let passed = 0, failed = 0;
  const ok = (c, msg) => { if (c) passed++; else { failed++; print('✗ ' + msg); } };
  const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + ' — oczekiwano ' + JSON.stringify(b) + ', jest ' + JSON.stringify(a));

  /** Plansza testowa: tło bez trójek z kolorów 3..6, nadpisane polami z `put` ({ 'x,y': 'c' | 'R1' | 'C1' | 'B1' | 'S' }). */
  function board(put, n) {
    const s = E.newGame({ seed: 1, colors: n || 7 });
    let id = 1;
    s.cells = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s.cells.push({ id: id++, c: 3 + ((x + 2 * y) % 4), s: 0 });
    for (const k in put) {
      const [x, y] = k.split(',').map(Number), v = put[k];
      const g = s.cells[y * 8 + x];
      if (v === 'S') { g.c = -1; g.s = E.STAR; }
      else if (/^[RCB]/.test(v)) { g.s = { R: E.ROW, C: E.COL, B: E.BOMB }[v[0]]; g.c = +v.slice(1); }
      else g.c = +v;
    }
    s.nextId = id;
    return s;
  }
  const at = (x, y) => y * 8 + x;
  const full = (s) => s.cells.every((g) => g && typeof g.id === 'number');
  const unique = (s) => new Set(s.cells.map((g) => g.id)).size === 64;

  // --- nowa gra ---
  {
    const s = E.newGame({ seed: 42, level: 'easy' });
    ok(full(s) && unique(s), 'nowa plansza pełna, id unikalne');
    eq(E.findGroups(s.cells).length, 0, 'nowa plansza bez gotowych trójek');
    ok(E.hasMove(s), 'nowa plansza ma ruch');
    eq([s.n, s.shufflesLeft], [7, 3], 'klasyczny łatwy: 7 kolorów i 3 tasowania');
    eq([E.newGame({ mode: 'timed', level: 'easy', seed: 3 }).n, E.newGame({ mode: 'timed', level: 'easy', seed: 3 }).time], [6, 120], 'na czas łatwy: 6 kolorów, 120 s');
    eq(E.newGame({ seed: 42 }).cells.map((g) => g.c), s.cells.map((g) => g.c), 'to samo ziarno – ta sama plansza');
    eq(E.newGame({ seed: 1, level: 'hard' }).n, 7, 'trudny: 7 kolorów');
  }

  // --- tło testowe ---
  {
    const s = board({});
    eq(E.findGroups(s.cells).length, 0, 'tło testowe bez trójek');
  }

  // --- grupy ---
  {
    let g = E.findGroups(board({ '0,0': '0', '1,0': '0', '2,0': '0' }).cells);
    eq([g.length, g[0].kind, g[0].size], [1, E.NONE, 3], 'trójka w poziomie');
    g = E.findGroups(board({ '2,1': '1', '3,1': '1', '4,1': '1', '5,1': '1' }).cells);
    eq([g[0].kind, g[0].size], [E.ROW, 4], 'czwórka w poziomie → ROW');
    g = E.findGroups(board({ '4,2': '1', '4,3': '1', '4,4': '1', '4,5': '1' }).cells);
    eq(g[0].kind, E.COL, 'czwórka w pionie → COL');
    g = E.findGroups(board({ '1,1': '2', '2,1': '2', '3,1': '2', '1,2': '2', '1,3': '2' }).cells);
    eq([g.length, g[0].kind, g[0].size, g[0].at], [1, E.BOMB, 5, at(1, 1)], 'układ L → BOMB w narożniku');
    g = E.findGroups(board({ '0,3': '2', '1,3': '2', '2,3': '2', '3,3': '2', '4,3': '2' }).cells);
    eq([g[0].kind, g[0].at], [E.STAR, at(2, 3)], 'piątka → gwiazda w środku');
  }

  // --- zamiany ---
  {
    const s = board({ '0,0': '0', '1,0': '0', '3,0': '0' });
    ok(!E.canSwap(s, at(0, 0), at(2, 0)), 'zamiana niesąsiednich pól niedozwolona');
    ok(!E.canSwap(s, at(0, 1), at(1, 1)), 'zamiana bez dopasowania niedozwolona');
    const before = JSON.stringify(s.cells);
    eq(E.swap(s, at(0, 1), at(1, 1)).ok, false, 'nieudana zamiana zwraca ok: false');
    eq(JSON.stringify(s.cells), before, 'nieudana zamiana nie zmienia planszy');
    ok(E.canSwap(s, at(2, 0), at(3, 0)), 'zamiana dająca trójkę dozwolona');
    const r = E.swap(s, at(2, 0), at(3, 0));
    ok(r.ok && r.steps.length >= 1, 'udana zamiana');
    eq(r.steps[0].clear.length, 3, 'zdjęte trzy kamienie');
    eq(r.steps[0].points, 30, 'trójka za 30 punktów');
    ok(full(s) && unique(s), 'po ruchu plansza pełna');
    eq(E.findGroups(s.cells).length, 0, 'po ruchu brak trójek');
    eq(s.moves, 1, 'licznik ruchów');
    // spadanie: kamienie nad zdjętymi nie istnieją (wiersz 0), więc są tylko nowe
    eq(r.steps[0].spawn.length, 3, 'trzy nowe kamienie');
    ok(r.steps[0].spawn.every((p) => p.from === -1), 'nowe kamienie spadają z wysokości jednego pola');
  }
  {
    // spadanie kamieni z góry
    const s = board({ '0,5': '0', '1,5': '0', '3,5': '0' });
    const above = s.cells[at(2, 4)].id;
    const r = E.swap(s, at(2, 5), at(3, 5));
    const f = r.steps[0].fall.find((p) => p.id === above);
    ok(f && f.from === at(2, 4) && f.to === at(2, 5), 'kamień nad dziurą spada o jedno pole');
  }

  // --- tworzenie kamieni specjalnych ---
  {
    const s = board({ '0,2': '1', '1,2': '1', '2,2': '1', '4,2': '1' });
    const r = E.swap(s, at(3, 2), at(4, 2));
    const c = r.steps[0].create[0];
    eq([c.i, c.s, c.c], [at(3, 2), E.ROW, 1], 'czwórka tworzy ROW na przesuniętym polu');
    eq(s.made.row, 1, 'licznik kamieni specjalnych');
    eq(r.steps[0].points, (4 * 10 + 20), 'punkty za czwórkę z premią');
  }
  {
    const s = board({ '0,4': '2', '1,4': '2', '3,4': '2', '4,4': '2', '2,5': '2' });
    const r = E.swap(s, at(2, 4), at(2, 5));
    eq(r.steps[0].create[0].s, E.STAR, 'piątka tworzy gwiazdę');
    eq(r.steps[0].create[0].c, -1, 'gwiazda nie ma koloru');
  }

  // --- działanie kamieni specjalnych ---
  {
    const s = board({ '0,3': '0', '1,3': '0', '2,3': 'R1', '3,3': '0' });
    // ustaw ROW w wierszu 6, który zostanie trafiony trójką
    const t = board({ '0,6': '0', '1,6': 'R0', '3,6': '0' });
    const r = E.swap(t, at(2, 6), at(3, 6));
    ok(r.steps[0].clear.length >= 8, 'ROW czyści cały wiersz');
    ok(r.steps[0].effects.some((e) => e.k === 'row' && e.y === 6), 'efekt wiersza w kroku');
    ok(s, '');
  }
  {
    const t = board({ '5,0': '0', '5,1': 'C0', '5,3': '0', '4,2': '0' });
    // zamiana (4,2)↔(5,2): kolumna 5 ma 0,C0,0 (po zamianie), trafienie COL
    const r = E.swap(t, at(4, 2), at(5, 2));
    ok(r.ok, 'zamiana z kolumną');
    ok(r.steps[0].effects.some((e) => e.k === 'col' && e.x === 5), 'COL czyści kolumnę');
    ok(r.steps[0].clear.filter((p) => p.i % 8 === 5).length === 8, 'cała kolumna zdjęta');
  }
  {
    const t = board({ '3,3': '0', '4,3': 'B0', '6,3': '0' });
    const r = E.swap(t, at(5, 3), at(6, 3));
    ok(r.steps[0].effects.some((e) => e.k === 'area' && e.r === 1), 'bomba wybucha');
    ok(r.steps[0].clear.length >= 9, 'bomba czyści 3×3');
  }
  {
    const t = board({ '3,3': 'S' });
    const colr = t.cells[at(4, 3)].c;
    const cnt = t.cells.filter((g) => g.c === colr).length;
    ok(E.canSwap(t, at(3, 3), at(4, 3)), 'gwiazdę można zamienić z każdym kamieniem');
    const r = E.swap(t, at(3, 3), at(4, 3));
    eq(r.steps[0].clear.length, cnt + 1, 'gwiazda zdejmuje wszystkie kamienie koloru');
    ok(r.steps[0].effects[0].k === 'color' && r.steps[0].effects[0].c === colr, 'efekt koloru');
  }
  {
    const t = board({ '3,3': 'R0', '4,3': 'C1' });
    ok(E.canSwap(t, at(3, 3), at(4, 3)), 'dwa kamienie specjalne zawsze można zamienić');
    const r = E.swap(t, at(3, 3), at(4, 3));
    eq(r.steps[0].clear.length, 15, 'dwie linie: krzyż wiersz + kolumna');
  }
  {
    const t = board({ '3,3': 'B0', '4,3': 'B1' });
    const r = E.swap(t, at(3, 3), at(4, 3));
    eq(r.steps[0].clear.length, 25, 'dwie bomby: wybuch 5×5');
  }
  {
    const t = board({ '3,3': 'B0', '4,3': 'R1' });
    const r = E.swap(t, at(3, 3), at(4, 3));
    ok(r.steps[0].clear.length >= 3 * 8 + 3 * 8 - 9, 'bomba + linia: trzy wiersze i trzy kolumny');
  }
  {
    const t = board({ '3,3': 'S', '4,3': 'S' });
    const r = E.swap(t, at(3, 3), at(4, 3));
    eq(r.steps[0].clear.length, 64, 'dwie gwiazdy czyszczą planszę');
  }
  {
    const t = board({ '3,3': 'S', '4,3': 'B1', '0,0': '1', '7,7': '1' });
    const r = E.swap(t, at(3, 3), at(4, 3));
    ok(r.steps[0].effects.filter((e) => e.k === 'area').length === 3 && r.steps[0].clear.length >= 4 + 4 + 9, 'gwiazda + bomba: bomby z całego koloru');
  }

  // --- kaskady i punkty ---
  {
    const s = E.newGame({ seed: 7, level: 'medium' });
    let total = 0;
    for (let k = 0; k < 30 && !s.over; k++) {
      const m = E.allMoves(s)[0];
      const before = s.score;
      const r = E.swap(s, m[0], m[1]);
      total += r.steps.reduce((a, st) => a + (st.points || 0), 0);
      ok(s.score - before === r.points, 'punkty ruchu równe sumie kroków');
      r.steps.forEach((st, i) => { if (st.cascade) ok(st.cascade === i + 1, 'numer kaskady'); });
    }
    eq(s.score, total, 'wynik równy sumie punktów');
  }

  // --- brak ruchów ---
  {
    const s = board({});
    // szachownica 2×2 z czterech kolorów nie ma żadnego ruchu
    s.cells.forEach((g, i) => { g.c = (i % 2) + 2 * (((i / 8) | 0) % 2); g.s = 0; });
    ok(!E.hasMove(s), 'plansza bez ruchu rozpoznana');
    const sh = E.shuffle(s);
    ok(E.hasMove(s) && E.findGroups(s.cells).length === 0, 'tasowanie daje ruch bez gotowych trójek');
    ok(sh.shuffle.every((p) => p.to >= 0), 'tasowanie zachowuje kamienie');
  }
  {
    // koniec gry klasycznej bez tasowań
    const s = board({ '0,0': '0', '1,0': '0', '3,0': '0' });
    s.cells.forEach((g, i) => { if (i >= 8) { g.c = (i % 2) + 2 * (((i / 8) | 0) % 2) + 3; g.s = 0; } });
    s.shufflesLeft = 0; s.mode = 'classic';
    s.n = 7;
    const r = E.swap(s, at(2, 0), at(3, 0));
    ok(r.ok, 'ostatni ruch');
    ok(s.over === !E.hasMove(s), 'koniec gry wtedy i tylko wtedy, gdy brak ruchu');
  }

  // --- długie losowe partie: niezmienniki ---
  {
    let bad = 0, overs = 0, shuffles = 0, moves = 0;
    for (let g = 0; g < 120; g++) {
      const lv = ['easy', 'medium', 'hard'][g % 3];
      const s = E.newGame({ seed: 1000 + g, level: lv, mode: g % 2 ? 'timed' : 'classic' });
      let rs = 5000 + g;
      const rr = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
      for (let k = 0; k < 150 && !s.over; k++) {
        const ms = E.allMoves(s);
        if (!ms.length) { bad++; break; }
        const m = ms[Math.floor(rr() * ms.length)];
        const r = E.swap(s, m[0], m[1]);
        moves++;
        if (!r.ok || !full(s) || !unique(s) || E.findGroups(s.cells).length) bad++;
        if (!s.over && !E.hasMove(s)) bad++;
        if (r.steps.some((st) => st.shuffle)) shuffles++;
        if (s.over && s.mode === 'timed') bad++;
      }
      if (s.over) overs++;
      // zapis i odczyt
      const c = E.clone(s);
      if (JSON.stringify(c) !== JSON.stringify(s)) bad++;
    }
    eq(bad, 0, 'niezmienniki w ' + moves + ' losowych ruchach (tasowań: ' + shuffles + ', końców: ' + overs + ')');
  }

  // --- wyzwania ---
  {
    const C = E.CHALLENGES;
    eq(C.length, 30, '30 wyzwań');
    let badDef = 0;
    C.forEach((d, k) => {
      if (!(d.moves >= 10 && d.moves <= 40)) badDef++;
      if (!(d.stars[0] > 0 && d.stars[1] > d.stars[0])) badDef++;
      if (!d.goals.length || (d.colors !== 6 && d.colors !== 7)) badDef++;
      if (d.goals.some((g) => g.t === 'ice') !== !!d.ice) badDef++;
      if (d.ice && (d.ice.length !== 8 || d.ice.some((r) => !/^[.12]{8}$/.test(r)))) badDef++;
      if (d.goals.some((g) => g.t === 'color' && !(g.c >= 0 && g.c < d.colors))) badDef++;
    });
    eq(badDef, 0, 'definicje wyzwań poprawne');

    const s = E.newGame({ mode: 'goals', level: 3, seed: 5 });
    eq([s.mode, s.level, s.movesLeft, s.maxMoves, s.n], ['goals', 3, C[3].moves, C[3].moves, C[3].colors], 'nowe wyzwanie: tryb, poziom, ruchy, kolory');
    eq([s.goals[0].t, s.goals[0].n, s.goals[0].got], ['ice', 8, 0], 'cel lodu liczy pola lodu');
    ok(E.findGroups(s.cells).length === 0 && E.hasMove(s), 'plansza wyzwania bez trójek i z ruchem');
    eq(E.newGame({ mode: 'goals', level: 99, seed: 1 }).level, 29, 'numer poziomu przycięty do zakresu');
  }
  /** Plansza testowa wyzwania: tło jak board(), cele i lód z def. */
  function gboard(def, put) {
    const g = E.newGame({ mode: 'goals', def, seed: 1, colors: 7 });
    const b = board(put);
    g.cells = b.cells; g.nextId = b.nextId; g.n = 7;
    return g;
  }
  {
    // trójka rubinów w dolnym wierszu: zamiana (2,7)↔(3,7)
    const put = { '0,7': '0', '1,7': '0', '3,7': '0' };
    const s = gboard({ moves: 5, goals: [{ t: 'color', c: 0, n: 3 }], stars: [500, 900] }, put);
    const r = E.swap(s, at(2, 7), at(3, 7));
    ok(r.ok, 'ruch w wyzwaniu');
    eq([s.won, s.over, s.movesLeft, s.bonus], [true, true, 4, 4 * E.MOVE_BONUS], 'cel spełniony: wygrana, premia za 4 ruchy');
    eq(r.steps[r.steps.length - 1], { over: true, won: true, bonus: 400, movesLeft: 4 }, 'ostatni krok: wygrana');
    eq(r.steps[0].goals, [3], 'krok niesie postęp celów');
    ok(s.score >= 30 + 400, 'premia doliczona do wyniku');
    eq(E.starsFor(s), s.score >= 900 ? 3 : s.score >= 500 ? 2 : 1, 'gwiazdki według progów');
    eq(E.canSwap(s, at(0, 0), at(1, 0)), false, 'po wygranej nie ma ruchów');
  }
  {
    const put = { '0,7': '0', '1,7': '0', '3,7': '0' };
    const s = gboard({ moves: 1, goals: [{ t: 'color', c: 0, n: 60 }], stars: [500, 900] }, put);
    const r = E.swap(s, at(2, 7), at(3, 7));
    eq([s.won, s.over, s.movesLeft, E.starsFor(s)], [false, true, 0, 0], 'koniec ruchów bez celu: przegrana, 0 gwiazdek');
    eq(r.steps[r.steps.length - 1], { over: true, won: false }, 'ostatni krok: przegrana');
  }
  {
    // gruby lód pod trójką: jedno uderzenie zdejmuje warstwę
    const ice = ['........', '........', '........', '........', '........', '........', '........', '2221....'];
    const put = { '0,7': '0', '1,7': '0', '3,7': '0' };
    const s = gboard({ moves: 9, goals: [{ t: 'ice' }], ice, stars: [500, 900] }, put);
    eq(s.goals[0].n, 7, 'cel lodu = suma warstw');
    const r = E.swap(s, at(2, 7), at(3, 7));
    eq(s.ice.slice(56, 60), [1, 1, 1, 1], 'po trójce gruby lód cieńszy, lód pod (3,7) nietknięty');
    eq(r.steps[0].ice.map((q) => q.i).sort((a, b) => a - b), [56, 57, 58], 'krok podaje skruszone pola');
    eq(s.goals[0].got, 3, 'postęp lodu');
    ok(!s.over && s.movesLeft === 8, 'gra trwa');
  }
  {
    // cel: kamień liniowy (4 w poziomie)
    const put = { '0,7': '0', '1,7': '0', '3,7': '0', '2,6': '0' };
    const s = gboard({ moves: 9, goals: [{ t: 'line', n: 1 }], stars: [500, 900] }, put);
    E.swap(s, at(2, 6), at(2, 7));
    eq([s.made.row, s.goals[0].got, s.won], [1, 1, true], 'kamień liniowy liczy się do celu');
  }
  {
    // podpowiedź woli ruch, który kruszy lód
    const ice = ['........', '........', '........', '........', '........', '........', '........', '111.....'];
    const put = { '0,7': '0', '1,7': '0', '3,7': '0', '5,0': '1', '6,0': '1', '4,1': '1' };
    const s = gboard({ moves: 9, goals: [{ t: 'ice' }], ice, stars: [500, 900] }, put);
    eq(E.hint(s), [at(2, 7), at(3, 7)], 'podpowiedź celuje w lód');
  }
  {
    // każde wyzwanie da się rozegrać do końca bez błędów
    let bad = 0, wins = 0;
    E.CHALLENGES.forEach((d, k) => {
      const s = E.newGame({ mode: 'goals', level: k, seed: 77 + k });
      let n = 0;
      while (!s.over && n++ < 60) {
        const m = E.hint(s);
        if (!m) { bad++; break; }
        const r = E.swap(s, m[0], m[1]);
        if (!r.ok || !full(s) || !unique(s)) bad++;
        if (!s.over && !E.hasMove(s)) bad++;
      }
      if (!s.over || s.moves > d.moves || s.movesLeft < 0) bad++;
      if (s.won) { wins++; if (!E.goalsDone(s) || s.score < s.bonus) bad++; }
      if (JSON.stringify(E.clone(s)) !== JSON.stringify(s)) bad++;
    });
    eq(bad, 0, 'wszystkie wyzwania rozegrane podpowiedziami (wygranych: ' + wins + '/30)');
    ok(wins >= 15, 'podpowiedzi wygrywają większość wyzwań');
  }

  print((failed ? '❌ ' : '✅ ') + 'Diamenciki: ' + passed + ' testów zaliczonych, ' + failed + ' nieudanych');
  if (failed) throw new Error('Testy nieudane');
})();
