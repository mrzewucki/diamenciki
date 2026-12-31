/*
 * Diamenciki — ekrany i przebieg partii: menu, nowa gra, plansza, pauza, wynik,
 * rekordy, statystyki, zasady, ustawienia.
 */
(function (G) {
  'use strict';
  const VERSION = '0.1.0';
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
  const modeLabel = (m, l) => E.MODES[m] + ' · ' + E.LEVEL_NAMES[l];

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
            (sv.s.mode === 'timed' ? ' · zostało ' + clock(sv.left) : '') + '</small></button>' : '') +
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
    const best = D().stats[st.mode][st.level].best;
    show(
      '<div class="page">' + header('Nowa gra', 'home') +
      '<div class="scroll">' +
        '<div class="field"><span class="label">Tryb</span>' + seg('mode', [['classic', 'Klasyczny'], ['timed', 'Na czas']]) +
          '<small>' + (st.mode === 'classic' ? 'Bez pośpiechu: gra kończy się, gdy zabraknie ruchów.' : 'Zdobądź jak najwięcej punktów, zanim skończy się czas. Gdy zabraknie ruchów, plansza sama się przetasuje.') + '</small></div>' +
        '<div class="field"><span class="label">Poziom</span>' + seg('level', [['easy', 'Łatwy'], ['medium', 'Średni'], ['hard', 'Trudny']]) +
          '<small>' + LEVEL_DESC[st.mode][st.level] + '</small></div>' +
        (best ? '<div class="field"><small>Twój rekord w tym trybie: <b class="gold">' + fmt(best) + '</b> pkt</small></div>' : '') +
      '</div>' +
      '<div class="start"><button class="btn primary big" data-act="start">Graj</button></div>' +
      '</div>'
    );
  }

  /* ================= partia ================= */
  function newGame() {
    const st = D().settings;
    const s = E.newGame({ mode: st.mode, level: st.level });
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
    const timed = s.mode === 'timed';
    const best = D().stats[s.mode][s.level].best;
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
            : '<div class="hud-box"><span>Ruchy</span><b id="moves">' + s.moves + '</b></div>' +
              '<div class="hud-box"><span>Tasowania</span><b id="shuf">' + s.shufflesLeft + '</b></div>') +
        '</div>' +
        (timed ? '<div class="tbar"><i id="tbar" style="width:' + (100 * g.left / g.total) + '%"></i></div>' : '') +
        '<div class="board-wrap"><canvas id="cv"></canvas></div>' +
        '<div class="g-foot" id="foot">' + (best ? 'Rekord: <b>' + fmt(best) + '</b>' : 'Przesuń kamień palcem na sąsiednie pole') + '</div>' +
      '</div>'
    );
    const cv = document.getElementById('cv');
    g.board = Board.create(cv, { onSwap, onSelect: resetIdle });
    layoutBoard();
    g.board.set(s.cells);
    if (timed && !g.started) g.board.banner('Czas ruszy po pierwszym ruchu', 1800);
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
    if (g.s.over) return finish('moves');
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

  function pause() {
    const g = game;
    if (!g || g.over) return;
    g.paused = true;
    clearTimeout(g.idleT);
    persist();
    overlay(
      '<h3>Pauza</h3><p>' + modeLabel(g.s.mode, g.s.level) + ' · ' + fmt(g.s.score) + ' pkt' + (g.s.mode === 'timed' ? ' · zostało ' + clock(g.left) : '') + '</p>' +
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
    return '<div class="tabs">' + S.MODES.map((m) => '<button class="' + (view.tab === m ? 'on' : '') + '" data-act="' + act + '" data-tab="' + m + '">' + E.MODES[m] + '</button>').join('') + '</div>';
  }

  function records() {
    view.name = 'records';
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

  function stats() {
    view.name = 'stats';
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
      D().settings[el.dataset.key] = el.dataset.val;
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
    again() { stopGame(); newGame(); },
    recTab(el) { view.tab = el.dataset.tab; records(); },
    recLvl(el) { view.lvl = el.dataset.lvl; records(); },
    statTab(el) { view.tab = el.dataset.tab; stats(); },
    toggleHint() { D().settings.autoHint = !D().settings.autoHint; S.save(); settings(); },
    theme(el) { D().settings.theme = el.dataset.val; S.save(); applyTheme(); settings(); },
    resetAsk() { confirmBox('Wszystkie statystyki i rekordy zostaną usunięte.', 'resetNow', 'Wyzeruj', true); },
    resetNow() { S.resetStats(); settings(); },
  };

  /** Przerwana gra kończy się i trafia do statystyk. */
  function closeSaved() {
    const sv = D().saved;
    if (!sv) return;
    const s = sv.s;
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
