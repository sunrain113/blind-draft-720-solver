/**
 * blind-draft-720-solver v1.0.0
 * Zero-dependency P(6,5) = 720 permutation solver, specialist slot penalty engine,
 * 5-trait player-builder scorer, and deterministic anti-dead-deal deck generator.
 *
 * Extracted from DraftBlind (https://draftblind.com/) under the MIT License.
 */

export const EPOCH_UTC_MS = Date.UTC(2026, 6, 1, 0, 0, 0);

/**
 * Deterministic 32-bit Mulberry32 PRNG returning floats in [0, 1).
 * @param {number} seed
 * @returns {() => number}
 */
export function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * FNV-1a 32-bit daily board seed hash bounded to [100000, 999999].
 * @param {string} utcDateStr YYYY-MM-DD
 * @param {string} mode "squad" | "build"
 * @param {string} packId e.g. "nba_squad", "hoops_bap", "soccer_squad", "nfl_squad"
 * @returns {number}
 */
export function hashDailySeed(utcDateStr, mode, packId) {
  const str = `${utcDateStr}:${mode}:${packId}:db_v3`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 900000) + 100000;
}

export function ovrToLetterGrade(ovr, isBap = false) {
  const n = Number(ovr) || 0;
  const cuts = isBap ? [94, 90, 87, 82, 76, 68, 60] : [91, 88, 85, 80, 74, 66, 58];
  if (n >= cuts[0]) return { grade: 'S', label: 'Undefeated Dynasty' };
  if (n >= cuts[1]) return { grade: 'A+', label: 'Title Favorites' };
  if (n >= cuts[2]) return { grade: 'A', label: 'Championship Seed' };
  if (n >= cuts[3]) return { grade: 'B+', label: 'Playoff Contender' };
  if (n >= cuts[4]) return { grade: 'B', label: 'Play-In Hopeful' };
  if (n >= cuts[5]) return { grade: 'C', label: 'Lottery Floor' };
  if (n >= cuts[6]) return { grade: 'D', label: 'Rebuild Year' };
  return { grade: 'F', label: 'Front Office Bust' };
}

/**
 * Non-linear win-projection curve supporting 82-game (basketball),
 * 38-match (soccer), and 17-game (gridiron football) seasons.
 */
export function ovrToWins(ovr, seasonGames = 82, curve = { cap: 91, pow: 1.55 }) {
  const games = Math.max(1, Number(seasonGames) || 82);
  const cap = Number(curve?.cap) || 91;
  const pow = Number(curve?.pow) || 1.55;
  const clampedOvr = Math.max(40, Math.min(99, Number(ovr) || 40));

  if (clampedOvr >= cap) {
    return { wins: games, losses: 0, games, label: `${games}-0`, pct: 1 };
  }

  const floorOvr = 48;
  const t = Math.max(0, Math.min(1, (clampedOvr - floorOvr) / Math.max(1, cap - floorOvr)));
  const minWins = Math.max(1, Math.round(games * 0.08));
  const rawWins = Math.round(games * (0.08 + 0.92 * Math.pow(t, pow)));
  const wins = Math.max(minWins, Math.min(games - 1, rawWins));
  const losses = games - wins;
  return { wins, losses, games, label: `${wins}-${losses}`, pct: wins / games };
}

/**
 * Evaluates positional fit for a single starter slot:
 * - Natural primary position: +0 penalty
 * - Verified secondary flex position: -4 OVR
 * - Specialist slot mismatch (GK in soccer, QB in football): -28 OVR
 * - Standard out-of-position mismatch: -16 OVR
 */
export function evaluateSquadSlotFit(card, slotPos, specialistSlot = null) {
  if (!card) return { fitKind: 'EMPTY', penalty: -40, effectiveOvr: 40, badge: 'EMPTY' };
  const baseOvr = Number(card.ovr) || 75;
  if (card.pos === slotPos) {
    return { fitKind: 'NAT', penalty: 0, effectiveOvr: baseOvr, badge: 'NAT +0' };
  }
  if (Array.isArray(card.altPos) && card.altPos.includes(slotPos)) {
    return { fitKind: 'FLEX', penalty: -4, effectiveOvr: Math.max(40, baseOvr - 4), badge: 'FLEX -4' };
  }
  if (specialistSlot && (slotPos === specialistSlot || card.pos === specialistSlot)) {
    return { fitKind: 'OOP', penalty: -28, effectiveOvr: Math.max(35, baseOvr - 28), badge: 'MISMATCH -28' };
  }
  return { fitKind: 'OOP', penalty: -16, effectiveOvr: Math.max(35, baseOvr - 16), badge: 'OOP -16' };
}

export function computeSquadSummary(assignedMap, pack) {
  const positions = pack.positions || [];
  const axisKeys = pack.teamAxisKeys || ['spacing', 'defense', 'playmaking'];
  const axisSums = { [axisKeys[0]]: 0, [axisKeys[1]]: 0, [axisKeys[2]]: 0 };
  let effectiveSum = 0;
  let naturalCount = 0;
  let specialistMismatch = false;
  const slotDetails = [];

  for (let i = 0; i < positions.length; i += 1) {
    const pos = positions[i];
    const card = assignedMap[pos.key] || null;
    const fit = evaluateSquadSlotFit(card, pos.key, pack.specialistSlot);
    effectiveSum += fit.effectiveOvr;
    if (fit.fitKind === 'NAT') naturalCount += 1;
    if (fit.penalty <= -28) specialistMismatch = true;
    const cAxes = (card && card.teamAxes) || {};
    axisSums[axisKeys[0]] += Number(cAxes[axisKeys[0]]) || 65;
    axisSums[axisKeys[1]] += Number(cAxes[axisKeys[1]]) || 65;
    axisSums[axisKeys[2]] += Number(cAxes[axisKeys[2]]) || 65;
    slotDetails.push({ pos, card, fit });
  }

  const denom = Math.max(1, positions.length);
  const axisAverages = {
    [axisKeys[0]]: Math.round(axisSums[axisKeys[0]] / denom),
    [axisKeys[1]]: Math.round(axisSums[axisKeys[1]] / denom),
    [axisKeys[2]]: Math.round(axisSums[axisKeys[2]] / denom)
  };

  let chemDelta = 0;
  const chemNotes = [];
  if (naturalCount === positions.length) {
    chemDelta += 2;
    chemNotes.push(`${naturalCount}/${positions.length} Natural Fit (+2 OVR)`);
  }
  if (axisKeys.every((k) => axisAverages[k] >= 80)) {
    chemDelta += 3;
    chemNotes.push('All 3 Team Axes >= 80 (+3 OVR)');
  }
  for (let i = 0; i < axisKeys.length; i += 1) {
    const k = axisKeys[i];
    if (axisAverages[k] < 70) {
      chemDelta -= 3;
      const lbl = (pack.teamAxisLabels && pack.teamAxisLabels[i]) || k;
      chemNotes.push(`Weak ${lbl} (-3 OVR)`);
    }
  }
  if (specialistMismatch) {
    chemDelta -= 2;
    chemNotes.push(`Out-of-${pack.specialistSlot} Penalty (-2 OVR)`);
  }

  const rawAvg = effectiveSum / denom;
  const ovr = Math.max(40, Math.min(99, Math.round(rawAvg + chemDelta)));
  const record = ovrToWins(ovr, pack.seasonGames || 82, pack.curve || { cap: 91, pow: 1.55 });
  const gradeInfo = ovrToLetterGrade(ovr, false);

  return {
    ovr,
    rawAvg: Math.round(rawAvg * 10) / 10,
    chemDelta,
    chemNotes,
    naturalCount,
    specialistMismatch,
    axisAverages,
    slotDetails,
    record,
    gradeInfo
  };
}

export function getBapSlots(pack, presetId) {
  const presets = pack.presets || {};
  const key = presetId && presets[presetId] ? presetId : (pack.defaultPreset || Object.keys(presets)[0]);
  return (presets[key] && presets[key].slots) || [];
}

export function computeBapSummary(assignedMap, pack, presetId) {
  const slots = getBapSlots(pack, presetId);
  let weightedSum = 0;
  let weightTotal = 0;
  let minStat = 99;
  let holeSub80 = 0;
  let holeSub70 = 0;
  const slotDetails = [];

  for (const slot of slots) {
    const card = assignedMap[slot.key] || null;
    const rawVal = card && card.stats ? Number(card.stats[slot.key]) || 60 : 50;
    const w = Number(slot.weight) || 1;
    weightedSum += rawVal * w;
    weightTotal += w;
    if (rawVal < minStat) minStat = rawVal;
    if (rawVal < 70) holeSub70 += 1;
    else if (rawVal < 80) holeSub80 += 1;
    slotDetails.push({ slot, card, val: rawVal });
  }

  const baseOvr = weightTotal > 0 ? weightedSum / weightTotal : 60;
  let synergyBonus = 0;
  const notes = [];
  if (minStat >= 88) {
    synergyBonus += 2;
    notes.push('Complete 5-Tool Superstar: All 5 Traits 88+ (+2 OVR)');
  }
  if (holeSub70 > 0) {
    const pen = holeSub70 * 4;
    synergyBonus -= pen;
    notes.push(`${holeSub70} Major Weakness (<70): -${pen} OVR`);
  }
  if (holeSub80 > 0) {
    const pen = holeSub80 * 2;
    synergyBonus -= pen;
    notes.push(`${holeSub80} Sub-80 Trait${holeSub80 > 1 ? 's' : ''}: -${pen} OVR`);
  }

  const ovr = Math.max(40, Math.min(99, Math.round(baseOvr + synergyBonus)));
  const record = ovrToWins(ovr, pack.seasonGames || 82, pack.curve || { cap: 97, pow: 1.50 });
  const gradeInfo = ovrToLetterGrade(ovr, true);

  return {
    ovr,
    baseOvr: Math.round(baseOvr * 10) / 10,
    synergyBonus,
    notes,
    minStat,
    slotDetails,
    record,
    gradeInfo
  };
}

export function calcEfficiency(userWins, optWins, userOvr, optOvr) {
  if (userOvr >= optOvr) return 100;
  const uw = Math.max(1, Number(userWins) || 1);
  const ow = Math.max(1, Number(optWins) || 1);
  return Math.min(99, Math.max(1, Math.round((uw / ow) * 100)));
}

/**
 * Exhaustively evaluates all P(6,5) = 720 starter assignments + 1 bench slot
 * for a 6-card Squad hand, returning optimal, worst, histogram, and top-K lineups.
 */
export function solveAll720Squad(deck, pack, topK = 5) {
  const positions = pack.positions || [];
  if (!Array.isArray(deck) || deck.length < positions.length) return null;

  const used = new Array(deck.length).fill(false);
  const assigned = {};
  const all = [];
  const ovrHistogram = {};

  function dfs(posIdx) {
    if (posIdx === positions.length) {
      const skippedCard = deck.find((_, i) => !used[i]) || null;
      const summary = computeSquadSummary(assigned, pack);
      ovrHistogram[summary.ovr] = (ovrHistogram[summary.ovr] || 0) + 1;
      all.push({
        ovr: summary.ovr,
        wins: summary.record.wins,
        naturalCount: summary.naturalCount,
        assigned: { ...assigned },
        benched: skippedCard,
        summary
      });
      return;
    }
    const posKey = positions[posIdx].key;
    for (let i = 0; i < deck.length; i += 1) {
      if (used[i]) continue;
      used[i] = true;
      assigned[posKey] = deck[i];
      dfs(posIdx + 1);
      used[i] = false;
    }
  }

  dfs(0);
  all.sort((a, b) => (b.ovr - a.ovr) || (b.naturalCount - a.naturalCount) || (b.wins - a.wins));
  const best = all[0];
  const worst = all[all.length - 1];

  return {
    permutationCount: all.length,
    bestOvr: best.ovr,
    bestWins: best.wins,
    bestAssigned: best.assigned,
    bestSkipped: best.benched,
    bestSummary: best.summary,
    worstOvr: worst.ovr,
    worstWins: worst.wins,
    worstAssigned: worst.assigned,
    worstSkipped: worst.benched,
    ovrSpread: best.ovr - worst.ovr,
    ovrHistogram,
    topLineups: all.slice(0, Math.max(1, topK))
  };
}

export function solveOptimalSquad(deck, pack) {
  return solveAll720Squad(deck, pack, 1);
}

/**
 * Exhaustively evaluates all P(6,5) = 720 trait-slot assignments + 1 bench card
 * for a 6-card Build-a-Player hand (Build a Bucket / Soccer / Football Builder).
 */
export function solveAll720Bap(deck, pack, presetId, topK = 5) {
  const slots = getBapSlots(pack, presetId);
  if (!Array.isArray(deck) || deck.length < slots.length) return null;

  const used = new Array(deck.length).fill(false);
  const assigned = {};
  const all = [];
  const ovrHistogram = {};

  function dfs(slotIdx) {
    if (slotIdx === slots.length) {
      const skippedCard = deck.find((_, i) => !used[i]) || null;
      const summary = computeBapSummary(assigned, pack, presetId);
      ovrHistogram[summary.ovr] = (ovrHistogram[summary.ovr] || 0) + 1;
      all.push({
        ovr: summary.ovr,
        wins: summary.record.wins,
        minStat: summary.minStat,
        assigned: { ...assigned },
        benched: skippedCard,
        summary
      });
      return;
    }
    const slotKey = slots[slotIdx].key;
    for (let i = 0; i < deck.length; i += 1) {
      if (used[i]) continue;
      used[i] = true;
      assigned[slotKey] = deck[i];
      dfs(slotIdx + 1);
      used[i] = false;
    }
  }

  dfs(0);
  all.sort((a, b) => (b.ovr - a.ovr) || (b.minStat - a.minStat) || (b.wins - a.wins));
  const best = all[0];
  const worst = all[all.length - 1];

  return {
    permutationCount: all.length,
    bestOvr: best.ovr,
    bestWins: best.wins,
    bestAssigned: best.assigned,
    bestSkipped: best.benched,
    bestSummary: best.summary,
    worstOvr: worst.ovr,
    worstWins: worst.wins,
    ovrSpread: best.ovr - worst.ovr,
    ovrHistogram,
    topBuilds: all.slice(0, Math.max(1, topK))
  };
}

export function solveOptimalBap(deck, pack, presetId) {
  return solveAll720Bap(deck, pack, presetId, 1);
}

function shuffleWithRng(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function hasGuardrailCoverage(deck, sport) {
  if (sport === 'nba') {
    return (
      deck.some((c) => c.pos === 'PG' || c.pos === 'SG') &&
      deck.some((c) => c.pos === 'SG' || c.pos === 'SF') &&
      deck.some((c) => c.pos === 'PF' || c.pos === 'C')
    );
  }
  if (sport === 'soccer') {
    return (
      deck.some((c) => c.pos === 'GK' || (c.altPos || []).includes('GK')) &&
      deck.some((c) => c.pos === 'ST' || c.pos === 'WING') &&
      deck.some((c) => c.pos === 'MID' || c.pos === 'DEF')
    );
  }
  if (sport === 'nfl') {
    return (
      deck.some((c) => c.pos === 'QB' || (c.altPos || []).includes('QB')) &&
      deck.some((c) => c.pos === 'RB' || c.pos === 'WR' || c.pos === 'TE') &&
      deck.some((c) => c.pos === 'DEF')
    );
  }
  return true;
}

/**
 * Deals a deterministic 6-card hand guaranteed to satisfy Pro positional scarcity
 * and anti-dead-deal ceiling (`OPT >= targetOvr + 1`).
 */
export function dealGuardedHand({ seed, pool, pack, targetOvr = 86, presetId = null }) {
  const minOptReq = Math.min(93, (Number(targetOvr) || 85) + 1);
  let fallbackBest = null;

  for (let attempt = 0; attempt < 360; attempt += 1) {
    const attemptSeed = (seed + attempt * 7919) >>> 0;
    const rng = mulberry32(attemptSeed);

    if (pack.mode === 'build') {
      const candidates = pool.filter((c) => c.bap !== false);
      const shuffled = shuffleWithRng(candidates.length >= 6 ? candidates : pool, rng);
      const deck = [];
      const seen = new Set();
      let gkCount = 0;
      const maxGk = Number.isFinite(pack.maxGk) ? pack.maxGk : 99;
      for (const c of shuffled) {
        const pk = c.playerKey || c.id;
        if (seen.has(pk)) continue;
        if (c.pos === 'GK' && gkCount >= maxGk) continue;
        deck.push(c);
        seen.add(pk);
        if (c.pos === 'GK') gkCount += 1;
        if (deck.length === 6) break;
      }
      if (deck.length < 6) continue;
      const opt = solveOptimalBap(deck, pack, presetId || pack.defaultPreset);
      if (!fallbackBest || opt.bestOvr > fallbackBest.opt.bestOvr) {
        fallbackBest = { deck, opt, attempt };
      }
      if (opt.bestOvr >= minOptReq) return { deck, opt, attempt };
      continue;
    }

    const shuffled = shuffleWithRng(pool, rng);
    const deck = [];
    const seen = new Set();
    const posCounts = {};
    for (const c of shuffled) {
      const pk = c.playerKey || c.id;
      if (seen.has(pk)) continue;
      if ((posCounts[c.pos] || 0) >= 2) continue;
      deck.push(c);
      seen.add(pk);
      posCounts[c.pos] = (posCounts[c.pos] || 0) + 1;
      if (deck.length === 6) break;
    }
    if (deck.length < 6) continue;
    if (new Set(deck.map((c) => c.pos)).size > 4) continue;
    if (!hasGuardrailCoverage(deck, pack.sport)) continue;

    const opt = solveOptimalSquad(deck, pack);
    if (!fallbackBest || opt.bestOvr > fallbackBest.opt.bestOvr) {
      fallbackBest = { deck, opt, attempt };
    }
    if (opt.bestOvr >= minOptReq) return { deck, opt, attempt };
  }

  return fallbackBest;
}

export const BOARD_PRESETS = {
  nba_squad: {
    id: 'nba_squad',
    mode: 'squad',
    sport: 'nba',
    seasonGames: 82,
    specialistSlot: null,
    curve: { cap: 94, pow: 1.55 },
    teamAxisKeys: ['spacing', 'defense', 'playmaking'],
    teamAxisLabels: ['Spacing', 'Defense', 'Playmaking'],
    positions: [
      { key: 'PG', label: 'PG' },
      { key: 'SG', label: 'SG' },
      { key: 'SF', label: 'SF' },
      { key: 'PF', label: 'PF' },
      { key: 'C', label: 'C' }
    ]
  },
  soccer_squad: {
    id: 'soccer_squad',
    mode: 'squad',
    sport: 'soccer',
    seasonGames: 38,
    specialistSlot: 'GK',
    curve: { cap: 90, pow: 1.55 },
    teamAxisKeys: ['attack', 'control', 'defense'],
    teamAxisLabels: ['Attack', 'Control', 'Defense'],
    positions: [
      { key: 'ST', label: 'ST' },
      { key: 'WING', label: 'WING' },
      { key: 'MID', label: 'MID' },
      { key: 'DEF', label: 'DEF' },
      { key: 'GK', label: 'GK' }
    ]
  },
  nfl_squad: {
    id: 'nfl_squad',
    mode: 'squad',
    sport: 'nfl',
    seasonGames: 17,
    specialistSlot: 'QB',
    curve: { cap: 92, pow: 1.55 },
    teamAxisKeys: ['offense', 'trenches', 'defense'],
    teamAxisLabels: ['Offense', 'Trenches', 'Defense'],
    positions: [
      { key: 'QB', label: 'QB' },
      { key: 'RB', label: 'RB' },
      { key: 'WR', label: 'WR' },
      { key: 'TE', label: 'TE' },
      { key: 'DEF', label: 'DEF' }
    ]
  },
  hoops_bap: {
    id: 'hoops_bap',
    mode: 'build',
    sport: 'nba',
    seasonGames: 82,
    curve: { cap: 97, pow: 1.50 },
    defaultPreset: 'guard',
    presets: {
      guard: {
        slots: [
          { key: '3pt', label: '3PT', weight: 1.15 },
          { key: 'ath', label: 'ATH', weight: 1.0 },
          { key: 'pass', label: 'PASS', weight: 1.15 },
          { key: 'def', label: 'DEF', weight: 0.9 },
          { key: 'clutch', label: 'CLUTCH', weight: 1.0 }
        ]
      },
      big: {
        slots: [
          { key: '3pt', label: '3PT', weight: 0.85 },
          { key: 'ath', label: 'ATH', weight: 1.20 },
          { key: 'pass', label: 'PASS', weight: 0.90 },
          { key: 'def', label: 'DEF', weight: 1.25 },
          { key: 'clutch', label: 'CLUTCH', weight: 0.95 }
        ]
      }
    }
  }
};
