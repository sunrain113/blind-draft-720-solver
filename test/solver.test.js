import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mulberry32,
  hashDailySeed,
  ovrToWins,
  evaluateSquadSlotFit,
  computeSquadSummary,
  computeBapSummary,
  calcEfficiency,
  solveAll720Squad,
  solveAll720Bap,
  dealGuardedHand,
  BOARD_PRESETS
} from '../src/index.js';

const SAMPLE_NBA_HAND = [
  { id: 'c1', playerKey: 'p1', name: 'Floor Maestro', pos: 'PG', altPos: ['SG'], ovr: 93, teamAxes: { spacing: 92, defense: 78, playmaking: 96 }, stats: { '3pt': 95, ath: 84, pass: 97, def: 79, clutch: 94 } },
  { id: 'c2', playerKey: 'p2', name: 'Perimeter Ace', pos: 'SG', altPos: ['SF'], ovr: 91, teamAxes: { spacing: 89, defense: 86, playmaking: 82 }, stats: { '3pt': 91, ath: 92, pass: 83, def: 87, clutch: 93 } },
  { id: 'c3', playerKey: 'p3', name: 'Two-Way Wing', pos: 'SF', altPos: ['PF'], ovr: 90, teamAxes: { spacing: 85, defense: 92, playmaking: 80 }, stats: { '3pt': 86, ath: 90, pass: 81, def: 94, clutch: 88 } },
  { id: 'c4', playerKey: 'p4', name: 'Stretch Four', pos: 'PF', altPos: ['C'], ovr: 89, teamAxes: { spacing: 88, defense: 85, playmaking: 78 }, stats: { '3pt': 89, ath: 86, pass: 79, def: 86, clutch: 87 } },
  { id: 'c5', playerKey: 'p5', name: 'Paint Anchor', pos: 'C', altPos: [], ovr: 92, teamAxes: { spacing: 74, defense: 96, playmaking: 81 }, stats: { '3pt': 72, ath: 94, pass: 82, def: 97, clutch: 85 } },
  { id: 'c6', playerKey: 'p6', name: 'Trap Role Guard', pos: 'PG', altPos: [], ovr: 76, teamAxes: { spacing: 72, defense: 68, playmaking: 75 }, stats: { '3pt': 74, ath: 75, pass: 77, def: 66, clutch: 70 } }
];

const SAMPLE_SOCCER_POOL = [
  { id: 's1', playerKey: 'sp1', name: 'Clinical Nine', pos: 'ST', altPos: ['WING'], ovr: 92, teamAxes: { attack: 95, control: 81, defense: 68 } },
  { id: 's2', playerKey: 'sp2', name: 'Inverted Winger', pos: 'WING', altPos: ['ST', 'MID'], ovr: 91, teamAxes: { attack: 93, control: 88, defense: 70 } },
  { id: 's3', playerKey: 'sp3', name: 'Tempo Maestro', pos: 'MID', altPos: [], ovr: 90, teamAxes: { attack: 83, control: 96, defense: 82 } },
  { id: 's4', playerKey: 'sp4', name: 'Box-to-Box Engine', pos: 'MID', altPos: ['DEF'], ovr: 87, teamAxes: { attack: 80, control: 88, defense: 86 } },
  { id: 's5', playerKey: 'sp5', name: 'Backline Wall', pos: 'DEF', altPos: [], ovr: 90, teamAxes: { attack: 68, control: 82, defense: 95 } },
  { id: 's6', playerKey: 'sp6', name: 'Sweeper Keeper', pos: 'GK', altPos: [], ovr: 90, teamAxes: { attack: 65, control: 84, defense: 96 } },
  { id: 's7', playerKey: 'sp7', name: 'Counter Wing', pos: 'WING', altPos: ['ST'], ovr: 86, teamAxes: { attack: 89, control: 80, defense: 69 } },
  { id: 's8', playerKey: 'sp8', name: 'Fullback overlap', pos: 'DEF', altPos: ['MID'], ovr: 85, teamAxes: { attack: 77, control: 83, defense: 88 } }
];

test('mulberry32 and hashDailySeed are deterministic across runs', () => {
  const s1 = hashDailySeed('2026-12-19', 'squad', 'nba_squad');
  const s2 = hashDailySeed('2026-12-19', 'squad', 'nba_squad');
  assert.equal(s1, s2);
  assert.ok(s1 >= 100000 && s1 <= 999999);

  const rA = mulberry32(s1);
  const rB = mulberry32(s2);
  for (let i = 0; i < 10; i += 1) {
    assert.equal(rA(), rB());
  }
});

test('solveAll720Squad evaluates exact P(6,5) = 720 permutations and benches trap card', () => {
  const res = solveAll720Squad(SAMPLE_NBA_HAND, BOARD_PRESETS.nba_squad);
  assert.equal(res.permutationCount, 720);
  assert.equal(res.bestSkipped.id, 'c6');
  assert.ok(res.bestOvr >= 94, `Expected dynasty OVR >= 94, got ${res.bestOvr}`);
  assert.equal(res.bestWins, 82);
  assert.ok(res.ovrSpread >= 15);
});

test('specialist slot mismatch applies -28 OVR penalty on GK and QB slots', () => {
  const outfieldInGk = evaluateSquadSlotFit({ pos: 'ST', altPos: ['WING'], ovr: 92 }, 'GK', 'GK');
  assert.equal(outfieldInGk.penalty, -28);
  assert.equal(outfieldInGk.effectiveOvr, 64);

  const flexFit = evaluateSquadSlotFit({ pos: 'PG', altPos: ['SG'], ovr: 90 }, 'SG', null);
  assert.equal(flexFit.penalty, -4);
  assert.equal(flexFit.effectiveOvr, 86);
});

test('solveAll720Bap beats greedy 3PT lock by preserving all-88+ 5-tool bonus and shifts Guard vs Big weights', () => {
  const guardRes = solveAll720Bap(SAMPLE_NBA_HAND, BOARD_PRESETS.hoops_bap, 'guard');
  const bigRes = solveAll720Bap(SAMPLE_NBA_HAND, BOARD_PRESETS.hoops_bap, 'big');
  assert.equal(guardRes.permutationCount, 720);
  assert.equal(bigRes.permutationCount, 720);
  // Global 720 solver places c1 (95 3PT, 97 PASS) at PASS so c4 (89 3PT, 79 PASS) avoids a <80 hole and unlocks minStat >= 88 (+2 OVR)
  assert.equal(guardRes.bestAssigned.pass.id, 'c1');
  assert.equal(guardRes.bestAssigned['3pt'].id, 'c4');
  assert.ok(guardRes.bestSummary.minStat >= 88);
  assert.equal(bigRes.bestAssigned.ath.id, 'c5');
  assert.equal(bigRes.bestAssigned.def.id, 'c3');
  assert.notEqual(guardRes.bestSummary.baseOvr, bigRes.bestSummary.baseOvr);
});

test('dealGuardedHand enforces Pro positional scarcity and OPT >= targetOvr + 1', () => {
  const dealt = dealGuardedHand({
    seed: 20261219,
    pool: SAMPLE_SOCCER_POOL,
    pack: BOARD_PRESETS.soccer_squad,
    targetOvr: 84
  });
  assert.ok(dealt);
  assert.equal(dealt.deck.length, 6);
  assert.ok(dealt.opt.bestOvr >= 85, `Expected OPT >= 85, got ${dealt.opt.bestOvr}`);
  const uniquePrimary = new Set(dealt.deck.map((c) => c.pos)).size;
  assert.ok(uniquePrimary <= 4, `Pro scarcity requires <= 4 unique primary positions, got ${uniquePrimary}`);
});

test('ovrToWins and calcEfficiency respect season lengths (82, 38, 17)', () => {
  assert.equal(ovrToWins(94, 82, { cap: 94, pow: 1.55 }).label, '82-0');
  assert.equal(ovrToWins(90, 38, { cap: 90, pow: 1.55 }).label, '38-0');
  assert.equal(ovrToWins(92, 17, { cap: 92, pow: 1.55 }).label, '17-0');
  assert.equal(calcEfficiency(68, 82, 87, 94), 83);
  assert.equal(calcEfficiency(82, 82, 94, 94), 100);
});
