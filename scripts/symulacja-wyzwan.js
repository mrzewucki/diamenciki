/*
 * Dobór liczby ruchów i progów gwiazdek dla wyzwań.
 * Uruchomienie: jsc js/engine.js scripts/symulacja-wyzwan.js
 *
 * Gracz w symulacji robi zawsze ruch z podpowiedzi (zna cele). Dla każdego poziomu rozgrywa
 * wiele partii bez limitu i notuje, po ilu ruchach cele są spełnione. Limit ruchów to kwantyl
 * tego rozkładu: na pierwszych poziomach wygrywa ~95% partii, na ostatnich ~55%.
 * Progi gwiazdek: 2★ — mediana wyników wygranych partii, 3★ — 85. percentyl.
 * Wynik wypisuje jako tablicę do wklejenia w CHALLENGES (js/engine.js).
 */
(function () {
  const E = globalThis.DM.E;
  const GAMES = 160, CAP = 150, MAXMOVES = 40;

  const row = (s) => s;
  const blank = '........';
  const ice = (rows) => rows.map(row);
  const fill = (ch) => ch.repeat(8);

  const BASE = [
    { colors: 6, goals: [{ t: 'color', c: 0, n: 15 }] },
    { colors: 6, goals: [{ t: 'color', c: 4, n: 20 }, { t: 'color', c: 3, n: 20 }] },
    { colors: 6, goals: [{ t: 'score', n: 1500 }] },
    { colors: 6, goals: [{ t: 'ice' }], ice: ice([blank, blank, blank, '..1111..', '..1111..', blank, blank, blank]) },
    { colors: 6, goals: [{ t: 'line', n: 3 }] },
    { colors: 6, goals: [{ t: 'color', c: 1, n: 20 }, { t: 'ice' }], ice: ice([blank, blank, blank, blank, blank, blank, '.111111.', blank]) },
    { colors: 6, goals: [{ t: 'bomb', n: 1 }, { t: 'color', c: 2, n: 15 }] },
    { colors: 6, goals: [{ t: 'ice' }], ice: ice([blank, blank, blank, blank, blank, '.11..11.', '.11..11.', blank]) },
    { colors: 6, goals: [{ t: 'color', c: 2, n: 25 }, { t: 'color', c: 5, n: 25 }] },
    { colors: 6, goals: [{ t: 'line', n: 2 }, { t: 'bomb', n: 1 }] },
    { colors: 7, goals: [{ t: 'color', c: 0, n: 15 }, { t: 'color', c: 3, n: 15 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, '..1111..', '..1221..', '..1221..', '..1111..', blank, blank]) },
    { colors: 7, goals: [{ t: 'line', n: 2 }, { t: 'score', n: 2000 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, '..1111..', '..1111..', blank, blank, blank, blank, blank]) },
    { colors: 7, goals: [{ t: 'color', c: 6, n: 15 }, { t: 'bomb', n: 1 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, blank, '.111111.', '.111111.', blank, blank, blank]) },
    { colors: 7, goals: [{ t: 'color', c: 1, n: 20 }, { t: 'color', c: 2, n: 20 }, { t: 'color', c: 4, n: 20 }] },
    { colors: 7, goals: [{ t: 'line', n: 2 }, { t: 'bomb', n: 1 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, fill('1'), fill('1'), blank, blank, blank, blank]) },
    { colors: 6, goals: [{ t: 'star', n: 1 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, blank, '..2222..', '..2222..', blank, blank, blank]) },
    { colors: 7, goals: [{ t: 'score', n: 2000 }] },
    { colors: 7, goals: [{ t: 'bomb', n: 1 }, { t: 'line', n: 1 }, { t: 'color', c: 5, n: 20 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, blank, blank, '.111111.', '.111111.', '.111111.', blank]) },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, blank, '111..111', '111..111', blank, blank, blank]) },
    { colors: 7, goals: [{ t: 'color', c: 0, n: 25 }, { t: 'color', c: 4, n: 25 }] },
    { colors: 7, goals: [{ t: 'line', n: 3 }, { t: 'bomb', n: 1 }, { t: 'color', c: 2, n: 20 }] },
    { colors: 7, goals: [{ t: 'ice' }], ice: ice([blank, blank, '.111111.', '.112211.', '.112211.', '.111111.', blank, blank]) },
    { colors: 7, goals: [{ t: 'ice' }, { t: 'color', c: 3, n: 20 }], ice: ice([blank, blank, blank, blank, blank, '.111111.', '.111111.', blank]) },
    { colors: 7, goals: [{ t: 'ice' }, { t: 'bomb', n: 1 }], ice: ice([blank, blank, blank, '..2222..', '..2222..', '..2222..', '..2222..', blank]) },
  ];

  const q = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.ceil(p * arr.length) - 1))];
  const r100 = (v) => Math.round(v / 100) * 100;

  const out = [];
  BASE.forEach((def, k) => {
    const runs = [];
    for (let g = 0; g < GAMES; g++) {
      const s = E.newGame({ mode: 'goals', def: Object.assign({ moves: CAP }, def), seed: 1000 * k + g + 7 });
      const trace = []; // wynik po każdym ruchu
      while (!s.over) {
        const m = E.hint(s);
        if (!m) break;
        E.swap(s, m[0], m[1]);
        trace.push(s.score - (s.won ? s.bonus : 0));
      }
      runs.push(s.won ? { used: s.moves, trace } : { used: Infinity, trace });
    }
    const used = runs.map((r) => r.used).sort((a, b) => a - b);
    const target = 0.95 - 0.4 * (k / (BASE.length - 1));
    let moves = q(used, target);
    if (!isFinite(moves)) moves = CAP;
    moves = Math.max(10, Math.min(MAXMOVES, moves));
    const wins = runs.filter((r) => r.used <= moves).map((r) => r.trace[r.used - 1] + (moves - r.used) * E.MOVE_BONUS).sort((a, b) => a - b);
    const winRate = wins.length / GAMES;
    let s2 = r100(q(wins, 0.5)), s3 = r100(q(wins, 0.85));
    if (s3 <= s2) s3 = s2 + 500;
    const med = q(used.filter(isFinite), 0.5);
    print('// ' + (k + 1) + ': ruchy ' + moves + ', mediana potrzebnych ' + med + ', wygrane ' + Math.round(100 * winRate) + '% (cel ' + Math.round(100 * target) + '%), gwiazdki ' + s2 + '/' + s3);
    const d = { colors: def.colors, moves, goals: def.goals };
    if (def.ice) d.ice = def.ice;
    d.stars = [s2, s3];
    out.push(d);
  });
  print('');
  for (const d of out) {
    print('    { colors: ' + d.colors + ', moves: ' + d.moves + ', goals: ' + JSON.stringify(d.goals).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,/g, ', ') +
      (d.ice ? ',\n      ice: ' + JSON.stringify(d.ice).replace(/"/g, "'").replace(/,/g, ', ') + ',\n     ' : ',') + ' stars: [' + d.stars.join(', ') + '] },');
  }
})();
