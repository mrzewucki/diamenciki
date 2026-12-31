/*
 * Diamenciki — ekrany i przebieg partii: menu, nowa gra, plansza, pauza, wynik,
 * rekordy, statystyki, zasady, ustawienia.
 */
(function (G) {
  'use strict';
  const VERSION = '0.2.0';
  const E = G.DM.E, S = G.DM.Store, Board = G.DM.Board, Gems = G.DM.Gems;
  const app = document.getElementById('app');
  const IDLE_HINT_MS = 7000;

  const LEVEL_DESC = {
    classic: {
      easy: 'Gra trwa, dopóki są ruchy. Gdy ich zabraknie, plansza zostanie przetasowana do 3 razy.',
      medium: 'Gra trwa, dopóki są ruchy. Jedno darmowe tasowanie, gdy zabraknie ruchu.',
      hard: 'Bez tasowania: pierwszy brak ruchu kończy grę. Planuj tak, żeby zawsze coś zostało.',
    },
    timed: {
      easy: '2 minuty, 6 kolorów – więcej dopasowań i kaskad.',
      medium: '90 sekund, 7 kolorów.',
      hard: '60 sekund, 7 kolorów. Liczy się każdy ruch.',
    },
  };
  const LV = { easy: 'Łatwy', medium: 'Średni', hard: 'Trudny' };

  let game = null; // { s, board, left, total, last, started, busy, paused, over, idleT, timer, shown }
  let view = { name: 'home', tab: 'classic', lvl: 'easy' };

  const D = () => S.data();
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const clock = (ms) => { const s = Math.ceil(Math.max(0, ms) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const plural = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
  const dateStr = (t) => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
  const modeLabel = (m, l) => (m === 'goals' ? 'Wyzwanie ' + (l + 1) : E.MODES[m] + ' · ' + E.LEVEL_NAMES[l]);
  const TABS = ['classic', 'timed', 'goals'];
  const COLOR_GEN = ['rubinów', 'bursztynów', 'cytryn', 'szmaragdów', 'szafirów', 'ametystów', 'pereł'];
  const starsHTML = (n, cls) => '<span class="stars ' + (cls || '') + '">' + [1, 2, 3].map((k) => '<i class="' + (k <= n ? 'on' : '') + '">★</i>').join('') + '</span>';
  const movesWord = (n) => plural(n, 'ruch', 'ruchy', 'ruchów');

  /* ---------- cele wyzwań ---------- */
  function goalIcon(g) {
    if (g.t === 'color') return gemImg(g.c);
    if (g.t === 'line') return gemImg(4, 1);
    if (g.t === 'bomb') return gemImg(0, 3);
    if (g.t === 'star') return gemImg(-1, 4);
    if (g.t === 'ice') return '<span class="gi ice-ic"></span>';
    return '<span class="gi">🎯</span>';
  }
  function goalText(g) {
    const n = g.n;
    if (g.t === 'color') return 'Zbij ' + n + ' ' + COLOR_GEN[g.c];
    if (g.t === 'ice') return 'Skrusz cały lód (' + n + ' ' + plural(n, 'uderzenie', 'uderzenia', 'uderzeń') + ')';
    if (g.t === 'score') return 'Zdobądź ' + fmt(n) + ' pkt';
    if (g.t === 'line') return 'Utwórz ' + n + ' ' + plural(n, 'kamień liniowy', 'kamienie liniowe', 'kamieni liniowych');
    if (g.t === 'bomb') return 'Utwórz ' + n + ' ' + plural(n, 'bombę', 'bomby', 'bomb');
    return 'Utwórz ' + (n === 1 ? 'gwiazdę' : n + ' ' + plural(n, 'gwiazdę', 'gwiazdy', 'gwiazd'));
  }
  /** Cele poziomu k (z liczbą pól lodu policzoną jak w silniku). */
  function levelGoals(k) {
    const d = E.CHALLENGES[k];
    const ice = d.ice ? d.ice.join('').split('').reduce((a, ch) => a + (+ch || 0), 0) : 0;
    return d.goals.map((g) => Object.assign({}, g, { n: g.t === 'ice' ? ice : g.n }));
  }
  function goalChips(s) {
    return s.goals.map((g, k) => {
      const left = Math.max(0, g.n - g.got);
      return '<div class="goal' + (left ? '' : ' done') + '" data-k="' + k + '">' + goalIcon(g) +
        '<b>' + (left ? (g.t === 'score' ? fmt(left) : left) : '✓') + '</b></div>';
    }).join('');
  }

  function applyTheme() { document.body.className = 'theme-' + (D().settings.theme || 'night'); }

  function show(html) { closeOverlay(); app.innerHTML = html; }
  const header = (title, back) => '<div class="bar"><button class="back" data-act="' + back + '" aria-label="Wstecz">‹</button><h2>' + title + '</h2></div>';

  function overlay(html, cls) {
    closeOverlay();
    const o = document.createElement('div');
    o.className = 'overlay ' + (cls || '');
    o.innerHTML = '<div class="sheet">' + html + '</div>';
    app.appendChild(o);
    return o;
  }
  function closeOverlay() { const o = app.querySelector('.overlay'); if (o) o.remove(); }

  function confirmBox(text, act, label, danger) {
    overlay('<h3>Na pewno?</h3><p>' + text + '</p><div class="btns2"><button class="btn" data-act="closeOv">Anuluj</button>' +
      '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="' + act + '">' + label + '</button></div>', 'center');
  }

  function confetti() {
    const box = document.createElement('div');
    box.className = 'confetti';
    const cols = Gems.PALETTE.map((p) => p[0]);
    for (let k = 0; k < 70; k++) {
      const i = document.createElement('i');
      i.style.left = Math.random() * 100 + '%';
      i.style.background = cols[k % cols.length];
      i.style.animationDuration = 1.6 + Math.random() * 1.8 + 's';
      i.style.animationDelay = Math.random() * 0.6 + 's';
      box.appendChild(i);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4200);
  }

  /* ================= menu ================= */
  function logoHTML() {
    const im = (c, s, cls) => '<img class="' + cls + '" alt="" src="' + Gems.dataURL(c, s, 192) + '">';
    return '<div class="logo"><div class="logo-gems">' + im(4, 0, 'l') + im(0, 0, 'm') + im(3, 0, 'r') + '</div>' +
      '<h1>Diamenciki</h1><p>układaj kamienie</p></div>';
  }

  function home() {
    stopGame();
    view.name = 'home';
    const sv = D().saved;
    show(
      '<div class="menu home">' + logoHTML() +
        '<div class="menu-btns">' +
          (sv ? '<button class="btn primary big" data-act="resume">Kontynuuj<small>' + modeLabel(sv.s.mode, sv.s.level) + ' · ' + fmt(sv.s.score) + ' pkt' +
            (sv.s.mode === 'timed' ? ' · zostało ' + clock(sv.left) : sv.s.mode === 'goals' ? ' · ' + sv.s.movesLeft + ' ' + movesWord(sv.s.movesLeft) : '') + '</small></button>' : '') +
          '<button class="btn ' + (sv ? '' : 'primary big') + '" data-act="setup">Nowa gra</button>' +
          '<div class="row2"><button class="btn" data-act="records">🏆 Rekordy</button><button class="btn" data-act="stats">📊 Statystyki</button></div>' +
          '<div class="row2"><button class="btn" data-act="rules">📖 Zasady</button><button class="btn" data-act="settings">⚙️ Ustawienia</button></div>' +
        '</div>' +
        '<div class="version">wersja ' + VERSION + '</div>' +
      '</div>'
    );
  }

  function setup() {
    view.name = 'setup';
    const st = D().settings;
    const seg = (key, opts) => '<div class="seg">' + opts.map(([v, l]) =>
      '<button class="' + (st[key] === v ? 'on' : '') + '" data-act="set" data-key="' + key + '" data-val="' + v + '">' + l + '</button>').join('') + '</div>';
    const modeSeg = '<div class="field"><span class="label">Tryb</span>' + seg('mode', [['classic', 'Klasyczny'], ['timed', 'Na czas'], ['goals', 'Wyzwania']]) +
      '<small>' + ({
        classic: 'Bez pośpiechu: gra kończy się, gdy zabraknie ruchów.',
        timed: 'Zdobądź jak najwięcej punktów, zanim skończy się czas. Gdy zabraknie ruchów, plansza sama się przetasuje.',
        goals: 'Kolejne poziomy z celami i limitem ruchów. Ukończ poziom, żeby odblokować następny. Gwiazdki za wynik.',
      })[st.mode] + '</small></div>';
    let body;
    if (st.mode === 'goals') {
      const q = D().goals;
      const k = Math.min(st.gLevel | 0, q.unlocked);
      st.gLevel = k;
      const d = E.CHALLENGES[k], b = q.best[k];
      body = modeSeg +
        '<div class="field"><span class="label">Poziom</span><div class="lvgrid">' + E.CHALLENGES.map((_, j) => {
          const lock = j > q.unlocked, bb = q.best[j];
          return '<button class="lvt' + (j === k ? ' on' : '') + (lock ? ' lock' : '') + (bb ? ' won' : '') + '"' + (lock ? ' disabled' : '') +
            ' data-act="set" data-key="gLevel" data-val="' + j + '"><b>' + (lock ? '🔒' : j + 1) + '</b>' + (lock ? '' : starsHTML(bb ? bb.stars : 0, 'mini')) + '</button>';
        }).join('') + '</div></div>' +
        '<div class="field lvinfo"><span class="label">Wyzwanie ' + (k + 1) + ' · ' + d.moves + ' ' + movesWord(d.moves) + (d.colors === 6 ? ' · 6 kolorów' : '') + '</span>' +
          '<ul class="goal-list">' + levelGoals(k).map((g) => '<li>' + goalIcon(g) + '<span>' + goalText(g) + '</span></li>').join('') + '</ul>' +
          '<small>★★ od ' + fmt(d.stars[0]) + ' pkt · ★★★ od ' + fmt(d.stars[1]) + ' pkt. Każdy niewykorzystany ruch to +' + E.MOVE_BONUS + ' pkt.' +
          (b ? ' Twój wynik: <b class="gold">' + fmt(b.score) + '</b> pkt.' : '') + '</small></div>';
    } else {
      const best = D().stats[st.mode][st.level].best;
      body = modeSeg +
        '<div class="field"><span class="label">Poziom</span>' + seg('level', [['easy', 'Łatwy'], ['medium', 'Średni'], ['hard', 'Trudny']]) +
          '<small>' + LEVEL_DESC[st.mode][st.level] + '</small></div>' +
        (best ? '<div class="field"><small>Twój rekord w tym trybie: <b class="gold">' + fmt(best) + '</b> pkt</small></div>' : '');
    }
    show(
      '<div class="page">' + header('Nowa gra', 'home') +
      '<div class="scroll">' + body + '</div>' +
      '<div class="start"><button class="btn primary big" data-act="start">Graj</button></div>' +
      '</div>'
    );
  }

  /* ================= partia ================= */
  function newGame() {
    const st = D().settings;
    const s = st.mode === 'goals' ? E.newGame({ mode: 'goals', level: st.gLevel | 0 }) : E.newGame({ mode: st.mode, level: st.level });
    D().saved = { s, left: s.time * 1000 };
    S.save();
    runGame(D().saved);
  }

  function runGame(sv) {
    stopGame();
    const s = sv.s;
    game = {
      s, board: null, total: s.time * 1000, left: sv.left, last: performance.now(),
      started: s.mode === 'timed' ? sv.left < s.time * 1000 || s.moves > 0 : true,
      busy: false, paused: false, over: false, idleT: 0, timer: 0, shown: s.score,
    };
    view.name = 'game';
    renderGame();
    game.timer = setInterval(tick, 100);
    resetIdle();
  }

  function stopGame() {
    if (!game) return;
    clearInterval(game.timer);
    clearTimeout(game.idleT);
    if (game.board) game.board.destroy();
    game = null;
  }

  function renderGame() {
    const g = game, s = g.s;
    const timed = s.mode === 'timed', goals = s.mode === 'goals';
    const best = goals ? 0 : D().stats[s.mode][s.level].best;
    show(
      '<div class="game">' +
        '<header class="g-top">' +
          '<button class="ic" data-act="pause" aria-label="Menu">☰</button>' +
          '<div class="g-title">' + modeLabel(s.mode, s.level) + '</div>' +
          '<button class="ic" data-act="hint" aria-label="Podpowiedź">💡</button>' +
        '</header>' +
        '<div class="hud">' +
          '<div class="hud-box"><span>Wynik</span><b id="score">' + fmt(g.shown) + '</b></div>' +
          (timed
            ? '<div class="hud-box"><span>Czas</span><b id="time">' + clock(g.left) + '</b></div>'
            : goals
              ? '<div class="hud-box"><span>Ruchy</span><b id="mleft">' + s.movesLeft + '</b></div>'
              : '<div class="hud-box"><span>Ruchy</span><b id="moves">' + s.moves + '</b></div>' +
                '<div class="hud-box"><span>Tasowania</span><b id="shuf">' + s.shufflesLeft + '</b></div>') +
        '</div>' +
        (goals ? '<div class="goals" id="goals">' + goalChips(s) + '</div>' : '') +
        (timed ? '<div class="tbar"><i id="tbar" style="width:' + (100 * g.left / g.total) + '%"></i></div>' : '') +
        '<div class="board-wrap"><canvas id="cv"></canvas></div>' +
        '<div class="g-foot" id="foot">' + (goals ? starFoot(s) : best ? 'Rekord: <b>' + fmt(best) + '</b>' : 'Przesuń kamień palcem na sąsiednie pole') + '</div>' +
      '</div>'
    );
    const cv = document.getElementById('cv');
    g.board = Board.create(cv, { onSwap, onSelect: resetIdle, onStep: goals ? onStep : null });
    layoutBoard();
    g.board.set(s.cells, goals ? s.ice : null);
    if (timed && !g.started) g.board.banner('Czas ruszy po pierwszym ruchu', 1800);
  }

  /** Stopka wyzwania: próg następnej gwiazdki. */
  function starFoot(s) {
    const sc = s.score, st = s.stars;
    if (sc >= st[1]) return starsHTML(3) + ' Wynik na trzy gwiazdki!';
    const k = sc >= st[0] ? 1 : 0;
    return starsHTML(k + 1) + ' od <b>' + fmt(st[k]) + '</b> pkt';
  }

  /** Postęp celów w trakcie animacji (po każdej fali kaskady). */
  function onStep(st) {
    const g = game;
    if (!g || !st.goals) return;
    const box = document.getElementById('goals');
    if (!box) return;
    st.goals.forEach((got, k) => {
      const q = g.s.goals[k], el = box.querySelector('[data-k="' + k + '"]');
      if (!el) return;
      const left = Math.max(0, q.n - got);
      const b = el.querySelector('b');
      const txt = left ? (q.t === 'score' ? fmt(left) : String(left)) : '✓';
      if (b.textContent !== txt) {
        b.textContent = txt;
        el.classList.toggle('done', !left);
        el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
      }
    });
  }

  function layoutBoard() {
    if (!game || !game.board) return;
    const wrap = app.querySelector('.board-wrap');
    if (!wrap) return;
    const w = Math.min(wrap.clientWidth - 12, wrap.clientHeight - 8, 560);
    game.board.layout(Math.max(200, Math.floor(w / 8) * 8));
  }

  function updateHud() {
    const g = game;
    if (!g) return;
    const s = g.s;
    const m = document.getElementById('moves'), sh = document.getElementById('shuf');
    if (m) m.textContent = s.moves;
    if (sh) sh.textContent = s.shufflesLeft;
    const ml = document.getElementById('mleft');
    if (ml) { ml.textContent = s.movesLeft; ml.classList.toggle('low', s.movesLeft <= 5); }
    const gb = document.getElementById('goals');
    if (gb && s.goals) gb.innerHTML = goalChips(s);
    const ft = document.getElementById('foot');
    if (ft && s.goals) ft.innerHTML = starFoot(s);
    // wynik nalicza się płynnie
    const from = g.shown, to = s.score, t0 = performance.now();
    const el = document.getElementById('score');
    const stepF = (now) => {
      if (!game || game !== g) return;
      const t = Math.min(1, (now - t0) / 450);
      g.shown = Math.round(from + (to - from) * t);
      if (el) el.textContent = fmt(g.shown);
      if (t < 1) requestAnimationFrame(stepF);
    };
    requestAnimationFrame(stepF);
  }

  function tick() {
    const g = game;
    if (!g) return;
    const now = performance.now();
    const dt = now - g.last;
    g.last = now;
    if (g.s.mode !== 'timed' || g.over || g.paused || !g.started || document.hidden) return;
    g.left = Math.max(0, g.left - dt);
    const t = document.getElementById('time'), bar = document.getElementById('tbar');
    if (t) { t.textContent = clock(g.left); t.classList.toggle('low', g.left < 10000); }
    if (bar) { bar.style.width = (100 * g.left / g.total) + '%'; bar.classList.toggle('low', g.left < 10000); }
    if (g.left <= 0 && !g.busy) finish('time');
  }

  function persist() {
    if (!game || game.over) return;
    D().saved = { s: game.s, left: game.left };
    S.save();
  }

  function resetIdle() {
    const g = game;
    if (!g) return;
    clearTimeout(g.idleT);
    if (g.board) g.board.clearHint();
    if (!D().settings.autoHint) return;
    g.idleT = setTimeout(() => {
      if (game === g && !g.busy && !g.paused && !g.over && !app.querySelector('.overlay')) g.board.hint(E.hint(g.s));
    }, IDLE_HINT_MS);
  }

  async function onSwap(a, b) {
    const g = game;
    if (!g || g.busy || g.over || g.paused) return;
    if (g.s.mode === 'timed' && g.left <= 0) return;
    resetIdle();
    if (!E.canSwap(g.s, a, b)) { g.board.invalid(a, b); return; }
    if (!g.started) { g.started = true; g.last = performance.now(); }
    g.busy = true;
    const r = E.swap(g.s, a, b);
    persist();
    await g.board.play(r.steps, [a, b]);
    if (game !== g) return;
    g.busy = false;
    updateHud();
    if (r.steps.some((st) => st.shuffle) && g.s.mode === 'classic') {
      g.board.banner(g.s.shufflesLeft ? 'Zostało tasowań: ' + g.s.shufflesLeft : 'To było ostatnie tasowanie', 1500);
    }
    if (g.s.over) return finish(g.s.mode === 'goals' ? (g.s.won ? 'win' : 'lose') : 'moves');
    if (g.s.mode === 'timed' && g.left <= 0) return finish('time');
    resetIdle();
  }

  function finish(reason) {
    const g = game;
    if (!g || g.over) return;
    g.over = true;
    g.s.over = true;
    clearTimeout(g.idleT);
    D().saved = null;
    const s = g.s;
    const specials = s.made.row + s.made.col + s.made.bomb + s.made.star;
    if (s.mode === 'goals') return finishGoals(g, reason, specials);
    const best = D().stats[s.mode][s.level].best;
    const place = S.record({
      mode: s.mode, level: s.level, score: s.score, moves: s.moves, gems: s.gems, specials,
      bestCascade: s.bestCascade, bestMove: s.bestMove, time: s.mode === 'timed' ? s.time : 0,
    });
    updateHud();
    const rec = s.score > best && s.score > 0;
    setTimeout(() => {
      if (game !== g) return;
      overlay(
        '<div class="result-emoji">' + (rec ? '🏆' : reason === 'time' ? '⏱️' : '💎') + '</div>' +
        '<h3>' + ({ time: 'Koniec czasu!', moves: 'Brak ruchów', manual: 'Koniec gry' }[reason]) + '</h3>' +
        '<div class="final">' + fmt(s.score) + '<small>pkt</small></div>' +
        (rec ? '<div class="newrec">Nowy rekord!</div>' : place ? '<div class="newrec soft">Miejsce ' + place + ' na liście rekordów</div>' : '') +
        '<ul class="sumup">' +
          '<li><span>Ruchy</span><b>' + s.moves + '</b></li>' +
          '<li><span>Zbite kamienie</span><b>' + s.gems + '</b></li>' +
          '<li><span>Kamienie specjalne</span><b>' + specials + '</b></li>' +
          '<li><span>Najdłuższa kaskada</span><b>×' + s.bestCascade + '</b></li>' +
          '<li><span>Najlepszy ruch</span><b>' + fmt(s.bestMove) + '</b></li>' +
        '</ul>' +
        '<div class="btns2"><button class="btn" data-act="home">Menu</button><button class="btn primary" data-act="again">Jeszcze raz</button></div>',
        'center'
      );
      if (rec) confetti();
    }, reason === 'time' ? 300 : 700);
  }

  function finishGoals(g, reason, specials) {
    const s = g.s;
    const won = s.won, stars = E.starsFor(s), k = s.level;
    const res = S.recordGoal({
      level: k, won, score: s.score, stars, moves: s.moves, gems: s.gems, specials,
      bestCascade: s.bestCascade, bestMove: s.bestMove, count: E.CHALLENGES.length,
    });
    updateHud();
    const last = k + 1 >= E.CHALLENGES.length;
    setTimeout(() => {
      if (game !== g) return;
      overlay(
        '<div class="result-emoji">' + (won ? (last ? '👑' : '🎉') : '💔') + '</div>' +
        '<h3>' + (won ? 'Wyzwanie ' + (k + 1) + ' ukończone!' : reason === 'manual' ? 'Koniec gry' : 'Zabrakło ruchów') + '</h3>' +
        (won ? starsHTML(stars, 'big') : '') +
        '<div class="final">' + fmt(s.score) + '<small>pkt</small></div>' +
        (won && s.bonus ? '<div class="newrec soft">w tym premia za ' + s.movesLeft + ' ' + movesWord(s.movesLeft) + ': +' + fmt(s.bonus) + '</div>' : '') +
        (won && res.best && !res.first ? '<div class="newrec">Nowy rekord poziomu!</div>' : '') +
        (won ? (last ? '<p>To było ostatnie wyzwanie. Gratulacje! Spróbuj zdobyć wszędzie trzy gwiazdki.</p>' : res.unlocked ? '<p>Odblokowano wyzwanie ' + (k + 2) + '.</p>' : '')
          : '<ul class="sumup">' + s.goals.map((q) => '<li><span>' + goalIcon(q) + ' ' + goalText(q) + '</span><b>' + (q.got >= q.n ? '✓' : (q.t === 'score' ? fmt(q.got) : q.got) + '/' + (q.t === 'score' ? fmt(q.n) : q.n)) + '</b></li>').join('') + '</ul>') +
        '<div class="btns2">' + '<button class="btn" data-act="home">Menu</button>' +
          (won ? '<button class="btn" data-act="again">Powtórz</button>' + (last ? '' : '<button class="btn primary" data-act="next">Dalej</button>')
            : '<button class="btn primary" data-act="again">Spróbuj ponownie</button>') +
        '</div>',
        'center'
      );
      if (won) confetti();
    }, won ? 1200 : 700);
  }

  function pause() {
    const g = game;
    if (!g || g.over) return;
    g.paused = true;
    clearTimeout(g.idleT);
    persist();
    overlay(
      '<h3>Pauza</h3><p>' + modeLabel(g.s.mode, g.s.level) + ' · ' + fmt(g.s.score) + ' pkt' + (g.s.mode === 'timed' ? ' · zostało ' + clock(g.left) : g.s.mode === 'goals' ? ' · ' + g.s.movesLeft + ' ' + movesWord(g.s.movesLeft) : '') + '</p>' +
      '<button class="btn primary big" data-act="resumePause">Wróć do gry</button>' +
      '<button class="btn" data-act="rulesIn">📖 Zasady</button>' +
      '<div class="btns2"><button class="btn" data-act="home">Menu główne</button><button class="btn danger" data-act="endAsk">Zakończ grę</button></div>' +
      '<p class="tiny">Gra zapisuje się sama – możesz do niej wrócić z menu.</p>',
      'center'
    );
  }

  function unpause() {
    if (!game) return;
    closeOverlay();
    game.paused = false;
    game.last = performance.now();
    resetIdle();
  }

  /* ================= rekordy i statystyki ================= */
  function tabsHTML(act) {
    return '<div class="tabs">' + TABS.map((m) => '<button class="' + (view.tab === m ? 'on' : '') + '" data-act="' + act + '" data-tab="' + m + '">' + E.MODES[m] + '</button>').join('') + '</div>';
  }

  function records() {
    view.name = 'records';
    if (view.tab === 'goals') return recordsGoals();
    const list = D().top[view.tab][view.lvl];
    show(
      '<div class="page">' + header('Rekordy', 'home') + tabsHTML('recTab') +
      '<div class="seg lvl">' + S.LEVELS.map((l) => '<button class="' + (view.lvl === l ? 'on' : '') + '" data-act="recLvl" data-lvl="' + l + '">' + LV[l] + '</button>').join('') + '</div>' +
      '<div class="scroll">' +
        (list.length ? '<div class="list">' + list.map((r, i) =>
          '<div class="li' + (i < 3 ? ' gold' : '') + '"><span class="n">' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span>' +
          '<span class="who"><b>' + dateStr(r.date) + '</b><small>' + r.moves + ' ' + plural(r.moves, 'ruch', 'ruchy', 'ruchów') + ' · ' + r.gems + ' kamieni</small></span>' +
          '<span class="sc">' + fmt(r.score) + '<small>pkt</small></span></div>').join('') + '</div>'
          : '<div class="empty">Jeszcze nie ma tu wyników.<br>Zagraj w trybie „' + E.MODES[view.tab].toLowerCase() + '”, poziom ' + E.LEVEL_NAMES[view.lvl] + '.</div>') +
      '</div></div>'
    );
  }

  function recordsGoals() {
    const q = D().goals;
    const total = q.best.reduce((a, b) => a + (b ? b.stars : 0), 0);
    show(
      '<div class="page">' + header('Rekordy', 'home') + tabsHTML('recTab') +
      '<div class="scroll">' +
        '<div class="field center-t">' + starsHTML(1) + ' <b class="gold">' + total + '</b> z ' + E.CHALLENGES.length * 3 + ' gwiazdek</div>' +
        '<div class="list">' + E.CHALLENGES.map((d, k) => {
          const b = q.best[k], lock = k > q.unlocked;
          return '<div class="li' + (lock ? ' locked' : '') + '"><span class="n">' + (lock ? '🔒' : k + 1) + '</span>' +
            '<span class="who"><b>' + levelGoals(k).map(goalIcon).join('') + '</b><small>' + d.moves + ' ' + movesWord(d.moves) + '</small></span>' +
            '<span class="sc">' + (b ? starsHTML(b.stars, 'mini') + fmt(b.score) : '–') + '</span></div>';
        }).join('') + '</div>' +
      '</div></div>'
    );
  }

  function statsGoals() {
    const q = D().goals;
    const done = q.best.filter(Boolean).length;
    const total = q.best.reduce((a, b) => a + (b ? b.stars : 0), 0);
    const three = q.best.filter((b) => b && b.stars === 3).length;
    show(
      '<div class="page">' + header('Statystyki', 'home') + tabsHTML('statTab') +
      '<div class="scroll">' +
        '<div class="tiles">' +
          '<div class="tile"><b>' + done + '/' + E.CHALLENGES.length + '</b><span>ukończone</span></div>' +
          '<div class="tile"><b>' + total + '</b><span>gwiazdki</span></div>' +
          '<div class="tile"><b>' + three + '</b><span>na ★★★</span></div>' +
          '<div class="tile"><b>' + q.games + '</b><span>partie</span></div>' +
          '<div class="tile"><b>' + (q.games ? Math.round(100 * q.wins / q.games) + '%' : '–') + '</b><span>wygrane</span></div>' +
          '<div class="tile"><b>×' + q.bestCascade + '</b><span>kaskada</span></div>' +
          '<div class="tile"><b>' + fmt(q.gems) + '</b><span>kamienie</span></div>' +
          '<div class="tile"><b>' + fmt(q.specials) + '</b><span>specjalne</span></div>' +
          '<div class="tile"><b>' + fmt(q.bestMove) + '</b><span>najlepszy ruch</span></div>' +
        '</div>' +
      '</div></div>'
    );
  }

  function stats() {
    view.name = 'stats';
    if (view.tab === 'goals') return statsGoals();
    const m = view.tab;
    const per = D().stats[m];
    const sum = (k) => S.LEVELS.reduce((a, l) => a + per[l][k], 0);
    const max = (k) => Math.max(...S.LEVELS.map((l) => per[l][k]));
    const games = sum('games');
    show(
      '<div class="page">' + header('Statystyki', 'home') + tabsHTML('statTab') +
      '<div class="scroll">' +
        '<div class="tiles">' +
          '<div class="tile"><b>' + games + '</b><span>partie</span></div>' +
          '<div class="tile"><b>' + fmt(max('best')) + '</b><span>rekord</span></div>' +
          '<div class="tile"><b>' + (games ? fmt(Math.round(sum('total') / games)) : '–') + '</b><span>średnio</span></div>' +
          '<div class="tile"><b>' + fmt(sum('gems')) + '</b><span>kamienie</span></div>' +
          '<div class="tile"><b>' + fmt(sum('specials')) + '</b><span>specjalne</span></div>' +
          '<div class="tile"><b>×' + max('bestCascade') + '</b><span>kaskada</span></div>' +
        '</div>' +
        '<div class="section-t">Według poziomu</div>' +
        '<div class="field"><table class="lv"><tr><th>Poziom</th><th>Partie</th><th>Rekord</th><th>Średnio</th><th>Najlepszy ruch</th></tr>' +
          S.LEVELS.map((l) => {
            const x = per[l];
            return '<tr><td>' + LV[l] + '</td><td>' + x.games + '</td><td>' + fmt(x.best) + '</td><td>' + (x.games ? fmt(Math.round(x.total / x.games)) : '–') + '</td><td>' + fmt(x.bestMove) + '</td></tr>';
          }).join('') +
        '</table></div>' +
      '</div></div>'
    );
  }

  /* ================= zasady i ustawienia ================= */
  function gemImg(c, s) { return '<img class="ig" alt="" src="' + Gems.dataURL(c, s || 0, 96) + '">'; }

  function rulesHTML() {
    return '<div class="rules">' +
      '<h3>Jak grać</h3><p>Przesuń kamień palcem na sąsiednie pole (w poziomie albo w pionie). Ruch się liczy, jeśli powstanie rząd albo kolumna co najmniej <b>trzech</b> takich samych kamieni. Możesz też dotknąć dwóch sąsiednich kamieni po kolei.</p>' +
      '<p>Ułożone kamienie znikają, te z góry spadają, a z góry dosypują się nowe. Jeśli przy tym ułożą się kolejne trójki, powstaje <b>kaskada</b> – każda następna fala liczy się podwójnie, potrójnie…</p>' +
      '<p class="gems-row">' + [0, 1, 2, 3, 4, 5, 6].map((c) => gemImg(c)).join('') + '</p>' +
      '<h3>Kamienie specjalne</h3><ul>' +
        '<li>' + gemImg(4, 1) + ' <b>4 w poziomie</b> – kamień ze strzałkami: gdy zniknie, czyści cały wiersz.</li>' +
        '<li>' + gemImg(3, 2) + ' <b>4 w pionie</b> – czyści całą kolumnę.</li>' +
        '<li>' + gemImg(0, 3) + ' <b>Układ L albo T</b> (dwie trójki z kamieniem wspólnym) – bomba: wybuch 3×3.</li>' +
        '<li>' + gemImg(-1, 4) + ' <b>5 w linii</b> – tęczowa gwiazda. Zamień ją z dowolnym kamieniem, a znikną wszystkie kamienie tego koloru.</li>' +
      '</ul>' +
      '<h3>Połączenia</h3><ul>' +
        '<li>Dwa kamienie specjalne obok siebie można zamienić zawsze, nawet bez trójki.</li>' +
        '<li>Dwie linie – krzyż: wiersz i kolumna. Linia i bomba – trzy wiersze i trzy kolumny. Dwie bomby – wybuch 5×5.</li>' +
        '<li>Gwiazda i kamień specjalny – wszystkie kamienie tego koloru stają się takie same i wybuchają. Dwie gwiazdy czyszczą całą planszę.</li>' +
      '</ul>' +
      '<h3>Punkty</h3><p>10 pkt za każdy zbity kamień, premia za czwórki, L/T i piątki. Wszystko mnożone przez numer fali kaskady.</p>' +
      '<h3>Tryby</h3><ul>' +
        '<li><b>Klasyczny</b> – bez limitu czasu. Gdy zabraknie ruchów, gra się kończy (na łatwym i średnim najpierw plansza zostanie przetasowana: 3 razy albo raz).</li>' +
        '<li><b>Na czas</b> – 2 minuty, 90 albo 60 sekund. Czas rusza po pierwszym ruchu. Brak ruchów nie kończy gry – plansza tasuje się sama.</li>' +
        '<li><b>Wyzwania</b> – 30 kolejnych poziomów. Każdy ma limit ruchów i cele: zbić kamienie danego koloru, skruszyć lód, utworzyć kamienie specjalne albo zdobyć punkty. Ukończenie poziomu odblokowuje następny.</li>' +
      '</ul>' +
      '<h3>Wyzwania</h3><ul>' +
        '<li><span class="gi ice-ic"></span> <b>Lód</b> leży pod kamieniami. Pęka, gdy zbijesz kamień, który na nim stoi. Gruby lód (jaśniejszy) trzeba uderzyć dwa razy.</li>' +
        '<li>Licznik przy celu pokazuje, ile jeszcze zostało. Wygrywasz, gdy wszystkie cele są spełnione – nawet jeśli zostały ruchy.</li>' +
        '<li>Każdy niewykorzystany ruch to +' + E.MOVE_BONUS + ' pkt. Za wynik dostajesz od jednej do trzech gwiazdek; progi widać przed startem i pod planszą.</li>' +
        '<li>Lód na dole planszy kruszy się najtrudniej – tam kamienie rzadziej się przesuwają. Rób dopasowania nisko, a kaskady zrobią resztę u góry.</li>' +
      '</ul>' +
      '<h3>Wskazówki</h3><ul><li>Układaj kamienie nisko na planszy – spadające kamienie częściej tworzą kaskady.</li>' +
        '<li>Zbieraj kamienie specjalne i łącz je ze sobą – to największe punkty.</li>' +
        '<li>💡 pokazuje ruch; po kilku sekundach bez ruchu podpowiedź pojawia się sama (można to wyłączyć w ustawieniach).</li></ul>' +
      '</div>';
  }

  function rules(back) {
    view.name = 'rules';
    show('<div class="page">' + header('Zasady', back || 'home') + '<div class="scroll">' + rulesHTML() + '</div></div>');
  }

  function settings() {
    view.name = 'settings';
    const st = D().settings;
    const themes = [['night', 'Noc'], ['ocean', 'Ocean'], ['plum', 'Śliwka']];
    show(
      '<div class="page">' + header('Ustawienia', 'home') +
      '<div class="scroll">' +
        '<div class="field row"><label>Podpowiedź po chwili bez ruchu</label><button class="toggle ' + (st.autoHint ? 'on' : '') + '" data-act="toggleHint" aria-label="Podpowiedź automatyczna"></button></div>' +
        '<div class="field"><span class="label">Tło</span><div class="seg">' + themes.map(([v, l]) =>
          '<button class="' + (st.theme === v ? 'on' : '') + '" data-act="theme" data-val="' + v + '">' + l + '</button>').join('') + '</div></div>' +
        '<div class="field"><span class="label">Dane</span><button class="btn danger" data-act="resetAsk">Wyzeruj statystyki i rekordy</button>' +
          '<small>Wyniki są zapisane tylko na tym urządzeniu.</small></div>' +
        '<div class="field"><small>Diamenciki, wersja ' + VERSION + '. Działa bez internetu po dodaniu do ekranu początkowego (Safari → Udostępnij → Do ekranu początkowego).</small></div>' +
      '</div></div>'
    );
  }

  /* ================= akcje ================= */
  const ACT = {
    home,
    setup,
    records,
    stats,
    settings,
    rules: () => rules('home'),
    closeOv: closeOverlay,
    set(el) {
      D().settings[el.dataset.key] = el.dataset.key === 'gLevel' ? +el.dataset.val : el.dataset.val;
      S.save();
      setup();
    },
    start() {
      if (D().saved) confirmBox('Masz przerwaną grę (' + fmt(D().saved.s.score) + ' pkt). Nowa gra ją zakończy – wynik trafi do statystyk.', 'startForce', 'Nowa gra');
      else newGame();
    },
    startForce() { closeSaved(); newGame(); },
    resume() { if (D().saved) runGame(D().saved); },
    pause,
    resumePause: unpause,
    rulesIn() {
      // zasady w trakcie gry: okno nad pauzą
      overlay('<div class="rules-in">' + rulesHTML() + '</div><button class="btn primary" data-act="pause">Wróć</button>', 'center tall');
    },
    hint() {
      const g = game;
      if (!g || g.busy || g.over || g.paused) return;
      clearTimeout(g.idleT);
      g.board.hint(E.hint(g.s));
    },
    endAsk() { confirmBox('Zakończyć grę z wynikiem ' + fmt(game.s.score) + ' pkt? Wynik trafi do statystyk.', 'endNow', 'Zakończ'); },
    endNow() { if (!game) return; closeOverlay(); game.paused = false; finish('manual'); },
    again() {
      if (game && game.s.mode === 'goals') D().settings.gLevel = game.s.level;
      stopGame(); newGame();
    },
    next() {
      if (!game) return;
      D().settings.gLevel = Math.min(game.s.level + 1, D().goals.unlocked);
      S.save();
      stopGame(); newGame();
    },
    recTab(el) { view.tab = el.dataset.tab; records(); },
    recLvl(el) { view.lvl = el.dataset.lvl; records(); },
    statTab(el) { view.tab = el.dataset.tab; stats(); },
    toggleHint() { D().settings.autoHint = !D().settings.autoHint; S.save(); settings(); },
    theme(el) { D().settings.theme = el.dataset.val; S.save(); applyTheme(); settings(); },
    resetAsk() { confirmBox('Wszystkie statystyki, rekordy i postęp wyzwań zostaną usunięte.', 'resetNow', 'Wyzeruj', true); },
    resetNow() { S.resetStats(); settings(); },
  };

  /** Przerwana gra kończy się i trafia do statystyk. */
  function closeSaved() {
    const sv = D().saved;
    if (!sv) return;
    const s = sv.s;
    if (s.mode === 'goals') {
      S.recordGoal({
        level: s.level, won: false, score: s.score, stars: 0, moves: s.moves, gems: s.gems,
        specials: s.made.row + s.made.col + s.made.bomb + s.made.star, bestCascade: s.bestCascade, bestMove: s.bestMove,
      });
      D().saved = null;
      S.save();
      return;
    }
    S.record({
      mode: s.mode, level: s.level, score: s.score, moves: s.moves, gems: s.gems,
      specials: s.made.row + s.made.col + s.made.bomb + s.made.star, bestCascade: s.bestCascade, bestMove: s.bestMove,
      time: s.mode === 'timed' ? s.time - Math.round(sv.left / 1000) : 0,
    });
    D().saved = null;
    S.save();
  }

  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const f = ACT[el.dataset.act];
    if (f) f(el);
  });
  // kliknięcie w tło okna zamyka je (poza wynikiem i pauzą)
  app.addEventListener('click', (e) => {
    if (e.target.classList && e.target.classList.contains('overlay')) {
      if (game && game.paused && !game.over) unpause();
      else if (!game || !game.over) closeOverlay();
    }
  });

  let rt = 0;
  G.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layoutBoard, 120); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game && !game.over && !game.paused) pause();
    else if (document.hidden) persist();
  });
  G.addEventListener('pagehide', persist);

  S.load();
  applyTheme();
  home();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  G.DM.UI = { VERSION, home, _debug: { game: () => game, finish } };
})(window);
