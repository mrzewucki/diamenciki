/*
 * Diamenciki — zapis w localStorage: ustawienia, statystyki, rekordy i przerwana partia.
 */
(function (G) {
  'use strict';
  const KEY = 'diamenciki.v1';
  const MODES = ['classic', 'timed'], LEVELS = ['easy', 'medium', 'hard'];
  const TOP = 10;

  const newStats = () => ({ games: 0, best: 0, total: 0, gems: 0, moves: 0, specials: 0, bestCascade: 0, bestMove: 0, time: 0 });
  const perMode = (f) => Object.fromEntries(MODES.map((m) => [m, Object.fromEntries(LEVELS.map((l) => [l, f()]))]));

  // wyzwania: unlocked — najwyższy dostępny poziom (0..), best[k] = { score, stars }
  const newGoals = () => ({ unlocked: 0, best: [], games: 0, wins: 0, gems: 0, moves: 0, specials: 0, bestCascade: 0, bestMove: 0 });

  function defaults() {
    return {
      v: 1,
      settings: { mode: 'classic', level: 'easy', gLevel: 0, autoHint: true, theme: 'night' },
      stats: perMode(newStats),
      top: perMode(() => []),
      goals: newGoals(),
      saved: null,
    };
  }

  let data = null;

  function load() {
    const d = defaults();
    try {
      const raw = JSON.parse(G.localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object') {
        Object.assign(d.settings, raw.settings || {});
        for (const m of MODES) {
          for (const l of LEVELS) {
            if (raw.stats && raw.stats[m] && raw.stats[m][l]) Object.assign(d.stats[m][l], raw.stats[m][l]);
            if (raw.top && raw.top[m] && Array.isArray(raw.top[m][l])) d.top[m][l] = raw.top[m][l].slice(0, TOP);
          }
        }
        if (raw.goals && typeof raw.goals === 'object') {
          Object.assign(d.goals, raw.goals);
          d.goals.best = Array.isArray(raw.goals.best) ? raw.goals.best : [];
        }
        d.saved = raw.saved || null;
      }
    } catch (_) { /* uszkodzony zapis – zaczynamy od nowa */ }
    data = d;
    return data;
  }

  function save() {
    try { G.localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) { /* brak miejsca */ }
  }

  /**
   * Zapisuje zakończoną partię. g: { mode, level, score, moves, gems, specials, bestCascade, bestMove, time }.
   * Zwraca miejsce na liście rekordów (1..10) albo 0.
   */
  function record(g) {
    const st = data.stats[g.mode][g.level];
    st.games++;
    st.total += g.score;
    st.best = Math.max(st.best, g.score);
    st.gems += g.gems;
    st.moves += g.moves;
    st.specials += g.specials;
    st.bestCascade = Math.max(st.bestCascade, g.bestCascade);
    st.bestMove = Math.max(st.bestMove, g.bestMove);
    st.time += g.time || 0;
    let place = 0;
    if (g.score > 0) {
      const list = data.top[g.mode][g.level];
      const entry = { score: g.score, moves: g.moves, gems: g.gems, date: Date.now() };
      list.push(entry);
      list.sort((a, b) => b.score - a.score || a.date - b.date);
      list.length = Math.min(list.length, TOP);
      place = list.indexOf(entry) + 1;
    }
    save();
    return place;
  }

  /**
   * Zapisuje rozegrane wyzwanie. g: { level, won, score, stars, moves, gems, specials, bestCascade, bestMove }.
   * Zwraca { best: nowy najlepszy wynik poziomu, more: więcej gwiazdek niż dotąd, unlocked: odblokowano nowy poziom,
   *   first: poziom ukończony pierwszy raz }.
   */
  function recordGoal(g) {
    const q = data.goals;
    q.games++;
    q.gems += g.gems;
    q.moves += g.moves;
    q.specials += g.specials;
    q.bestCascade = Math.max(q.bestCascade, g.bestCascade);
    q.bestMove = Math.max(q.bestMove, g.bestMove);
    const res = { best: false, more: false, unlocked: false, first: !q.best[g.level] };
    if (g.won) {
      q.wins++;
      const old = q.best[g.level] || { score: 0, stars: 0 };
      res.best = g.score > old.score;
      res.more = g.stars > old.stars;
      q.best[g.level] = { score: Math.max(old.score, g.score), stars: Math.max(old.stars, g.stars) };
      if (g.level + 1 > q.unlocked && g.level + 1 < (g.count || Infinity)) { q.unlocked = g.level + 1; res.unlocked = true; }
    }
    save();
    return res;
  }

  function resetStats() {
    const d = defaults();
    data.stats = d.stats;
    data.top = d.top;
    data.goals = d.goals;
    save();
  }

  G.DM = G.DM || {};
  G.DM.Store = { load, save, record, recordGoal, resetStats, data: () => data, MODES, LEVELS };
})(window);
