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

  function defaults() {
    return {
      v: 1,
      settings: { mode: 'classic', level: 'easy', autoHint: true, theme: 'night' },
      stats: perMode(newStats),
      top: perMode(() => []),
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

  function resetStats() {
    const d = defaults();
    data.stats = d.stats;
    data.top = d.top;
    save();
  }

  G.DM = G.DM || {};
  G.DM.Store = { load, save, record, resetStats, data: () => data, MODES, LEVELS };
})(window);
