# blind-draft-720-solver

Zero-dependency vanilla JavaScript (`ESM`) combinatorial solver for **sequential 6-card blind sports draft games**: evaluates all **$P(6,5) = 720$** lineup or 5-trait player-builder permutations in `< 0.4 ms`, enforces specialist positional penalties (`GK` / `QB` `-28 OVR`), and generates deterministic Mulberry32 daily hands guaranteed never to deal an unwinnable board (`OPT >= Target + 1`).

Extracted from the production simulation engine of **[DraftBlind](https://draftblind.com/)**.

## Key Capabilities

- **Exhaustive $P(6,5) = 720$ Solver (`solveAll720Squad`, `solveAll720Bap`):** Computes the true optimal 5-starter assignment, optimal Bench discard, worst trap assignment, and full OVR distribution histogram across 6 dealt cards.
- **Positional & Chemistry Realism (`computeSquadSummary`):** Models `NAT (+0)`, `FLEX (-4)`, `OOP (-16)`, and specialist `GK` / `QB` (`-28`) slot fit alongside 3-axis team balance bonuses (`>= 80` across all 3 axes `+3 OVR`; any axis `< 70` `-3 OVR`).
- **Weighted 5-Trait Player Builder (`computeBapSummary`):** Supports dual-archetype weighting (e.g., `Guard` vs. `Big`, `Striker` vs. `Playmaker`, `QB` vs. `Skill/Athlete`) plus 5-tool completeness bonuses (`all traits >= 88` `+2 OVR`) and sub-70/sub-80 hole penalties.
- **Anti-Dead-Deal Seed Guardrail (`dealGuardedHand`):** Combines 32-bit FNV-1a + Mulberry32 seeding with Pro positional scarcity (`<= 4` unique primary positions in 6 draws) while guaranteeing `bestOvr >= targetOvr + 1`.

## Production Boards Using This Solver

- **[DraftBlind](https://draftblind.com/)** — Free online 82-0 Basketball Draft Game (5 positions + 1 Bench, no download).
- **[Build a Bucket](https://draftblind.com/build-a-bucket)** — 5-trait basketball player builder with Guard & Big presets.
- **[Soccer Draft Game (38-0)](https://draftblind.com/soccer-draft-game)** & **[Build a Soccer Player](https://draftblind.com/build-a-soccer-player)** — 5-core football XI & 5-trait footballer builder.
- **[Football Draft Game (17-0)](https://draftblind.com/football-draft-game)** & **[Build a Football Player](https://draftblind.com/build-a-football-player)** — Gridiron 17-0 squad & 5-trait player builder.
- Strategy documentation: **[82-0 Game Best Players Guide](https://draftblind.com/82-0-game-best-players)** · **[Games Like 82-0](https://draftblind.com/games-like-82-0)**.

## Usage

```js
import {
  BOARD_PRESETS,
  hashDailySeed,
  dealGuardedHand,
  solveAll720Squad
} from './src/index.js';

const seed = hashDailySeed('2026-12-19', 'squad', 'soccer_squad');
const { deck, opt } = dealGuardedHand({
  seed,
  pool: mySoccerCards,
  pack: BOARD_PRESETS.soccer_squad,
  targetOvr: 84
});

const analysis = solveAll720Squad(deck, BOARD_PRESETS.soccer_squad);
console.log(analysis.permutationCount); // 720
console.log(analysis.bestOvr, analysis.bestWins);
```

## Verification (`node --test`)

Zero external packages required (Node.js 18+ built-in test runner):

```bash
npm test
```

## Interactive Browser Sandbox (`docs/index.html`)

Open `docs/index.html` directly or host via GitHub Pages / Codeberg Pages / Hugging Face Static Spaces to play a zero-dependency 6-pick blind draft hand and inspect all 720 permutations live in the browser.

## License

MIT © 2026 [DraftBlind](https://draftblind.com/)
