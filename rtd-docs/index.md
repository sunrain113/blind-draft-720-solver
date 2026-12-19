# blind-draft-720-solver

Zero-dependency ECMAScript solver for **6-card blind sports draft games**: exhaustively evaluates all P(6,5) = 720 starter or attribute assignments (5 active slots + 1 single-use Bench reserve), specialist out-of-position penalties (`GK` / `QB` `-28 OVR`), weighted 5-trait player-builder synergy rules, and deterministic Mulberry32 anti-dead-deal deck generation.

Extracted from the core simulation engine behind **[DraftBlind](https://draftblind.com/)**, a free browser-native daily blind sports draft matrix.

## Why 720 Permutations Matter in Sequential Blind Drafting

In a sequential blind draft, a player sees 6 cards one at a time with career season eras and overall ratings masked (`Era ??`, `OVR ??`), and must permanently lock each draw into one of 5 lineup or attribute slots—or spend their single Bench slot—before seeing the next card.

Once all 6 cards are revealed at settlement, there are:

```text
P(6, 5) = 6! / (6 - 5)! = 720
```

distinct ways those exact 6 cards could have been assigned across the 5 active slots (with the remaining card benched). Evaluating all 720 permutations in under `0.4 ms` enables two critical game-design guarantees:

1. **Zero Unwinnable Daily Seeds (`OPT >= Target + 1`):** Before publishing or dealing a daily seed, `dealGuardedHand` verifies that at least one permutation clears the daily dynasty benchmark by `+1 OVR` while enforcing Pro positional scarcity (`<= 4` unique primary positions across 6 cards, forcing real `FLEX -4` and Bench decisions).
2. **Post-Draft Regret & Endgame Swap Puzzles:** At settlement, comparing the player's locked lineup against the global optimum across all 720 permutations yields a fair **Placement Efficiency %** and powers an interactive 1-swap optimization puzzle.

## Live Sports Boards Powered by This Engine

- **[DraftBlind — Basketball Draft Game (82-0)](https://draftblind.com/)**: 5-position blind basketball lineup simulator (`PG`, `SG`, `SF`, `PF`, `C` + Bench) with Spacing, Defense, and Playmaking chemistry thresholds.
- **[Build a Bucket — 5-Trait Basketball Player Builder](https://draftblind.com/build-a-bucket)**: Weighted Guard vs. Big 5-trait superstar builder (`3PT`, `ATH`, `PASS`, `DEF`, `CLUTCH`).
- **[Soccer Draft Game (38-0 Football XI)](https://draftblind.com/soccer-draft-game)** & **[Build a Soccer Player](https://draftblind.com/build-a-soccer-player)**: Enforces the `-28 OVR` specialist Goalkeeper rule and `max 1 GK` builder guardrail.
- **[Football Draft Game (17-0 Gridiron)](https://draftblind.com/football-draft-game)** & **[Build a Football Player](https://draftblind.com/build-a-football-player)**: Enforces the `-28 OVR` Quarterback specialist slot and QB vs. Skill/Athlete trait weights.
- Strategy & tier breakdown: **[82-0 Game Best Players & Chemistry Guide](https://draftblind.com/82-0-game-best-players)** and **[Games Like 82-0 Comparison](https://draftblind.com/games-like-82-0)**.

## Quick Start (Node 18+ / Browser ESM)

```js
import {
  BOARD_PRESETS,
  solveAll720Squad,
  calcEfficiency
} from './src/index.js';

const result = solveAll720Squad(sixCardHand, BOARD_PRESETS.nba_squad);
console.log(`Checked ${result.permutationCount} lineups`);
console.log(`Optimal: ${result.bestOvr} OVR (${result.bestWins}-0), benching ${result.bestSkipped.name}`);
console.log(`Spread between best & worst assignment: ${result.ovrSpread} OVR`);
```

## Scoring & Positional Fit Reference

| Fit Category | Condition | Effective Card OVR Delta | Additional Team Chemistry |
| :--- | :--- | :--- | :--- |
| **Natural (`NAT`)** | `card.pos === slotPos` | `+0` | `+2 OVR` when all 5 starters are `NAT` |
| **Secondary (`FLEX`)** | `card.altPos.includes(slotPos)` | `-4` | Preserves team axis averages |
| **Out of Position (`OOP`)** | Non-specialist mismatch | `-16` | Often drags 1+ team axes below `70` (`-3 OVR`) |
| **Specialist Mismatch** | Outfield in `GK` or non-QB in `QB` (or vice versa) | `-28` | Triggers additional `-2 OVR` specialist penalty |

## Running Tests

```bash
node --test test/solver.test.js
```

## License

Released under the **MIT License**. Independent open-source game math module; not affiliated with or endorsed by any professional sports league or players association.
