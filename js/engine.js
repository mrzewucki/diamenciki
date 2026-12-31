/*
 * Diamenciki — zasady gry (bez interfejsu).
 *
 * Plansza 8×8, indeks pola i = y * 8 + x (y = 0 to górny wiersz).
 * Kamień: { id, c, s } — c to kolor 0..6 (gwiazda ma c = -1), s to rodzaj:
 *   0 zwykły, 1 ROW (czyści wiersz), 2 COL (czyści kolumnę), 3 BOMB (wybuch 3×3),
 *   4 STAR (gwiazda: usuwa wszystkie kamienie jednego koloru).
 * Powstają z dopasowań: 4 w poziomie → ROW, 4 w pionie → COL, układ L/T → BOMB,
 * 5 w linii → STAR.
 *
 * Ruch zwraca listę kroków (kaskad) do animacji:
 *   { cascade, clear: [{ i, id, c, s }], effects: [...], create: [{ i, id, c, s }],
 *     fall: [{ id, from, to }], spawn: [{ id, i, c, s, from }], points }
 * oraz ewentualnie krok tasowania { shuffle: [{ id, from, to }] }.
 * Losowość pochodzi z ziarna zapisanego w stanie, więc partię da się zapisać i odtworzyć.
 */
(function (G) {
  'use strict';

  const W = 8, H = 8, N = W * H;
  const NONE = 0, ROW = 1, COL = 2, BOMB = 3, STAR = 4;
  const MODES = { classic: 'Klasyczny', timed: 'Na czas', goals: 'Wyzwania' };
  const LEVEL_NAMES = { easy: 'łatwy', medium: 'średni', hard: 'trudny' };
  /**
   * Poziomy według trybu. colors — liczba kolorów, shuffles — darmowe tasowania, gdy zabraknie ruchu
   * (w trybie klasycznym; potem koniec gry), time — sekundy w trybie na czas (tasowania bez limitu).
   * Symulacja: przy 7 kolorach partia klasyczna trwa zwykle 50–100 ruchów na tasowanie, przy 6 — setki.
   */
  const LEVELS = {
    classic: {
      easy: { colors: 7, shuffles: 3 },
      medium: { colors: 7, shuffles: 1 },
      hard: { colors: 7, shuffles: 0 },
    },
    timed: {
      easy: { colors: 6, time: 120 },
      medium: { colors: 7, time: 90 },
      hard: { colors: 7, time: 60 },
    },
  };
  const COLOR_NAMES = ['rubiny', 'bursztyny', 'cytryny', 'szmaragdy', 'szafiry', 'ametysty', 'perły'];

  /*
   * Wyzwania: kolejne poziomy z limitem ruchów i celami.
   * Cel: { t: 'color', c, n } zbij n kamieni koloru c · { t: 'ice' } skrusz cały lód ·
   *      { t: 'score', n } zdobądź n punktów · { t: 'line' | 'bomb' | 'star', n } utwórz n takich kamieni.
   * ice — 8 wierszy po 8 znaków: '.' brak lodu, '1' lód, '2' gruby lód (dwa uderzenia).
   * stars — progi punktów na 2 i 3 gwiazdki (z premią za niewykorzystane ruchy).
   * Ruchy i progi dobrane symulacją (scripts/symulacja-wyzwan.js).
   */
  const MOVE_BONUS = 100;
  const CHALLENGES = [
    { colors: 6, moves: 22, goals: [{t: 'color', c: 0, n: 15}], stars: [2100, 2700] },
    { colors: 6, moves: 31, goals: [{t: 'color', c: 4, n: 20}, {t: 'color', c: 3, n: 20}], stars: [3200, 4100] },
    { colors: 6, moves: 28, goals: [{t: 'score', n: 1500}], stars: [2700, 3500] },
    { colors: 6, moves: 21, goals: [{t: 'ice'}],
      ice: ['........', '........', '........', '..1111..', '..1111..', '........', '........', '........'],
      stars: [2100, 2800] },
    { colors: 6, moves: 24, goals: [{t: 'line', n: 3}], stars: [2300, 2700] },
    { colors: 6, moves: 40, goals: [{t: 'color', c: 1, n: 20}, {t: 'ice'}],
      ice: ['........', '........', '........', '........', '........', '........', '.111111.', '........'],
      stars: [4200, 5000] },
    { colors: 6, moves: 40, goals: [{t: 'bomb', n: 1}, {t: 'color', c: 2, n: 15}], stars: [4100, 4700] },
    { colors: 6, moves: 40, goals: [{t: 'ice'}],
      ice: ['........', '........', '........', '........', '........', '.11..11.', '.11..11.', '........'],
      stars: [4100, 4900] },
    { colors: 6, moves: 34, goals: [{t: 'color', c: 2, n: 25}, {t: 'color', c: 5, n: 25}], stars: [3500, 4400] },
    { colors: 6, moves: 35, goals: [{t: 'line', n: 2}, {t: 'bomb', n: 1}], stars: [3500, 4300] },
    { colors: 7, moves: 31, goals: [{t: 'color', c: 0, n: 15}, {t: 'color', c: 3, n: 15}], stars: [2400, 3000] },
    { colors: 7, moves: 39, goals: [{t: 'ice'}],
      ice: ['........', '........', '..1111..', '..1221..', '..1221..', '..1111..', '........', '........'],
      stars: [3300, 3900] },
    { colors: 7, moves: 40, goals: [{t: 'line', n: 2}, {t: 'score', n: 2000}], stars: [3000, 3900] },
    { colors: 7, moves: 15, goals: [{t: 'ice'}],
      ice: ['........', '..1111..', '..1111..', '........', '........', '........', '........', '........'],
      stars: [1200, 1400] },
    { colors: 7, moves: 40, goals: [{t: 'color', c: 6, n: 15}, {t: 'bomb', n: 1}], stars: [3200, 3900] },
    { colors: 7, moves: 28, goals: [{t: 'ice'}],
      ice: ['........', '........', '........', '.111111.', '.111111.', '........', '........', '........'],
      stars: [2400, 2900] },
    { colors: 7, moves: 39, goals: [{t: 'color', c: 1, n: 20}, {t: 'color', c: 2, n: 20}, {t: 'color', c: 4, n: 20}], stars: [3000, 3900] },
    { colors: 7, moves: 40, goals: [{t: 'line', n: 2}, {t: 'bomb', n: 1}], stars: [3300, 4000] },
    { colors: 7, moves: 37, goals: [{t: 'ice'}],
      ice: ['........', '........', '11111111', '11111111', '........', '........', '........', '........'],
      stars: [3000, 3700] },
    { colors: 6, moves: 40, goals: [{t: 'star', n: 1}], stars: [4000, 4600] },
    { colors: 7, moves: 29, goals: [{t: 'ice'}],
      ice: ['........', '........', '........', '..2222..', '..2222..', '........', '........', '........'],
      stars: [2500, 3100] },
    { colors: 7, moves: 36, goals: [{t: 'score', n: 2000}], stars: [2700, 3500] },
    { colors: 7, moves: 40, goals: [{t: 'bomb', n: 1}, {t: 'line', n: 1}, {t: 'color', c: 5, n: 20}], stars: [3200, 4200] },
    { colors: 7, moves: 40, goals: [{t: 'ice'}],
      ice: ['........', '........', '........', '........', '.111111.', '.111111.', '.111111.', '........'],
      stars: [3600, 4300] },
    { colors: 7, moves: 37, goals: [{t: 'ice'}],
      ice: ['........', '........', '........', '111..111', '111..111', '........', '........', '........'],
      stars: [3000, 3600] },
    { colors: 7, moves: 40, goals: [{t: 'color', c: 0, n: 25}, {t: 'color', c: 4, n: 25}], stars: [2900, 3700] },
    { colors: 7, moves: 40, goals: [{t: 'line', n: 3}, {t: 'bomb', n: 1}, {t: 'color', c: 2, n: 20}], stars: [3300, 4100] },
    { colors: 7, moves: 36, goals: [{t: 'ice'}],
      ice: ['........', '........', '.111111.', '.112211.', '.112211.', '.111111.', '........', '........'],
      stars: [3100, 3500] },
    { colors: 7, moves: 40, goals: [{t: 'ice'}, {t: 'color', c: 3, n: 20}],
      ice: ['........', '........', '........', '........', '........', '.111111.', '.111111.', '........'],
      stars: [3100, 4100] },
    { colors: 7, moves: 40, goals: [{t: 'ice'}, {t: 'bomb', n: 1}],
      ice: ['........', '........', '........', '..2222..', '..2222..', '..2222..', '..2222..', '........'],
      stars: [3500, 4200] },
  ];
  const GOAL_NAMES = { line: 'kamienie liniowe', bomb: 'bomby', star: 'gwiazdy', score: 'punkty', ice: 'lód' };

  const xOf = (i) => i % W, yOf = (i) => (i / W) | 0;
  const adjacent = (a, b) => a >= 0 && b >= 0 && a < N && b < N &&
    ((yOf(a) === yOf(b) && Math.abs(a - b) === 1) || Math.abs(a - b) === W);

  /* ---------------- losowanie z ziarnem (mulberry32) ---------------- */
  function rnd(s) {
    let t = (s.seed = (s.seed + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rint = (s, n) => Math.floor(rnd(s) * n);

  const gem = (s, c, sp) => ({ id: s.nextId++, c, s: sp || NONE });
  const col = (cells, i) => (cells[i] ? cells[i].c : -2);

  /* ---------------- dopasowania ---------------- */

  /** Czy kamień na polu i jest częścią trójki (sprawdza tylko jego wiersz i kolumnę). */
  function matchAt(cells, i) {
    const c = col(cells, i);
    if (c < 0) return false;
    const x = xOf(i), y = yOf(i);
    let a = x, b = x;
    while (a > 0 && col(cells, i - (x - a) - 1) === c) a--;
    while (b < W - 1 && col(cells, i + (b - x) + 1) === c) b++;
    if (b - a >= 2) return true;
    a = y; b = y;
    while (a > 0 && col(cells, (a - 1) * W + x) === c) a--;
    while (b < H - 1 && col(cells, (b + 1) * W + x) === c) b++;
    return b - a >= 2;
  }

  /** Wszystkie serie ≥3 połączone w grupy (L/T to jedna grupa). */
  function findGroups(cells) {
    const runs = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W;) {
        const c = col(cells, y * W + x);
        let e = x + 1;
        while (e < W && c >= 0 && col(cells, y * W + e) === c) e++;
        if (c >= 0 && e - x >= 3) runs.push({ dir: 'h', cells: Array.from({ length: e - x }, (_, k) => y * W + x + k) });
        x = e;
      }
    }
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < H;) {
        const c = col(cells, y * W + x);
        let e = y + 1;
        while (e < H && c >= 0 && col(cells, e * W + x) === c) e++;
        if (c >= 0 && e - y >= 3) runs.push({ dir: 'v', cells: Array.from({ length: e - y }, (_, k) => (y + k) * W + x) });
        y = e;
      }
    }
    // łączenie serii o wspólnych polach
    const groups = [];
    for (const r of runs) {
      const hit = groups.filter((g) => r.cells.some((i) => g.set.has(i)));
      const g = { set: new Set(r.cells), runs: [r] };
      for (const h of hit) {
        h.set.forEach((i) => g.set.add(i));
        g.runs.push(...h.runs);
        groups.splice(groups.indexOf(h), 1);
      }
      groups.push(g);
    }
    for (const g of groups) {
      const maxLen = Math.max(...g.runs.map((r) => r.cells.length));
      const hasH = g.runs.some((r) => r.dir === 'h'), hasV = g.runs.some((r) => r.dir === 'v');
      g.kind = maxLen >= 5 ? STAR : hasH && hasV ? BOMB : maxLen === 4 ? (hasH ? ROW : COL) : NONE;
      g.size = g.set.size;
      g.c = col(cells, g.runs[0].cells[0]);
      // pole dla nowego kamienia: przecięcie serii (L/T) albo środek najdłuższej serii
      if (g.kind === BOMB) {
        const h = g.runs.find((r) => r.dir === 'h'), v = g.runs.find((r) => r.dir === 'v');
        g.at = h.cells.find((i) => v.cells.includes(i));
        if (g.at === undefined) g.at = h.cells[1];
      } else {
        const r = g.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
        g.at = r.cells[(r.cells.length - 1) >> 1];
      }
    }
    return groups;
  }

  /* ---------------- nowa plansza ---------------- */

  function fillRandom(s) {
    for (let i = 0; i < N; i++) {
      let c, tries = 0;
      do {
        c = rint(s, s.n);
        s.cells[i] = { id: 0, c, s: NONE };
      } while (matchAt(s.cells, i) && ++tries < 50);
      s.cells[i] = gem(s, c);
    }
  }

  function newGame(opts) {
    opts = opts || {};
    if (opts.mode === 'goals') return newChallenge(opts);
    const mode = opts.mode === 'timed' ? 'timed' : 'classic';
    const level = LEVELS[mode][opts.level] ? opts.level : 'easy';
    const L = LEVELS[mode][level];
    const s = {
      mode,
      level,
      n: opts.colors || L.colors,
      seed: (opts.seed === undefined ? Math.floor(Math.random() * 4294967296) : opts.seed) >>> 0,
      nextId: 1,
      cells: new Array(N).fill(null),
      score: 0,
      moves: 0,
      gems: 0,
      bestCascade: 0,
      bestMove: 0,
      made: { row: 0, col: 0, bomb: 0, star: 0 },
      shufflesLeft: L.shuffles || 0,
      time: L.time || 0,
      shuffles: 0,
      over: false,
    };
    let tries = 0;
    do fillRandom(s); while (!hasMove(s) && ++tries < 100);
    return s;
  }

  /** Wyzwanie nr opts.level (0..). opts.def podmienia definicję (testy, symulacja). */
  function newChallenge(opts) {
    const idx = Math.max(0, Math.min(CHALLENGES.length - 1, opts.level | 0));
    const L = opts.def || CHALLENGES[idx];
    const ice = new Array(N).fill(0);
    if (L.ice) L.ice.forEach((row, y) => { for (let x = 0; x < W; x++) ice[y * W + x] = +row[x] || 0; });
    const s = {
      mode: 'goals',
      level: idx,
      n: opts.colors || L.colors,
      seed: (opts.seed === undefined ? Math.floor(Math.random() * 4294967296) : opts.seed) >>> 0,
      nextId: 1,
      cells: new Array(N).fill(null),
      score: 0,
      moves: 0,
      gems: 0,
      bestCascade: 0,
      bestMove: 0,
      made: { row: 0, col: 0, bomb: 0, star: 0 },
      shufflesLeft: 0,
      time: 0,
      shuffles: 0,
      over: false,
      movesLeft: L.moves,
      maxMoves: L.moves,
      ice,
      goals: L.goals.map((g) => Object.assign({}, g, { n: g.t === 'ice' ? ice.reduce((a, b) => a + b, 0) : g.n, got: 0 })),
      stars: (L.stars || [0, 0]).slice(),
      won: false,
      bonus: 0,
    };
    let tries = 0;
    do fillRandom(s); while (!hasMove(s) && ++tries < 100);
    return s;
  }

  /** Aktualizuje postęp celów (po każdej kaskadzie). */
  function updateGoals(s) {
    if (!s.goals) return;
    for (const g of s.goals) {
      if (g.t === 'score') g.got = Math.min(g.n, s.score);
      else if (g.t === 'line') g.got = Math.min(g.n, s.made.row + s.made.col);
      else if (g.t === 'bomb') g.got = Math.min(g.n, s.made.bomb);
      else if (g.t === 'star') g.got = Math.min(g.n, s.made.star);
      else if (g.t === 'ice') g.got = g.n - s.ice.reduce((a, b) => a + b, 0);
      // 'color' liczy step()
    }
  }
  const goalsDone = (s) => s.goals.every((g) => g.got >= g.n);

  /** Gwiazdki za wynik wyzwania (0, gdy nieukończone). */
  function starsFor(s) {
    if (!s.won) return 0;
    return s.score >= s.stars[1] ? 3 : s.score >= s.stars[0] ? 2 : 1;
  }

  const clone = (s) => JSON.parse(JSON.stringify(s));

  /* ---------------- ruchy ---------------- */

  /** Czy zamiana pól a i b jest dozwolona (daje dopasowanie albo łączy kamienie specjalne). */
  function canSwap(s, a, b) {
    if (s.over || !adjacent(a, b)) return false;
    const A = s.cells[a], B = s.cells[b];
    if (!A || !B) return false;
    if (A.s === STAR || B.s === STAR) return true;
    if (A.s && B.s) return true;
    if (A.c === B.c) return false;
    s.cells[a] = B; s.cells[b] = A;
    const ok = matchAt(s.cells, a) || matchAt(s.cells, b);
    s.cells[a] = A; s.cells[b] = B;
    return ok;
  }

  /** Wszystkie dozwolone zamiany [a, b] (a < b). */
  function allMoves(s) {
    const out = [];
    for (let i = 0; i < N; i++) {
      if (xOf(i) < W - 1 && canSwap(s, i, i + 1)) out.push([i, i + 1]);
      if (yOf(i) < H - 1 && canSwap(s, i, i + W)) out.push([i, i + W]);
    }
    return out;
  }

  function hasMove(s) {
    for (let i = 0; i < N; i++) {
      if (xOf(i) < W - 1 && canSwap(s, i, i + 1)) return true;
      if (yOf(i) < H - 1 && canSwap(s, i, i + W)) return true;
    }
    return false;
  }

  /** Najczęstszy kolor na planszy (cel gwiazdy trafionej przez inny efekt). */
  function commonColor(s) {
    const cnt = new Array(s.n).fill(0);
    for (const g of s.cells) if (g && g.c >= 0) cnt[g.c]++;
    let best = 0;
    for (let c = 1; c < s.n; c++) if (cnt[c] > cnt[best]) best = c;
    return best;
  }

  /** Pola objęte efektem. */
  function effectCells(e) {
    const out = [];
    if (e.k === 'row') for (let x = 0; x < W; x++) out.push(e.y * W + x);
    else if (e.k === 'col') for (let y = 0; y < H; y++) out.push(y * W + e.x);
    else if (e.k === 'area') {
      for (let y = e.y - e.r; y <= e.y + e.r; y++) {
        for (let x = e.x - e.r; x <= e.x + e.r; x++) if (x >= 0 && x < W && y >= 0 && y < H) out.push(y * W + x);
      }
    }
    return out;
  }

  /** Efekt kamienia specjalnego, który znika z pola i. */
  function gemEffect(s, i, g) {
    const x = xOf(i), y = yOf(i);
    if (g.s === ROW) return { k: 'row', x, y, from: i };
    if (g.s === COL) return { k: 'col', x, y, from: i };
    if (g.s === BOMB) return { k: 'area', x, y, r: 1, from: i };
    if (g.s === STAR) return { k: 'color', c: commonColor(s), x, y, from: i };
    return null;
  }

  /**
   * Jedna kaskada: czyści pola z `start`, rozszerza o efekty kamieni specjalnych,
   * tworzy nowe kamienie, opuszcza kamienie i dosypuje nowe.
   */
  function step(s, start, creations, cascade, effects, bonus) {
    const clear = new Set(start);
    const protect = new Set(creations.map((k) => k.i));
    const used = new Set();
    const queue = [...clear];
    effects = effects || [];
    const addEffect = (e) => {
      effects.push(e);
      const cells = e.k === 'color'
        ? s.cells.map((g, j) => (g && g.c === e.c ? j : -1)).filter((j) => j >= 0)
        : effectCells(e);
      for (const j of cells) if (!clear.has(j) && !protect.has(j) && s.cells[j]) { clear.add(j); queue.push(j); }
    };
    for (const e of effects.splice(0)) addEffect(e);
    while (queue.length) {
      const i = queue.shift();
      const g = s.cells[i];
      if (!g || !g.s || used.has(g.id)) continue;
      used.add(g.id);
      const e = gemEffect(s, i, g);
      if (e) addEffect(e);
    }
    const st = { cascade, clear: [], effects, create: [], fall: [], spawn: [], points: 0 };
    for (const i of clear) {
      const g = s.cells[i];
      if (!g) continue;
      st.clear.push({ i, id: g.id, c: g.c, s: g.s });
      s.cells[i] = null;
      if (s.ice && s.ice[i] > 0) { s.ice[i]--; (st.ice || (st.ice = [])).push({ i, v: s.ice[i] }); }
      if (s.goals && g.c >= 0) for (const q of s.goals) if (q.t === 'color' && q.c === g.c && q.got < q.n) q.got++;
    }
    for (const k of creations) {
      const g = gem(s, k.c, k.s);
      s.cells[k.i] = g;
      st.create.push({ i: k.i, id: g.id, c: g.c, s: g.s });
      s.made[['', 'row', 'col', 'bomb', 'star'][k.s]]++;
    }
    st.points = (st.clear.length * 10 + (bonus || 0)) * cascade;
    s.score += st.points;
    s.gems += st.clear.length;
    if (s.goals) { updateGoals(s); st.goals = s.goals.map((q) => q.got); }
    gravity(s, st);
    return st;
  }

  function gravity(s, st) {
    for (let x = 0; x < W; x++) {
      let to = H - 1;
      for (let y = H - 1; y >= 0; y--) {
        const i = y * W + x, g = s.cells[i];
        if (!g) continue;
        if (y !== to) {
          s.cells[to * W + x] = g;
          s.cells[i] = null;
          st.fall.push({ id: g.id, from: i, to: to * W + x });
        }
        to--;
      }
      const k = to + 1; // tyle pustych pól na górze
      for (let y = to; y >= 0; y--) {
        const g = gem(s, rint(s, s.n));
        s.cells[y * W + x] = g;
        st.spawn.push({ id: g.id, i: y * W + x, c: g.c, s: g.s, from: y - k });
      }
    }
  }

  const GROUP_BONUS = { [NONE]: 0, [ROW]: 20, [COL]: 20, [BOMB]: 40, [STAR]: 80 };

  /** Kaskady po zamianie, aż plansza się uspokoi. */
  function cascades(s, steps, moved, firstStart, firstEffects) {
    let cascade = steps.length + 1;
    if (firstStart) {
      steps.push(step(s, firstStart, [], cascade++, firstEffects, 0));
    }
    for (;;) {
      const groups = findGroups(s.cells);
      if (!groups.length) break;
      const start = new Set(), creations = [];
      let bonus = 0;
      for (const g of groups) {
        g.set.forEach((i) => start.add(i));
        bonus += GROUP_BONUS[g.kind];
        if (g.kind) {
          let at = moved.find((i) => g.set.has(i));
          if (at === undefined) at = g.at;
          creations.push({ i: at, c: g.kind === STAR ? -1 : g.c, s: g.kind });
        }
      }
      steps.push(step(s, start, creations, cascade++, null, bonus));
      moved = [];
    }
    return steps;
  }

  /**
   * Zamiana kamieni a i b. Zwraca { ok: false } albo { ok: true, steps, points }.
   */
  function swap(s, a, b) {
    if (!canSwap(s, a, b)) return { ok: false };
    const A = s.cells[a], B = s.cells[b];
    s.cells[a] = B; s.cells[b] = A;
    s.moves++;
    const before = s.score;
    const steps = [];
    const xb = xOf(b), yb = yOf(b);
    // gwiazda
    if (A.s === STAR || B.s === STAR) {
      const star = A.s === STAR ? b : a; // po zamianie gwiazda stoi na drugim polu
      const other = star === a ? b : a;
      const O = s.cells[other];
      if (O.s === STAR) {
        cascades(s, steps, [], Array.from({ length: N }, (_, i) => i), [{ k: 'all', x: xb, y: yb, from: star }]);
      } else if (O.s) {
        // gwiazda + kamień specjalny: wszystkie kamienie tego koloru zmieniają się w taki kamień
        const targets = [];
        s.cells[star] = Object.assign({}, s.cells[star], { s: NONE });
        s.cells.forEach((g, i) => {
          if (g && g.c === O.c && i !== other) { g.s = O.s === BOMB ? BOMB : rint(s, 2) ? ROW : COL; targets.push(i); }
        });
        cascades(s, steps, [], [star, other, ...targets], [{ k: 'color', c: O.c, x: xOf(star), y: yOf(star), from: star, turn: O.s }]);
      } else {
        const targets = s.cells.map((g, i) => (g && g.c === O.c ? i : -1)).filter((i) => i >= 0);
        s.cells[star] = Object.assign({}, s.cells[star], { s: NONE }); // gwiazda już zadziałała
        cascades(s, steps, [], [star, ...targets], [{ k: 'color', c: O.c, x: xOf(star), y: yOf(star), from: star }]);
      }
    } else if (A.s && B.s) {
      // połączenie dwóch kamieni specjalnych
      const lines = (g) => g.s === ROW || g.s === COL;
      let eff;
      if (lines(A) && lines(B)) eff = [{ k: 'row', x: xb, y: yb, from: b }, { k: 'col', x: xb, y: yb, from: b }];
      else if (A.s === BOMB && B.s === BOMB) eff = [{ k: 'area', x: xb, y: yb, r: 2, from: b }];
      else {
        eff = [];
        for (let d = -1; d <= 1; d++) {
          if (yb + d >= 0 && yb + d < H) eff.push({ k: 'row', x: xb, y: yb + d, from: b });
          if (xb + d >= 0 && xb + d < W) eff.push({ k: 'col', x: xb + d, y: yb, from: b });
        }
      }
      // oba kamienie już działają razem: zdejmij ich własne efekty
      s.cells[a] = Object.assign({}, s.cells[a], { s: NONE });
      s.cells[b] = Object.assign({}, s.cells[b], { s: NONE });
      cascades(s, steps, [], [a, b], eff);
    } else {
      cascades(s, steps, [a, b]);
    }
    const points = s.score - before;
    s.bestCascade = Math.max(s.bestCascade, steps.length);
    s.bestMove = Math.max(s.bestMove, points);
    if (s.mode === 'goals') {
      s.movesLeft--;
      if (goalsDone(s)) {
        s.won = true;
        s.over = true;
        s.bonus = s.movesLeft * MOVE_BONUS;
        s.score += s.bonus;
        updateGoals(s);
        steps.push({ over: true, won: true, bonus: s.bonus, movesLeft: s.movesLeft });
        return { ok: true, steps, points };
      }
      if (s.movesLeft <= 0) {
        s.over = true;
        steps.push({ over: true, won: false });
        return { ok: true, steps, points };
      }
    }
    const sh = settle(s);
    if (sh) steps.push(sh);
    return { ok: true, steps, points };
  }

  /** Po ruchu: brak ruchów → tasowanie (w klasycznym ograniczone) albo koniec gry. */
  function settle(s) {
    if (hasMove(s)) return null;
    if (s.mode === 'classic' && s.shufflesLeft <= 0) { s.over = true; return { over: true }; }
    if (s.mode === 'classic') s.shufflesLeft--;
    s.shuffles++;
    return shuffle(s);
  }

  /** Tasuje kamienie tak, żeby nie było gotowych trójek, a był ruch. */
  function shuffle(s) {
    const before = s.cells.map((g) => g.id);
    const gems = s.cells.slice();
    let ok = false;
    for (let t = 0; t < 300 && !ok; t++) {
      for (let i = gems.length - 1; i > 0; i--) {
        const j = rint(s, i + 1);
        [gems[i], gems[j]] = [gems[j], gems[i]];
      }
      s.cells = gems.slice();
      ok = !findGroups(s.cells).length && hasMove(s);
    }
    if (!ok) { // bardzo rzadko: nowe kolory zwykłych kamieni
      let t = 0;
      do fillRandom(s); while (!hasMove(s) && ++t < 100);
    }
    const pos = new Map(s.cells.map((g, i) => [g.id, i]));
    return {
      shuffle: before.map((id, from) => ({ id, from, to: pos.has(id) ? pos.get(id) : -1 })),
      cells: s.cells.map((g) => ({ id: g.id, c: g.c, s: g.s })),
    };
  }

  /** Dodatkowa wartość dopasowania dla celów wyzwania (podpowiedź wskazuje ruchy, które przybliżają do celu). */
  function goalValue(s, g) {
    let v = 0;
    const kindGoal = { [ROW]: 'line', [COL]: 'line', [BOMB]: 'bomb', [STAR]: 'star' }[g.kind];
    for (const q of s.goals) {
      if (q.got >= q.n) continue;
      if (q.t === 'color' && q.c === g.c) v += 3 * g.size;
      if (q.t === 'ice') g.set.forEach((i) => { if (s.ice[i]) v += 6; });
      if (kindGoal && q.t === kindGoal) v += 10;
    }
    return v;
  }

  /** Podpowiedź: ruch dający najwięcej kamieni w pierwszym dopasowaniu (bez losowania). */
  function hint(s) {
    const moves = allMoves(s);
    if (!moves.length) return null;
    let best = null, bestV = -1;
    for (const [a, b] of moves) {
      const A = s.cells[a], B = s.cells[b];
      let v;
      if (A.s === STAR || B.s === STAR) v = 20;
      else if (A.s && B.s) v = 15;
      else {
        s.cells[a] = B; s.cells[b] = A;
        v = findGroups(s.cells).reduce((acc, g) => acc + g.size + (g.kind ? 4 : 0) + (s.goals ? goalValue(s, g) : 0), 0);
        s.cells[a] = A; s.cells[b] = B;
      }
      if (v > bestV) { bestV = v; best = [a, b]; }
    }
    return best;
  }

  G.DM = G.DM || {};
  G.DM.E = {
    W, H, N, NONE, ROW, COL, BOMB, STAR, MODES, LEVELS, LEVEL_NAMES, COLOR_NAMES,
    CHALLENGES, GOAL_NAMES, MOVE_BONUS, starsFor, goalsDone,
    xOf, yOf, adjacent, newGame, clone, matchAt, findGroups, canSwap, allMoves, hasMove, swap, shuffle, hint, rnd,
  };
})(typeof window !== 'undefined' ? window : globalThis);
