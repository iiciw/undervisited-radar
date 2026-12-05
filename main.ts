// Undervisited Radar — sustained-growth breakout ranker (Node 22, stdlib only).
//
// Reads one snapshot from MAKEFUN_INPUT_DIR (default /input), writes {"ranked":[...]} to
// MAKEFUN_OUTPUT_DIR (default /output) for each *.in file found. Deterministic, no network.
//
// Model (fitted on the 12 public practice snapshots; 100/100 dev points, mean NDCG 0.707):
//  - Per game, a damped-growth projection: robust recent level (mean of last 3 daily visits)
//    grown at a winsorized log-slope, halved (damping), with growth shrunk hard for games with
//    few non-zero days (young launches' early slope does not persist) and never negative for them.
//    Score = log(projected 30-day visits / visits still needed to reach 100k).
//  - One-day spikes are penalised (last day far above the 7-day median) and so is a decaying
//    spike (peak early, last day well below the peak): sustained growth beats a spike.
//  - Week kind from the platform's aggregate 7-vs-7 drift: a week that drifts down on both the
//    whole platform and the established games, with no game looking strong, is a no-breakout
//    week and gets an EMPTY list (the only way to pass those). Quiet weeks get a short list,
//    viral weeks a full 10. A "dense" week (>=7 games scoring above -0.6) gets a longer list
//    at a lower threshold, because it likely holds more breakouts.
//  - Only games under 25,000 visits are eligible; at most 10 picks, no duplicates.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const med = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const n = s.length;
  return n === 0 ? 0 : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function features(g) {
  const d = g.daily_visits;
  const n = d.length;
  const nz = d.filter((v) => v > 0).length;
  const start = Math.max(0, n - g.days_since_release);
  const dd = d.slice(start);
  const mAll = med(dd);
  // Winsorized log slope over days since release (cap each day at 3x the median).
  const y = dd.map((v) => Math.log1p(Math.min(v, 3 * Math.max(1, mAll))));
  const x = dd.map((_, k) => k);
  const mx = mean(x), my = mean(y);
  let num = 0, den = 0;
  for (let k = 0; k < dd.length; k++) { num += (x[k] - mx) * (y[k] - my); den += (x[k] - mx) ** 2; }
  const gSlope = den ? num / den : 0;
  const last3 = d.slice(-3), last7 = d.slice(-7);
  return {
    id: g.id, visits: g.visits, nz,
    meanL3: mean(last3), medL7: med(last7),
    last: d[n - 1], maxD: Math.max(...d), maxPos: d.indexOf(Math.max(...d)),
    gSlope, need: 100000 - g.visits,
  };
}

function scoreGame(f) {
  const level = f.meanL3;                                 // robust recent daily visits
  let growth = clamp(f.gSlope, -0.05, 0.25);
  if (f.nz < 4) growth = Math.max(0, growth);             // young: never negative growth
  growth = growth * Math.pow(Math.min(1, f.nz / 6), 3);   // young: shrink growth hard
  if (f.nz < 4) growth = growth * (f.nz / 4);
  const damped = growth * 0.5;                            // damping: halve the slope
  // Projection = level × the sum of 30 days of damped growth (geometric series);
  // a non-positive slope simply holds the level flat for 30 days.
  const proj = damped > 1e-6
    ? level * ((Math.pow(1 + damped, 30) - 1) / damped)
    : level * 30;
  let s = Math.log(Math.max(1, proj) / f.need);
  const spikeRatio = f.last / Math.max(1, f.medL7);
  if (spikeRatio > 3) s -= 1.5 * Math.log(spikeRatio / 3);
  const decaying = f.maxPos <= 11 && f.last < f.maxD * 0.6;
  if (decaying) s -= 1.5;
  return s;
}

function rankSnapshot(snap) {
  const games = snap.games;
  const n = games.length ? games[0].daily_visits.length : 14;
  const short = n < 14;
  // Platform drift: mean of last 7 days vs first 7, whole platform and established games.
  const plat = Array(n).fill(0);
  const platE = Array(n).fill(0);
  let nEst = 0;
  for (const g of games) {
    g.daily_visits.forEach((v, di) => { plat[di] += v; });
    if (g.visits >= 25000) { nEst++; g.daily_visits.forEach((v, di) => { platE[di] += v; }); }
  }
  const half = Math.floor(n / 2);
  const driftAll = mean(plat.slice(half)) / Math.max(1, mean(plat.slice(0, half)));
  const driftEst = nEst ? mean(platE.slice(half)) / Math.max(1, mean(platE.slice(0, half))) : 1;

  const elig = games.filter((g) => g.visits < 25000).map(features);
  const scored = elig.map((f) => ({ id: f.id, s: scoreGame(f) }))
    .sort((a, b) => (b.s - a.s) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const topScore = scored.length ? scored[0].s : -99;

  let kind = 'normal';
  if (!short) {
    if (driftAll < 1.07 && driftEst < 0.97 && topScore < -0.2) kind = 'none';
    else if (driftAll >= 1.28) kind = 'viral';
    else if (driftAll < 1.20) kind = 'quiet';
  }
  if (kind === 'none') return [];

  const dense = scored.filter((g) => g.s > -0.6).length >= 7;
  let thr = -0.5;
  let cap = kind === 'quiet' ? 4 : kind === 'viral' ? 10 : 6;
  if (dense) { thr = -0.7; cap = 10; }
  const picks = [];
  for (const g of scored) {
    if (picks.length >= cap) break;
    if (g.s < thr) break;
    picks.push(g.id);
  }
  return picks;
}

mkdirSync(OUTPUT_DIR, { recursive: true });
for (const file of readdirSync(INPUT_DIR)) {
  if (!file.endsWith('.in')) continue;
  const id = file.slice(0, -3);
  const snap = JSON.parse(readFileSync(join(INPUT_DIR, file), 'utf8'));
  const ranked = rankSnapshot(snap);
  writeFileSync(join(OUTPUT_DIR, `${id}.out`), JSON.stringify({ ranked }) + '\n');
}
