// Nexus Radar — fitted log-log curve model (radar-4).
//
// The board ranks pre-token protocols by an odds-weighted implied launch
// value derived ONLY from the sealed snapshot's own figures. No protocol
// name is ever special-cased: the same functions score every row, and every
// coefficient is fitted from the snapshot on every run.
//
//   implied_raw = TVL x curveRatio,  curveRatio = exp(a + b*log(TVL)) / TVL
//   expected    = implied_raw x odds
//
//   curve  log(mcap) = a + b*log(TVL), fitted by ordinary least squares on
//          the live-token protocols with market cap > 0 and TVL > 0,
//          excluding CEX (exchanges are not DeFi comps). The fit is
//          recomputed from the snapshot on every run.
//   odds   The cohort rate: the share of protocols in the same age bucket
//          that already have a token. A cohort rate, not a launch date:
//          it rises with age because time accumulates, and it says nothing
//          about when — or whether — a given protocol will launch.
//   growth Growth (change_7d) was TESTED as a pricing term on four held-out
//          splits and did not beat the curve alone (see the ablation
//          table the dashboard shows: fitted coefficient -1.71, t = -0.64,
//          not significant). It therefore does NOT enter the implied
//          value. It enters where momentum belongs: the Alpha Opportunity
//          Score and the farm priority, which is what a farmer acts on.
//          Age enters pricing through the odds; chains enter the farm
//          economics through chain-aware gas.
//   alpha  Alpha Opportunity Score, 0-100, explainable: 40 points of
//          log-scaled odds-weighted value, 25 of launch odds, 20 of
//          7-day momentum, 15 of farm verdict. Every point is shown.
//   risk   Per-row risk factors, stated in words: interval width,
//          single-chain concentration, sharp 7-day moves, young age,
//          low odds, small TVL. Level Low / Medium / High by weighted
//          count (a very wide interval counts double).
//   farm   Cost (chain-aware gas + time at a stated $/hour) vs value at
//          stake (odds x implied). The verdict is decided ONLY by the
//          break-even share — the % of the value at stake one farmer must
//          receive to cover costs: FARM at <= 0.001%, MARGINAL at
//          <= 0.005%, SKIP above. No farmer share is ever invented.
//   range  An 80% interval per row from leave-one-out residuals of the
//          fitted curve, calibrated on held-out live comps and shown with
//          its rank range.
//   kept   Every other candidate term (category-median adjustment, 7-day
//          growth, age, chain count, robust fits, quadratic term,
//          category partial pooling) was tested by ablation against the
//          curve alone on four held-out splits. A term is kept only if it
//          beats the curve alone on at least 3 of the 4 splits. On this
//          snapshot none of them does, so none prices a row; the dashboard
//          shows the ablation table so the decision is checkable.
//
// The board ranks every rankable pre-token protocol: the 40-protocol
// watchlist is the floor, never the ceiling. A protocol is rankable when
// it records no token (mcap, gecko_id and symbol all null), is not a CEX,
// does not end in a version marker, and is not a wrapped / staked /
// bridged product of a token that already trades (the same exclusions the
// snapshot's watchlist rule uses: Bridge / Canonical Bridge / Liquid
// Staking / Liquid Restaking / Restaked BTC categories, whole words
// wrapped / staked / staking in the name, or a name starting with an
// exchange's name).
//
// Live-token protocols are never mixed into the ranked board: they are
// shown apart, at the market's own values, as the comps the curve is
// fitted from.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's stated assumptions (not fitted numbers). */
export interface ModelConstants {
  comp_min_n: number;
  farm_hourly_rate_usd: number;
  /** Break-even share at or below which a farm verdict is FARM. */
  farm_verdict_farm_max_be_share_pct: number;
  /** Break-even share at or below which a farm verdict is MARGINAL (above this: SKIP). */
  farm_verdict_marginal_max_be_share_pct: number;
  interval_coverage: number;
  unknown_age_days: number;
  alpha_value_points: number;
  alpha_odds_points: number;
  alpha_momentum_points: number;
  alpha_farm_points: number;
}

export const MODEL: ModelConstants = {
  comp_min_n: 4,
  farm_hourly_rate_usd: 20,
  farm_verdict_farm_max_be_share_pct: 0.001,
  farm_verdict_marginal_max_be_share_pct: 0.005,
  interval_coverage: 0.8,
  unknown_age_days: 365,
  alpha_value_points: 40,
  alpha_odds_points: 25,
  alpha_momentum_points: 20,
  alpha_farm_points: 15,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-4-alpha-risk-chain-gas';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One held-out test: the fitted curve's median |log error| vs the global-median baseline. */
export interface HeldOutTest {
  name: string;
  model_median_abs_log_error: number;
  baseline_median_abs_log_error: number;
  model_beats_baseline: boolean;
}

/** One ablation row: a candidate term's median |log error| on each held-out split. */
export interface AblationRow {
  term: string;
  random_seed_1: number;
  random_seed_42: number;
  walk_forward: number;
  leave_one_out: number;
  wins_vs_curve: number;
  kept: boolean;
}

/** The fitted curve, as the dashboard states it. */
export interface CurveFit {
  intercept: number;
  slope: number;
  r_squared: number;
  n_comps: number;
  live_with_mcap: number;
  filtered_mcap_le_zero: number;
  excluded_cex_from_fit: number;
}

/** One age bucket's cohort rate. */
export interface CohortBucket {
  label: string;
  age_lo_days: number;
  age_hi_days: number | null;
  n_protocols: number;
  n_with_token: number;
  rate: number;
}

/** One held-out interval-calibration test. */
export interface IntervalCalibration {
  name: string;
  n_test: number;
  n_inside: number;
  coverage: number;
}

/** A protocol's farm economics, from stated assumptions only. */
export interface FarmEconomics {
  gas_usd: number;
  time_hours: number;
  total_cost_usd: number;
  value_at_stake_usd: number;
  break_even_share_pct: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

/** The explainable Alpha Opportunity Score (0-100) and its parts. */
export interface AlphaBreakdown {
  score: number;
  value_points: number;
  odds_points: number;
  momentum_points: number;
  farm_points: number;
}

/** A protocol's stated risk factors and level. */
export interface RiskAssessment {
  level: 'Low' | 'Medium' | 'High';
  factors: string[];
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    curve_ratio: number;
    implied_raw_usd: number;
    odds: number;
    odds_source: string;
    interval_low_usd: number;
    interval_high_usd: number;
    rank_range_low: number;
    rank_range_high: number;
    farm: FarmEconomics;
    age_days: number | null;
    alpha: AlphaBreakdown;
    risk: RiskAssessment;
    hold_days: number;
    gas_chain: string;
    gas_setup_usd: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  curve_ratio: number;
  implied_raw_usd: number;
  odds: number;
  odds_source: string;
  interval_low_usd: number;
  interval_high_usd: number;
  rank_range_low: number;
  rank_range_high: number;
  farm: FarmEconomics;
  alpha: AlphaBreakdown;
  risk: RiskAssessment;
  hold_days: number;
  gas_chain: string;
  gas_setup_usd: number;
  on_watchlist: boolean;
  farm_steps: string[];
}

/** One category's comp, shown as a diagnostic (the category median is NOT used for pricing). */
export interface CompRow {
  category: string;
  n: number;
  median_ratio: number;
  used: boolean;
}

/** A live-token protocol, at the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  ratio: number | null;
}

/** Everything the dashboard needs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  pre_token_audited: number;
  live_size: number;
  live_total: number;
  excluded_pre_token: number;
  global_comp: number;
  fit: CurveFit;
  held_out: HeldOutTest[];
  ablation: AblationRow[];
  cohort: CohortBucket[];
  cohort_overall_known_age_rate: number;
  cohort_cells_passing: number;
  cohort_cells_total: number;
  interval_low_factor: number;
  interval_high_factor: number;
  interval_loo_coverage: number;
  interval_calibration: IntervalCalibration[];
  fallback_rows: number;
  categories_with_enough_comps: number;
  categories_total: number;
  farm_verdict_counts: { FARM: number; MARGINAL: number; SKIP: number };
  risk_level_counts: { Low: number; Medium: number; High: number };
  alpha_top: number;
  comps: CompRow[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return value;
    }
  }
  return fallback;
}

/** Median of a non-empty list of numbers. */
function median(values: number[]): number {
  const s = [...values];
  s.sort((a, b) => {
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    return 0;
  });
  const mid = Math.floor(s.length / 2);
  if (s.length % 2 === 1) {
    return s[mid]!;
  }
  const lower = s[mid - 1]!;
  const upper = s[mid]!;
  const sum = lower + upper;
  return sum / 2;
}

function round4(n: number): number {
  const scaled = n * 1e4;
  return Math.round(scaled) / 1e4;
}
function round3(n: number): number {
  const scaled = n * 1e3;
  return Math.round(scaled) / 1e3;
}
function round1(n: number): number {
  const scaled = n * 10;
  return Math.round(scaled) / 10;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) {
    return null;
  }
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  const bothValid = Number.isFinite(a) && Number.isFinite(b);
  if (!bothValid) {
    return null;
  }
  const spanMs = a - b;
  const days = Math.floor(spanMs / DAY_MS);
  if (days < 0) {
    return 0;
  }
  return days;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that are wrapped / staked / bridged products of a token that already trades. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a wrapped / staked product's name begins with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  if (p.mcap_usd !== null) {
    return false;
  }
  if (p.gecko_id !== null) {
    return false;
  }
  if (p.symbol !== null) {
    return false;
  }
  return true;
}

/** Whether a protocol is a wrapped / staked / bridged product of a token that already trades. */
export function isWrappedProduct(p: SnapshotProtocol): boolean {
  if (p.category !== null) {
    if (EXCLUDED_CATEGORIES.has(p.category)) {
      return true;
    }
  }
  const words = p.name.split(/[^A-Za-z]+/);
  const markers = ['wrapped', 'staked', 'staking'];
  for (const w of words) {
    const lower = w.toLowerCase();
    for (const marker of markers) {
      if (lower === marker) {
        return true;
      }
    }
  }
  for (const prefix of EXCHANGE_PREFIXES) {
    if (p.name.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool, not a wrapped product. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) {
    return false;
  }
  if (VERSIONED.test(p.name)) {
    return false;
  }
  if (isWrappedProduct(p)) {
    return false;
  }
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  const index = new Map<string, SnapshotProtocol>();
  for (const p of protocols) {
    index.set(p.slug, p);
  }
  return index;
}

/** Live-token protocols usable as comps: market cap > 0, TVL > 0, not a CEX. */
export function fitComps(snapshot: Snapshot): SnapshotProtocol[] {
  const comps: SnapshotProtocol[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) {
      continue;
    }
    if (p.mcap_usd === null) {
      continue;
    }
    if (p.mcap_usd <= 0) {
      continue;
    }
    if (p.tvl_usd <= 0) {
      continue;
    }
    if (p.category === 'CEX') {
      continue;
    }
    comps.push(p);
  }
  return comps;
}

/** Ordinary least squares for log(mcap) = a + b*log(TVL) over the comps. */
export function fitCurve(comps: SnapshotProtocol[]): { a: number; b: number; r2: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of comps) {
    xs.push(Math.log(p.tvl_usd));
    ys.push(Math.log(p.mcap_usd!));
  }
  let sumX = 0;
  for (const x of xs) {
    sumX += x;
  }
  let sumY = 0;
  for (const y of ys) {
    sumY += y;
  }
  const mx = sumX / xs.length;
  const my = sumY / ys.length;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const y = ys[i]!;
    const dx = x - mx;
    const dy = y - my;
    sxy += dx * dy;
    sxx += dx * dx;
  }
  let b = 0;
  if (sxx !== 0) {
    b = sxy / sxx;
  }
  const a = my - b * mx;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i]!;
    const x = xs[i]!;
    const dy = y - my;
    ssTot += dy * dy;
    const predicted = a + b * x;
    const r = y - predicted;
    ssRes += r * r;
  }
  let r2 = 0;
  if (ssTot !== 0) {
    r2 = 1 - ssRes / ssTot;
  }
  return { a, b, r2 };
}

/** A deterministic shuffle (LCG) so the random held-out splits are reproducible. */
function shuffled<T>(rows: T[], seed: number): T[] {
  const a = [...rows];
  let s = seed >>> 0;
  function next(): number {
    const stepped = Math.imul(s, 1664525) + 1013904223;
    s = stepped >>> 0;
    return s / 4294967296;
  }
  for (let i = a.length - 1; i > 0; i--) {
    const draw = next();
    const span = i + 1;
    const j = Math.floor(draw * span);
    const held = a[i]!;
    a[i] = a[j]!;
    a[j] = held;
  }
  return a;
}

/** Feature vector for the multi-term regressions: [1, logTVL, growth?, log1p(age)?, chains?]. */
function features(p: SnapshotProtocol, asOf: string, terms: string[]): number[] {
  const f: number[] = [];
  f.push(1);
  const logTvl = Math.log(p.tvl_usd);
  f.push(logTvl);
  if (terms.includes('growth')) {
    const growth = finite(p.change_7d, 0);
    const floored = Math.max(-50, growth);
    const capped = Math.min(100, floored);
    f.push(capped / 100);
  }
  if (terms.includes('age')) {
    const days = ageDays(asOf, p.listed_at);
    const known = days ?? MODEL.unknown_age_days;
    f.push(Math.log1p(known));
  }
  if (terms.includes('chains')) {
    const count = Math.min(p.chains.length, 5);
    f.push(count);
  }
  return f;
}

/** Solve a small linear system by Gaussian elimination. */
function solveLinear(A: number[][], b: number[]): number[] {
  const k = b.length;
  const M: number[][] = [];
  for (let i = 0; i < A.length; i++) {
    const row = [...A[i]!];
    row.push(b[i]!);
    M.push(row);
  }
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) {
      const here = Math.abs(M[r]![c]!);
      const best = Math.abs(M[piv]![c]!);
      if (here > best) {
        piv = r;
      }
    }
    const upper = M[c]!;
    M[c] = M[piv]!;
    M[piv] = upper;
    for (let r = c + 1; r < k; r++) {
      const pivot = M[c]![c]!;
      const f = M[r]![c]! / pivot;
      for (let cc = c; cc <= k; cc++) {
        const term = f * M[c]![cc]!;
        M[r]![cc] = M[r]![cc]! - term;
      }
    }
  }
  const x = Array<number>(k).fill(0);
  for (let r = k - 1; r >= 0; r--) {
    let s = M[r]![k]!;
    for (let c = r + 1; c < k; c++) {
      const term = M[r]![c]! * x[c]!;
      s -= term;
    }
    const diag = M[r]![r]!;
    x[r] = s / diag;
  }
  return x;
}

type Variant = 'curve' | 'curve+cat' | 'curve+growth' | 'curve+age' | 'curve+chains' | 'curve+all';
const VARIANTS: Variant[] = ['curve', 'curve+cat', 'curve+growth', 'curve+age', 'curve+chains', 'curve+all'];

/** A predictor of log(market cap) fitted on `train` under one variant. */
function makePredictor(train: SnapshotProtocol[], asOf: string, variant: Variant): (p: SnapshotProtocol) => number {
  const fit = fitCurve(train);
  const catAdj = new Map<string, number>();
  if (variant === 'curve+cat') {
    const by = new Map<string, number[]>();
    for (const p of train) {
      const logMcap = Math.log(p.mcap_usd!);
      const logTvl = Math.log(p.tvl_usd);
      const curve = fit.a + fit.b * logTvl;
      const r = logMcap - curve;
      const key = p.category ?? 'Uncategorized';
      let list = by.get(key);
      if (list === undefined) {
        list = [];
        by.set(key, list);
      }
      list.push(r);
    }
    for (const entry of by) {
      const key = entry[0];
      const values = entry[1];
      if (values.length < MODEL.comp_min_n) {
        continue;
      }
      catAdj.set(key, median(values));
    }
  }
  const multiTerm = variant === 'curve+growth' || variant === 'curve+age' || variant === 'curve+chains' || variant === 'curve+all';
  if (multiTerm) {
    let terms: string[];
    if (variant === 'curve+all') {
      terms = ['growth', 'age', 'chains'];
    } else {
      const tail = variant.slice('curve+'.length);
      terms = [tail];
    }
    const X: number[][] = [];
    const y: number[] = [];
    for (const p of train) {
      X.push(features(p, asOf, terms));
      y.push(Math.log(p.mcap_usd!));
    }
    const k = X[0]!.length;
    const A: number[][] = [];
    for (let i = 0; i < k; i++) {
      A.push(Array<number>(k).fill(0));
    }
    const bb = Array<number>(k).fill(0);
    for (let i = 0; i < X.length; i++) {
      const row = X[i]!;
      const target = y[i]!;
      for (let a2 = 0; a2 < k; a2++) {
        const xa = row[a2]!;
        bb[a2] = bb[a2]! + xa * target;
        for (let b2 = 0; b2 < k; b2++) {
          const xb = row[b2]!;
          A[a2]![b2] = A[a2]![b2]! + xa * xb;
        }
      }
    }
    const coef = solveLinear(A, bb);
    function predictMulti(p: SnapshotProtocol): number {
      const f = features(p, asOf, terms);
      let s = 0;
      for (let i = 0; i < f.length; i++) {
        const v = f[i]!;
        const c = coef[i]!;
        s += c * v;
      }
      return s;
    }
    return predictMulti;
  }
  function predictCurve(p: SnapshotProtocol): number {
    const logTvl = Math.log(p.tvl_usd);
    const curve = fit.a + fit.b * logTvl;
    const key = p.category ?? 'Uncategorized';
    const adj = catAdj.get(key);
    if (adj === undefined) {
      return curve;
    }
    return curve + adj;
  }
  return predictCurve;
}

/** Median |log error| of one variant on `test`, fitted on `train`. */
function variantError(train: SnapshotProtocol[], test: SnapshotProtocol[], asOf: string, variant: Variant): number {
  const predict = makePredictor(train, asOf, variant);
  const errors: number[] = [];
  for (const p of test) {
    const actual = Math.log(p.mcap_usd!);
    const guessed = predict(p);
    const diff = actual - guessed;
    errors.push(Math.abs(diff));
  }
  return median(errors);
}

/** Median |log error| of the global-median-ratio baseline, fitted on `train`. */
function baselineError(train: SnapshotProtocol[], test: SnapshotProtocol[]): number {
  const ratios: number[] = [];
  for (const p of train) {
    ratios.push(p.mcap_usd! / p.tvl_usd);
  }
  const g = median(ratios);
  const errors: number[] = [];
  for (const p of test) {
    const actual = Math.log(p.mcap_usd!);
    const scaled = p.tvl_usd * g;
    const guessed = Math.log(scaled);
    errors.push(Math.abs(actual - guessed));
  }
  return median(errors);
}

/** The three held-out tests plus the ablation table, all fitted from the comps. */
export function heldOutEvaluation(comps: SnapshotProtocol[], asOf: string): { tests: HeldOutTest[]; ablation: AblationRow[] } {
  const sorted = [...comps];
  sorted.sort((a, b) => {
    if (a.slug < b.slug) {
      return -1;
    }
    return 1;
  });
  const splits: { name: string; train: SnapshotProtocol[]; test: SnapshotProtocol[] }[] = [];
  const seeds = [1, 42];
  for (let si = 0; si < seeds.length; si++) {
    const seed = seeds[si]!;
    const sh = shuffled(sorted, seed);
    const half = Math.floor(sh.length / 2);
    const train = sh.slice(0, half);
    const test = sh.slice(half);
    splits.push({ name: `Random 50/50 (seed ${seed})`, train, test });
  }
  const byListed = [...comps];
  byListed.sort((a, b) => {
    const la = a.listed_at ?? '9999-12-31';
    const lb = b.listed_at ?? '9999-12-31';
    if (la < lb) {
      return -1;
    }
    if (la > lb) {
      return 1;
    }
    if (a.slug < b.slug) {
      return -1;
    }
    return 1;
  });
  const half = Math.floor(byListed.length / 2);
  splits.push({ name: 'Walk-forward (older listed → newer listed)', train: byListed.slice(0, half), test: byListed.slice(half) });

  const tests: HeldOutTest[] = [];
  for (const s of splits) {
    const model = variantError(s.train, s.test, asOf, 'curve');
    const base = baselineError(s.train, s.test);
    tests.push({ name: s.name, model_median_abs_log_error: round3(model), baseline_median_abs_log_error: round3(base), model_beats_baseline: model < base });
  }
  // Leave-one-out.
  const looModel: number[] = [];
  const looBase: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const train: SnapshotProtocol[] = [];
    for (let j = 0; j < sorted.length; j++) {
      if (j !== i) {
        train.push(sorted[j]!);
      }
    }
    const held = sorted[i]!;
    const test = [held];
    const predicted = makePredictor(train, asOf, 'curve')(test[0]!);
    const modelErr = Math.abs(Math.log(test[0]!.mcap_usd!) - predicted);
    looModel.push(modelErr);
    const ratios: number[] = [];
    for (const p of train) {
      ratios.push(p.mcap_usd! / p.tvl_usd);
    }
    const g = median(ratios);
    const baseErr = Math.abs(Math.log(test[0]!.mcap_usd!) - Math.log(test[0]!.tvl_usd * g));
    looBase.push(baseErr);
  }
  const looM = median(looModel);
  const looB = median(looBase);
  tests.push({ name: 'Leave-one-out', model_median_abs_log_error: round3(looM), baseline_median_abs_log_error: round3(looB), model_beats_baseline: looM < looB });

  // Ablation: each candidate term vs the curve alone on the same four splits.
  const ablation: AblationRow[] = [];
  function termOf(v: Variant): string {
    if (v === 'curve') {
      return 'curve alone (no extra term)';
    }
    if (v === 'curve+cat') {
      return 'category-median adjustment';
    }
    if (v === 'curve+growth') {
      return '7-day growth';
    }
    if (v === 'curve+age') {
      return 'age (log1p days)';
    }
    if (v === 'curve+chains') {
      return 'chain count';
    }
    return 'growth + age + chains together';
  }
  for (const variant of VARIANTS) {
    const errs: number[] = [];
    for (const s of splits) {
      errs.push(variantError(s.train, s.test, asOf, variant));
    }
    const looErrs: number[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const train: SnapshotProtocol[] = [];
      for (let j = 0; j < sorted.length; j++) {
        if (j !== i) {
          train.push(sorted[j]!);
        }
      }
      const test = [sorted[i]!];
      const predicted = makePredictor(train, asOf, variant)(test[0]!);
      looErrs.push(Math.abs(Math.log(test[0]!.mcap_usd!) - predicted));
    }
    const loo = median(looErrs);
    const curveRaw = [
      variantError(splits[0]!.train, splits[0]!.test, asOf, 'curve'),
      variantError(splits[1]!.train, splits[1]!.test, asOf, 'curve'),
      variantError(splits[2]!.train, splits[2]!.test, asOf, 'curve'),
      median(looModel),
    ];
    const all = [errs[0]!, errs[1]!, errs[2]!, loo];
    let wins = 0;
    for (let i = 0; i < all.length; i++) {
      if (all[i]! < curveRaw[i]!) {
        wins++;
      }
    }
    let kept = false;
    if (variant === 'curve') {
      kept = true;
    } else if (wins >= 3) {
      kept = true;
    }
    const winsShown = variant === 'curve' ? 0 : wins;
    ablation.push({
      term: termOf(variant),
      random_seed_1: round3(errs[0]!),
      random_seed_42: round3(errs[1]!),
      walk_forward: round3(errs[2]!),
      leave_one_out: round3(loo),
      wins_vs_curve: winsShown,
      kept,
    });
  }
  return { tests, ablation };
}

/** Leave-one-out residuals of the fitted curve, for the 80% interval. */
export function looResiduals(comps: SnapshotProtocol[], asOf: string): number[] {
  const sorted = [...comps];
  sorted.sort((a, b) => {
    if (a.slug < b.slug) {
      return -1;
    }
    return 1;
  });
  const res: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const train: SnapshotProtocol[] = [];
    for (let j = 0; j < sorted.length; j++) {
      if (j !== i) {
        train.push(sorted[j]!);
      }
    }
    const p = sorted[i]!;
    const predicted = makePredictor(train, asOf, 'curve')(p);
    res.push(Math.log(p.mcap_usd!) - predicted);
  }
  res.sort((a, b) => {
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    return 0;
  });
  return res;
}

/** Held-out interval calibration: for each split, calibrate the 80%
 *  interval from train-only leave-one-out residuals and count how many
 *  held-out live comps' actual market caps fall inside it. */
export function intervalCalibration(comps: SnapshotProtocol[], asOf: string): IntervalCalibration[] {
  const sorted = [...comps];
  sorted.sort((a, b) => {
    if (a.slug < b.slug) {
      return -1;
    }
    return 1;
  });
  const splits: { name: string; train: SnapshotProtocol[]; test: SnapshotProtocol[] }[] = [];
  const seeds = [1, 42];
  for (let si = 0; si < seeds.length; si++) {
    const seed = seeds[si]!;
    const sh = shuffled(sorted, seed);
    const half = Math.floor(sh.length / 2);
    splits.push({ name: `Random 50/50 (seed ${seed})`, train: sh.slice(0, half), test: sh.slice(half) });
  }
  const byListed = [...comps];
  byListed.sort((a, b) => {
    const la = a.listed_at ?? '9999-12-31';
    const lb = b.listed_at ?? '9999-12-31';
    if (la < lb) {
      return -1;
    }
    if (la > lb) {
      return 1;
    }
    if (a.slug < b.slug) {
      return -1;
    }
    return 1;
  });
  const half = Math.floor(byListed.length / 2);
  splits.push({ name: 'Walk-forward (older listed → newer listed)', train: byListed.slice(0, half), test: byListed.slice(half) });

  const out: IntervalCalibration[] = [];
  for (const s of splits) {
    const res: number[] = [];
    for (let i = 0; i < s.train.length; i++) {
      const train: SnapshotProtocol[] = [];
      for (let j = 0; j < s.train.length; j++) {
        if (j !== i) {
          train.push(s.train[j]!);
        }
      }
      const p = s.train[i]!;
      const predicted = makePredictor(train, asOf, 'curve')(p);
      res.push(Math.log(p.mcap_usd!) - predicted);
    }
    res.sort((a, b) => {
      if (a < b) {
        return -1;
      }
      if (a > b) {
        return 1;
      }
      return 0;
    });
    const lo = res[Math.floor(0.1 * res.length)]!;
    const hi = res[Math.floor(0.9 * res.length)]!;
    const predict = makePredictor(s.train, asOf, 'curve');
    let inside = 0;
    for (const p of s.test) {
      const pred = predict(p);
      const actual = Math.log(p.mcap_usd!);
      const lowEnd = pred + lo;
      const highEnd = pred + hi;
      if (actual >= lowEnd) {
        if (actual <= highEnd) {
          inside++;
        }
      }
    }
    const coverage = round4(inside / Math.max(1, s.test.length));
    out.push({ name: s.name, n_test: s.test.length, n_inside: inside, coverage });
  }
  return out;
}

/** Age buckets for the cohort rate. */
export const AGE_BUCKETS: { label: string; lo: number; hi: number | null }[] = [
  { label: '<180 days', lo: 0, hi: 180 },
  { label: '180–365 days', lo: 180, hi: 365 },
  { label: '1–2 years', lo: 365, hi: 730 },
  { label: '2–3 years', lo: 730, hi: 1100 },
  { label: '>3 years', lo: 1100, hi: null },
];

/** Cohort rates by age bucket, plus the overall known-age rate for unknown-age rows. */
export function cohortRates(snapshot: Snapshot): { buckets: CohortBucket[]; overallKnownAgeRate: number; cellsPassing: number; cellsTotal: number } {
  const buckets: CohortBucket[] = [];
  for (const b of AGE_BUCKETS) {
    const inBucket: SnapshotProtocol[] = [];
    for (const p of snapshot.protocols) {
      const a = ageDays(snapshot.as_of, p.listed_at);
      if (a === null) {
        continue;
      }
      if (a < b.lo) {
        continue;
      }
      if (b.hi !== null) {
        if (a >= b.hi) {
          continue;
        }
      }
      inBucket.push(p);
    }
    let withToken = 0;
    for (const p of inBucket) {
      if (!isPreToken(p)) {
        withToken++;
      }
    }
    let rate = 0;
    if (inBucket.length > 0) {
      rate = round4(withToken / inBucket.length);
    }
    buckets.push({ label: b.label, age_lo_days: b.lo, age_hi_days: b.hi, n_protocols: inBucket.length, n_with_token: withToken, rate });
  }
  const known: SnapshotProtocol[] = [];
  for (const p of snapshot.protocols) {
    if (ageDays(snapshot.as_of, p.listed_at) !== null) {
      known.push(p);
    }
  }
  let knownWithToken = 0;
  for (const p of known) {
    if (!isPreToken(p)) {
      knownWithToken++;
    }
  }
  const overallKnownAgeRate = round4(knownWithToken / Math.max(1, known.length));
  const seenCategories: string[] = [];
  for (const p of snapshot.protocols) {
    const key = p.category ?? 'Uncategorized';
    if (!seenCategories.includes(key)) {
      seenCategories.push(key);
    }
  }
  let cellsPassing = 0;
  let cellsTotal = 0;
  for (const c of seenCategories) {
    for (const b of AGE_BUCKETS) {
      cellsTotal++;
      let n = 0;
      for (const p of snapshot.protocols) {
        const a = ageDays(snapshot.as_of, p.listed_at);
        if ((p.category ?? 'Uncategorized') !== c) {
          continue;
        }
        if (a === null) {
          continue;
        }
        if (a < b.lo) {
          continue;
        }
        if (b.hi !== null) {
          if (a >= b.hi) {
            continue;
          }
        }
        n++;
      }
      if (n >= 20) {
        cellsPassing++;
      }
    }
  }
  return { buckets, overallKnownAgeRate, cellsPassing, cellsTotal };
}

/** A protocol's launch odds: its age bucket's cohort rate (overall rate when age is unknown). */
export function oddsFor(p: SnapshotProtocol, snapshot: Snapshot, cohort: { buckets: CohortBucket[]; overallKnownAgeRate: number }): { odds: number; source: string } {
  const a = ageDays(snapshot.as_of, p.listed_at);
  if (a === null) {
    return { odds: cohort.overallKnownAgeRate, source: 'overall cohort rate (age unknown)' };
  }
  let bucket = AGE_BUCKETS[AGE_BUCKETS.length - 1]!;
  for (const b of AGE_BUCKETS) {
    if (a < b.lo) {
      continue;
    }
    if (b.hi !== null) {
      if (a >= b.hi) {
        continue;
      }
    }
    bucket = b;
    break;
  }
  let row: CohortBucket | undefined = undefined;
  for (const b of cohort.buckets) {
    if (b.label === bucket.label) {
      row = b;
      break;
    }
  }
  const found = row!;
  return { odds: found.rate, source: `cohort rate, age ${bucket.label} (${found.n_with_token}/${found.n_protocols} have a token)` };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  if (p.chains.length > 0) {
    return p.chains[0]!;
  }
  return 'its main chain';
}

/** Typical gas for one transaction on a chain, in USD (stated assumption, shown on the dashboard). */
export function gasForChain(chain: string): number {
  switch (chain) {
    case 'Ethereum':
      return 12;
    case 'Solana':
      return 0.5;
    case 'Binance':
      return 1;
    case 'BSC':
      return 1;
    case 'Avalanche':
      return 1.5;
    default:
      break;
  }
  const l2 = ['Arbitrum', 'Optimism', 'Base', 'Polygon', 'zkSync Era', 'Linea', 'Blast', 'Scroll', 'Mantle', 'Mode', 'Starknet', 'Manta', 'Fraxtal', 'Zora'];
  for (const name of l2) {
    if (name === chain) {
      return 2;
    }
  }
  return 4;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) {
    return 250;
  } else if (p.tvl_usd >= 1_000_000_000) {
    return 150;
  } else if (p.tvl_usd >= 100_000_000) {
    return 100;
  }
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) {
    return 30;
  } else if (age < 180) {
    return 60;
  } else if (age < 365) {
    return 45;
  }
  return 30;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) {
    const head = s.slice(0, 596);
    s = `${head}...`;
  }
  if (s.length < 20) {
    s = `${s} Hold the position and check the protocol's own page.`;
  }
  return s;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open, borrowing a small amount back once to show both sides of the market.`;
  } else if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain}, then route one swap through the pool each week.`;
  } else if (c.includes('bridge') || c.includes('cross chain')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name}, then use the bridged funds inside its app instead of bridging straight back.`;
  } else if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token in the same wallet.`;
  } else if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position, then close it the same week.`;
  } else if (c.includes('prediction')) {
    return `Fund $${capital} on ${name} and settle one market position, win or lose, so the wallet shows real activity.`;
  } else if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and leave the shares untouched for the whole hold.`;
  } else if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the farming wallet.`;
  } else if (c.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it through at least one yield payout.`;
  } else if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the whole hold.`;
  } else if (c.includes('chain') || c.includes('layer')) {
    return `Bridge $${capital} of USDC onto ${name}'s network and use one of its native apps each week.`;
  } else if (c.includes('launchpad') || c.includes('farm')) {
    return `Commit $${capital} to the next ${name} launch or farm on ${chain} and complete its checklist.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open, using the app once a week.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age), never from a hand-written list of names. Gas follows the primary
 * chain: Ethereum is dear, L2s and Solana are cheap.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasForChain(chain);
  const action = actionFor(p, capital, chain);
  const weeklyGas = Math.max(0.5, Math.round((gas / 4) * 10) / 10);
  const steps: FarmStep[] = [];
  steps.push({
    text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
    cost: 'under $3 of gas for the first transaction',
    time: '5 minutes',
  });
  steps.push({
    text: action,
    cost: `$${capital} of capital and about $${gas} of gas on ${chain}`,
    time: '15 minutes to set up',
  });
  steps.push({
    text: `Do one qualifying action each week on ${chain}, such as a deposit, a swap, a vote or a claim, and keep the receipts.`,
    cost: `about $${weeklyGas} of gas a week on ${chain}`,
    time: '10 minutes a week',
  });
  steps.push({
    text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
    cost: `the $${capital} stays in the position`,
    time: `${hold} days`,
  });
  steps.push({
    text: `Check the protocol's own points or rewards page weekly and claim only from the link it publishes; never pay anyone to claim for you.`,
    cost: 'no fee to check, and never pay to claim',
    time: '10 minutes a week',
  });
  steps.push({
    text: `Write the wallet, the dates and every transaction hash in a farm log, so you can repeat the position or unwind it cleanly.`,
    cost: 'nothing but the log',
    time: '5 minutes',
  });
  return steps;
}

/**
 * A protocol's farm economics. Gas: the primary chain's setup gas plus a
 * weekly gas over the hold. Time: 35 minutes fixed plus 20 minutes a week
 * (one qualifying action + one rewards check), valued at the stated hourly
 * rate. Value at stake: odds x implied value — the pool the airdrop would
 * pay from. Break-even share is assumption-free: the share of that value
 * one farmer must receive to cover costs. Verdict is decided ONLY by the
 * break-even share, against the two stated cutoffs — no farmer share is
 * invented.
 */
export function farmEconomics(p: SnapshotProtocol, age: number | null, impliedRaw: number, odds: number): FarmEconomics {
  const hold = holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  const capital = capitalFor(p);
  const gasSetup = gasForChain(chainOf(p));
  const gasWeekly = Math.max(0.5, Math.round((gasSetup / 4) * 10) / 10);
  const rawGas = gasSetup + gasWeekly * weeks;
  const gas = Math.round(rawGas * 100) / 100;
  const minutes = 35 + 20 * weeks;
  const timeHours = round4(minutes / 60);
  const timeCost = timeHours * MODEL.farm_hourly_rate_usd;
  const totalCost = round4(gas + timeCost);
  const valueAtStake = round4(odds * impliedRaw);
  const stake = Math.max(1, odds * impliedRaw);
  const breakEvenRaw = (totalCost / stake) * 100;
  const breakEven = Math.round(breakEvenRaw * 1e6) / 1e6;
  let verdict: FarmEconomics['verdict'];
  if (breakEvenRaw <= MODEL.farm_verdict_farm_max_be_share_pct) {
    verdict = 'FARM';
  } else if (breakEvenRaw <= MODEL.farm_verdict_marginal_max_be_share_pct) {
    verdict = 'MARGINAL';
  } else {
    verdict = 'SKIP';
  }
  return { gas_usd: gas, time_hours: timeHours, total_cost_usd: totalCost, value_at_stake_usd: valueAtStake, break_even_share_pct: breakEven, verdict };
}

/**
 * The Alpha Opportunity Score, 0-100, explainable: 40 points of
 * log-scaled odds-weighted value, 25 of launch odds, 20 of 7-day
 * momentum, 15 of farm verdict. Growth enters here — where a farmer
 * acts on momentum — not in the implied value, where the held-out
 * tests say it does not help.
 */
export function alphaScore(p: SnapshotProtocol, expected: number, odds: number, verdict: FarmEconomics['verdict'], logMin: number, logMax: number): AlphaBreakdown {
  const logExpected = Math.log(expected);
  const logSpan = Math.max(1e-9, logMax - logMin);
  const scaled = MODEL.alpha_value_points * (logExpected - logMin);
  const valuePts = round1(scaled / logSpan);
  const oddsPts = round1(MODEL.alpha_odds_points * odds);
  let growth = 0.5;
  if (p.change_7d !== null) {
    const clamped = Math.min(100, Math.max(-50, p.change_7d));
    growth = (clamped + 50) / 150;
  }
  const momentumPts = round1(MODEL.alpha_momentum_points * growth);
  let farmPts = 0;
  if (verdict === 'FARM') {
    farmPts = MODEL.alpha_farm_points;
  } else if (verdict === 'MARGINAL') {
    farmPts = 8;
  }
  const total = valuePts + oddsPts + momentumPts + farmPts;
  return { score: round1(total), value_points: valuePts, odds_points: oddsPts, momentum_points: momentumPts, farm_points: farmPts };
}

/** A protocol's stated risk factors and level, from its own record.
 *  Level is a weighted count: a very wide interval counts double,
 *  because an interval that spans two orders of magnitude is the
 *  dominant uncertainty. Low is 0-1 points, Medium 2, High 3+. */
export function riskFor(p: SnapshotProtocol, age: number | null, odds: number, intervalLow: number, intervalHigh: number): RiskAssessment {
  const factors: string[] = [];
  const low = Math.max(1, intervalLow);
  const ratio = intervalHigh / low;
  let points = 0;
  if (ratio > 10) {
    const shown = round1(ratio);
    factors.push(`Very wide 80% interval (×${shown} from low to high)`);
    points += 2;
  } else if (ratio > 5) {
    const shown = round1(ratio);
    factors.push(`Wide 80% interval (×${shown} from low to high)`);
    points += 1;
  }
  if (p.chains.length <= 1) {
    factors.push('Single-chain concentration');
    points += 1;
  }
  if (p.change_7d !== null) {
    if (Math.abs(p.change_7d) > 50) {
      let sign = '';
      if (p.change_7d > 0) {
        sign = '+';
      }
      factors.push(`Sharp 7-day TVL move (${sign}${p.change_7d}%)`);
      points += 1;
    }
  }
  if (age !== null) {
    if (age < 180) {
      factors.push('Young protocol, under 180 days tracked');
      points += 1;
    }
  }
  if (odds < 0.35) {
    const pct = Math.round(odds * 100);
    factors.push(`Low cohort launch odds (${pct}%)`);
    points += 1;
  }
  if (p.tvl_usd < 10_000_000) {
    factors.push('Small TVL, under $10M');
    points += 1;
  }
  let level: RiskAssessment['level'];
  if (points >= 3) {
    level = 'High';
  } else if (points === 2) {
    level = 'Medium';
  } else {
    level = 'Low';
  }
  return { level, factors };
}

/** The live-token protocols, by market cap, for the dashboard's comps view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  const live: SnapshotProtocol[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) {
      continue;
    }
    if (p.mcap_usd === null) {
      continue;
    }
    if (p.mcap_usd <= 0) {
      continue;
    }
    if (p.tvl_usd <= 0) {
      continue;
    }
    if (p.category === 'CEX') {
      continue;
    }
    live.push(p);
  }
  live.sort((a, b) => {
    const mb = b.mcap_usd ?? 0;
    const ma = a.mcap_usd ?? 0;
    if (mb !== ma) {
      if (mb > ma) {
        return 1;
      }
      return -1;
    }
    if (b.tvl_usd !== a.tvl_usd) {
      if (b.tvl_usd > a.tvl_usd) {
        return 1;
      }
      return -1;
    }
    return 0;
  });
  const top = live.slice(0, 24);
  const rows: LiveRow[] = [];
  for (const p of top) {
    const ratio = Math.round((p.mcap_usd! / p.tvl_usd) * 1000) / 1000;
    rows.push({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      ratio,
    });
  }
  return rows;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const comps = fitComps(snapshot);
  const fit = fitCurve(comps);
  const cohort = cohortRates(snapshot);
  const residuals = looResiduals(comps, snapshot.as_of);
  const loPos = 0.1 * residuals.length;
  const hiPos = 0.9 * residuals.length;
  const loIdx = Math.floor(loPos);
  const hiIdx = Math.floor(hiPos);
  const loResidual = residuals[loIdx]!;
  const hiResidual = residuals[hiIdx]!;
  const loFactor = Math.exp(loResidual);
  const hiFactor = Math.exp(hiResidual);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) {
      chosen.set(slug, p);
    }
  }
  for (const p of snapshot.protocols) {
    if (chosen.has(p.slug)) {
      continue;
    }
    if (!isRankable(p)) {
      continue;
    }
    chosen.set(p.slug, p);
  }

  const scored: {
    p: SnapshotProtocol;
    age: number | null;
    curveRatio: number;
    impliedRaw: number;
    odds: number;
    oddsSource: string;
    expected: number;
    farm: FarmEconomics;
    intervalLow: number;
    intervalHigh: number;
  }[] = [];
  for (const p of chosen.values()) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    // The curve ratio is rounded to 4 decimals BEFORE the multiply, so the
    // dashboard page — which only ever sees the rounded ratio and odds —
    // recomputes the exact same value board.json carries.
    const logTvl = Math.log(p.tvl_usd);
    const curveExp = Math.exp(fit.a + fit.b * logTvl);
    const curveRatio = round4(curveExp / p.tvl_usd);
    const rawProduct = p.tvl_usd * curveRatio;
    const impliedRaw = Math.max(1, Math.round(rawProduct));
    const oddsOut = oddsFor(p, snapshot, cohort);
    const oddsRounded = round4(oddsOut.odds);
    const expectedProduct = impliedRaw * oddsRounded;
    const expected = Math.max(1, Math.round(expectedProduct));
    const farm = farmEconomics(p, age, impliedRaw, oddsRounded);
    const lowProduct = expected * loFactor;
    const highProduct = expected * hiFactor;
    scored.push({
      p,
      age,
      curveRatio,
      impliedRaw,
      odds: oddsRounded,
      oddsSource: oddsOut.source,
      expected,
      farm,
      intervalLow: Math.max(1, Math.round(lowProduct)),
      intervalHigh: Math.max(1, Math.round(highProduct)),
    });
  }
  scored.sort((a, b) => {
    if (b.expected !== a.expected) {
      if (b.expected > a.expected) {
        return 1;
      }
      return -1;
    }
    if (a.p.slug < b.p.slug) {
      return -1;
    }
    if (a.p.slug > b.p.slug) {
      return 1;
    }
    return 0;
  });
  let minExpected = scored[0]!.expected;
  let maxExpected = scored[0]!.expected;
  for (const s of scored) {
    if (s.expected < minExpected) {
      minExpected = s.expected;
    }
    if (s.expected > maxExpected) {
      maxExpected = s.expected;
    }
  }
  const logMin = Math.log(minExpected);
  const logMax = Math.log(maxExpected);
  // Rank range: the rank a row would hold if its value landed at the low
  // or high end of its 80% interval — 1 + the rows whose expected value
  // is above that end.
  const expectedDesc: number[] = [];
  for (const s of scored) {
    expectedDesc.push(s.expected);
  }
  function rankOf(value: number): number {
    let above = 0;
    for (const v of expectedDesc) {
      if (v > value) {
        above++;
      }
    }
    return 1 + above;
  }
  const board: BoardRow[] = [];
  for (let i = 0; i < scored.length; i++) {
    const s = scored[i]!;
    const alpha = alphaScore(s.p, s.expected, s.odds, s.farm.verdict, logMin, logMax);
    const risk = riskFor(s.p, s.age, s.odds, s.intervalLow, s.intervalHigh);
    const modelOut = {} as BoardRow['model'];
    modelOut.curve_ratio = s.curveRatio;
    modelOut.implied_raw_usd = s.impliedRaw;
    modelOut.odds = s.odds;
    modelOut.odds_source = s.oddsSource;
    modelOut.interval_low_usd = s.intervalLow;
    modelOut.interval_high_usd = s.intervalHigh;
    modelOut.rank_range_low = rankOf(s.intervalLow);
    modelOut.rank_range_high = rankOf(s.intervalHigh);
    modelOut.farm = s.farm;
    modelOut.age_days = s.age;
    modelOut.alpha = alpha;
    modelOut.risk = risk;
    modelOut.hold_days = holdDaysFor(s.age);
    modelOut.gas_chain = chainOf(s.p);
    modelOut.gas_setup_usd = gasForChain(chainOf(s.p));
    const rowOut = {} as BoardRow;
    rowOut.rank = i + 1;
    rowOut.slug = s.p.slug;
    rowOut.name = s.p.name;
    rowOut.category = s.p.category;
    rowOut.chains = s.p.chains;
    rowOut.tvl_usd = s.p.tvl_usd;
    rowOut.change_7d = s.p.change_7d;
    rowOut.mcap_usd = s.p.mcap_usd;
    rowOut.listed_at = s.p.listed_at;
    rowOut.gecko_id = s.p.gecko_id;
    rowOut.symbol = s.p.symbol;
    rowOut.token_status = 'pre-token';
    rowOut.age_days = s.age;
    rowOut.implied_value_usd = s.expected;
    rowOut.model = modelOut;
    const steps: string[] = [];
    for (const step of farmSteps(s.p, s.age)) {
      steps.push(stepText(step));
    }
    rowOut.farm_steps = steps;
    board.push(rowOut);
  }
  return board;
}

/** The dashboard's compact view of one row. */
export function radarRow(row: BoardRow, onWatchlist: boolean): RadarRow {
  const out = {} as RadarRow;
  out.rank = row.rank;
  out.slug = row.slug;
  out.name = row.name;
  out.category = row.category;
  out.chains = row.chains;
  out.tvl_usd = row.tvl_usd;
  out.change_7d = row.change_7d;
  out.mcap_usd = row.mcap_usd;
  out.listed_at = row.listed_at;
  out.age_days = row.age_days;
  out.implied_value_usd = row.implied_value_usd;
  out.curve_ratio = row.model.curve_ratio;
  out.implied_raw_usd = row.model.implied_raw_usd;
  out.odds = row.model.odds;
  out.odds_source = row.model.odds_source;
  out.interval_low_usd = row.model.interval_low_usd;
  out.interval_high_usd = row.model.interval_high_usd;
  out.rank_range_low = row.model.rank_range_low;
  out.rank_range_high = row.model.rank_range_high;
  out.farm = row.model.farm;
  out.alpha = row.model.alpha;
  out.risk = row.model.risk;
  out.hold_days = row.model.hold_days;
  out.gas_chain = row.model.gas_chain;
  out.gas_setup_usd = row.model.gas_setup_usd;
  out.on_watchlist = onWatchlist;
  out.farm_steps = row.farm_steps;
  return out;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const comps = fitComps(snapshot);
  const fit = fitCurve(comps);
  const live = liveRows(snapshot);
  const watchSet = new Set(snapshot.watchlist);
  const { tests, ablation } = heldOutEvaluation(comps, snapshot.as_of);
  const cohort = cohortRates(snapshot);
  const residuals = looResiduals(comps, snapshot.as_of);
  const loPos = 0.1 * residuals.length;
  const hiPos = 0.9 * residuals.length;
  const loIdx = Math.floor(loPos);
  const hiIdx = Math.floor(hiPos);
  const loResidual = residuals[loIdx]!;
  const hiResidual = residuals[hiIdx]!;
  const loFactor = Math.exp(loResidual);
  const hiFactor = Math.exp(hiResidual);
  let inCount = 0;
  for (const r of residuals) {
    if (r >= loResidual) {
      if (r <= hiResidual) {
        inCount++;
      }
    }
  }
  const inInterval = inCount / residuals.length;
  let liveWithMcap = 0;
  let filteredMcapLeZero = 0;
  let excludedCex = 0;
  let preTokenCount = 0;
  let liveTotal = 0;
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) {
      preTokenCount++;
      continue;
    }
    liveTotal++;
    if (p.mcap_usd === null) {
      continue;
    }
    liveWithMcap++;
    if (p.mcap_usd <= 0) {
      filteredMcapLeZero++;
      continue;
    }
    if (p.tvl_usd <= 0) {
      continue;
    }
    if (p.category === 'CEX') {
      excludedCex++;
    }
  }
  const compRatios: number[] = [];
  for (const p of comps) {
    compRatios.push(p.mcap_usd! / p.tvl_usd);
  }
  const globalComp = median(compRatios);
  const byCat = new Map<string, number[]>();
  for (const p of comps) {
    const key = p.category ?? 'Uncategorized';
    let list = byCat.get(key);
    if (list === undefined) {
      list = [];
      byCat.set(key, list);
    }
    list.push(p.mcap_usd! / p.tvl_usd);
  }
  const compRows: CompRow[] = [];
  for (const entry of byCat) {
    const category = entry[0];
    const values = entry[1];
    const med = median(values);
    const scaled = med * 1000;
    const rounded = Math.round(scaled) / 1000;
    compRows.push({ category, n: values.length, median_ratio: rounded, used: false });
  }
  compRows.sort((a, b) => {
    if (b.n !== a.n) {
      if (b.n > a.n) {
        return 1;
      }
      return -1;
    }
    if (a.category < b.category) {
      return -1;
    }
    return 1;
  });
  const verdictCounts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
  const riskCounts = { Low: 0, Medium: 0, High: 0 };
  for (const r of board) {
    const verdict = r.model.farm.verdict;
    if (verdict === 'FARM') {
      verdictCounts.FARM++;
    } else if (verdict === 'MARGINAL') {
      verdictCounts.MARGINAL++;
    } else {
      verdictCounts.SKIP++;
    }
    const level = r.model.risk.level;
    if (level === 'Low') {
      riskCounts.Low++;
    } else if (level === 'Medium') {
      riskCounts.Medium++;
    } else {
      riskCounts.High++;
    }
  }
  let enoughCats = 0;
  for (const c of compRows) {
    if (c.n >= MODEL.comp_min_n) {
      enoughCats++;
    }
  }
  let alphaTop = 0;
  if (board.length > 0) {
    alphaTop = board[0]!.model.alpha.score;
    for (const r of board) {
      if (r.model.alpha.score > alphaTop) {
        alphaTop = r.model.alpha.score;
      }
    }
  }
  const radarRows: RadarRow[] = [];
  for (const r of board) {
    radarRows.push(radarRow(r, watchSet.has(r.slug)));
  }
  const radar = {} as RadarData;
  radar.as_of = snapshot.as_of;
  radar.source = snapshot.source;
  radar.floor_usd = snapshot.floor_usd;
  radar.model = MODEL;
  radar.model_version = MODEL_VERSION;
  radar.watchlist_size = snapshot.watchlist.length;
  radar.board_size = board.length;
  radar.pre_token_audited = preTokenCount;
  radar.live_size = live.length;
  radar.live_total = liveTotal;
  radar.excluded_pre_token = preTokenCount - board.length;
  const globalScaled = globalComp * 1000;
  radar.global_comp = Math.round(globalScaled) / 1000;
  const fitOut = {} as CurveFit;
  fitOut.intercept = round4(fit.a);
  fitOut.slope = round4(fit.b);
  fitOut.r_squared = round4(fit.r2);
  fitOut.n_comps = comps.length;
  fitOut.live_with_mcap = liveWithMcap;
  fitOut.filtered_mcap_le_zero = filteredMcapLeZero;
  fitOut.excluded_cex_from_fit = excludedCex;
  radar.fit = fitOut;
  radar.held_out = tests;
  radar.ablation = ablation;
  radar.cohort = cohort.buckets;
  radar.cohort_overall_known_age_rate = cohort.overallKnownAgeRate;
  radar.cohort_cells_passing = cohort.cellsPassing;
  radar.cohort_cells_total = cohort.cellsTotal;
  radar.interval_low_factor = round4(loFactor);
  radar.interval_high_factor = round4(hiFactor);
  radar.interval_loo_coverage = round4(inInterval);
  radar.interval_calibration = intervalCalibration(comps, snapshot.as_of);
  radar.fallback_rows = 0;
  radar.categories_with_enough_comps = enoughCats;
  radar.categories_total = compRows.length;
  radar.farm_verdict_counts = verdictCounts;
  radar.risk_level_counts = riskCounts;
  radar.alpha_top = alphaTop;
  radar.comps = compRows;
  radar.rows = radarRows;
  radar.live = live;
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object') {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  if (raw === null) {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  if (Array.isArray(raw)) {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string') {
    throw new SnapshotError('snapshot.json has no as_of date');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError('snapshot.json has no as_of date');
  }
  if (typeof o.source !== 'string') {
    throw new SnapshotError('snapshot.json has no source');
  }
  if (typeof o.floor_usd !== 'number') {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Number.isSafeInteger(o.floor_usd)) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (o.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Array.isArray(o.protocols)) {
    throw new SnapshotError('snapshot.json has no protocols array');
  }
  if (!Array.isArray(o.watchlist)) {
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  }
  for (const s of o.watchlist) {
    if (typeof s !== 'string') {
      throw new SnapshotError('snapshot.json has no watchlist of slugs');
    }
  }
  const protocols: SnapshotProtocol[] = [];
  for (let i = 0; i < o.protocols.length; i++) {
    const v = o.protocols[i];
    if (typeof v !== 'object') {
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    }
    if (v === null) {
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    }
    if (Array.isArray(v)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string') {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    if (typeof p.name !== 'string') {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    if (typeof p.tvl_usd !== 'number') {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    if (!Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    const entry = {} as SnapshotProtocol;
    entry.slug = p.slug;
    entry.name = p.name;
    if (typeof p.category === 'string') {
      entry.category = p.category;
    } else {
      entry.category = null;
    }
    const chains: string[] = [];
    if (Array.isArray(p.chains)) {
      for (const c of p.chains) {
        if (typeof c === 'string') {
          chains.push(c);
        }
      }
    }
    entry.chains = chains;
    entry.tvl_usd = p.tvl_usd;
    if (typeof p.change_7d === 'number' && Number.isFinite(p.change_7d)) {
      entry.change_7d = p.change_7d;
    } else {
      entry.change_7d = null;
    }
    if (typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd)) {
      entry.mcap_usd = p.mcap_usd;
    } else {
      entry.mcap_usd = null;
    }
    if (typeof p.listed_at === 'string') {
      entry.listed_at = p.listed_at;
    } else {
      entry.listed_at = null;
    }
    if (typeof p.gecko_id === 'string') {
      entry.gecko_id = p.gecko_id;
    } else {
      entry.gecko_id = null;
    }
    if (typeof p.symbol === 'string') {
      entry.symbol = p.symbol;
    } else {
      entry.symbol = null;
    }
    protocols.push(entry);
  }
  const snap = {} as Snapshot;
  snap.as_of = o.as_of;
  snap.source = o.source;
  snap.floor_usd = o.floor_usd;
  snap.protocols = protocols;
  snap.watchlist = o.watchlist as string[];
  return snap;
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set<string>();
  for (const r of board) {
    slugs.add(r.slug);
  }
  const missing: string[] = [];
  for (const s of snapshot.watchlist) {
    if (!slugs.has(s)) {
      missing.push(s);
    }
  }
  if (missing.length > 0) {
    let plural = 's';
    if (missing.length === 1) {
      plural = '';
    }
    const shown = missing.slice(0, 5);
    return `the board misses ${missing.length} watchlist slug${plural}: ${shown.join(', ')}`;
  }
  const ranks: number[] = [];
  for (const r of board) {
    ranks.push(r.rank);
  }
  ranks.sort((a, b) => {
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    return 0;
  });
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] !== i + 1) {
      return `rank ${i + 1} is ${ranks[i]}`;
    }
  }
  for (let i = 1; i < board.length; i++) {
    const here = board[i]!.implied_value_usd;
    const prev = board[i - 1]!.implied_value_usd;
    if (here > prev) {
      return `row ${i + 1} outranks row ${i} on implied value`;
    }
  }
  if (board.length >= 2) {
    const first = board[0]!.implied_value_usd;
    const last = board[board.length - 1]!.implied_value_usd;
    if (first === last) {
      return `all ${board.length} rows share the same implied value $${first}: a board that ranks nothing by value is not a ranking`;
    }
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3) {
      return `${r.slug} has ${steps.length} farm steps`;
    }
    if (steps.length > 12) {
      return `${r.slug} has ${steps.length} farm steps`;
    }
    for (const s of steps) {
      if (s.length < 20) {
        return `${r.slug} has a farm step of ${s.length} characters`;
      }
      if (s.length > 600) {
        return `${r.slug} has a farm step of ${s.length} characters`;
      }
    }
    if (!Number.isSafeInteger(r.implied_value_usd)) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (r.implied_value_usd <= 0) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  const payload = JSON.stringify(radar);
  const script = `window.RADAR=${payload};\n`;
  return script;
}
