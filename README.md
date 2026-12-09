# token-launch-radar-nexus

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dewamimpi1st-coder/token-launch-radar-nexus/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dewamimpi1st-coder/token-launch-radar-nexus/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Nexus Radar (radar-4) ranks pre-token DeFi protocols by an odds-weighted, curve-implied launch value: a log-log curve `log(mcap) = a + b·log(TVL)` fitted by least squares on the snapshot's own live-token comps on every run (a ≈ 7.79, b ≈ 0.47, R² ≈ 0.14 on the current snapshot — the coefficients are recomputed each run, never hard-coded), times the cohort launch odds for the protocol's age bucket. Every candidate term (category median, 7-day growth, age, chain count, robust fits, quadratic term, category partial pooling) was tested by ablation on four held-out splits and dropped from pricing, because none beat the curve alone on ≥3 of 4 splits; the dashboard shows the held-out tests, the ablation table, and a held-out interval calibration. 7-day growth is not ignored: it is 20 of the 100 points of the Alpha Opportunity Score (40 value + 25 odds + 20 momentum + 15 farm verdict), because momentum is what a farmer acts on this week. Every row also carries a stated risk assessment (interval width, single-chain concentration, sharp 7-day moves, young age, low odds, small TVL) and a costed farm verdict (FARM / MARGINAL / SKIP) decided only by the break-even share — the % of the odds-weighted implied value one farmer must receive to cover chain-aware gas + time at $20/h (FARM ≤0.001%, MARGINAL ≤0.005%, SKIP above) — with a concrete six-step farm plan and a farming roadmap. No farmer share is invented anywhere, and no launch is assumed: a protocol that records no token is said to record no token, never that it has none.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

`main.ts` (Node 22, standard library only) reads the sealed snapshot, writes the ranked board to `out/board.json`, the dashboard data to `out/data.js`, and copies `dashboard/` and `screenshots/` to `out/`, then writes `out/dossier.json` with the vendored make.fun library. Open `out/dashboard/index.html` in a browser to use the dashboard — it works fully offline, no network requests.

## The dashboard

- **Board** — all rankable pre-token protocols (the 40-protocol watchlist is the floor, never the ceiling), sortable columns, search, and advanced filters (category, chain, verdict, minimum TVL, minimum odds, watchlist only), plus a persistent watchlist (star, stored locally).
- **Alpha** — the top 25 protocols by Alpha Opportunity Score, with each score's breakdown.
- **Comps** — the live-token protocols the curve is fitted from, at the market's own values, plus category diagnostics.
- **Method** — the model, the held-out tests, the ablation table, the interval calibration, the cohort odds, the coverage and exclusions, and the data provenance.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a23jzwmt&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
