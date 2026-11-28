/**
 * Finite-shoe blackjack expectations.
 *
 * US rules: the dealer peeks and the player acts only if the dealer does not
 * have blackjack. Player cards are drawn from that conditional shoe. On stand
 * or double, the dealer plays out of whatever remains. Split hands are played
 * left to right, then scored against one shared dealer outcome.
 *
 * Blackjack pays 3:2. Split aces take one card and cannot be resplit or doubled.
 * Other pairs may be resplit to four hands. Doubling is allowed on any first
 * two cards (and after a split when DAS is on). Surrender, when enabled, is late.
 */

export type ActionCode = "H" | "S" | "D" | "P" | "R";

export interface Rules {
  decks: number;
  hitSoft17: boolean;
  das: boolean;
  surrender: boolean;
}

export const DEFAULT_RULES: Rules = {
  decks: 6,
  hitSoft17: false,
  das: true,
  surrender: false,
};

/** Chart columns, left to right: 2 3 4 5 6 7 8 9 10 A */
export const UP_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;

export const RANK_LABELS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;

export interface OutcomeProbs {
  p17: number;
  p18: number;
  p19: number;
  p20: number;
  p21: number;
  bust: number;
}

export interface SideProbs {
  win: number;
  push: number;
  lose: number;
}

export interface HandEvaluation {
  actions: Partial<Record<ActionCode, number>>;
  best: ActionCode;
  /** What to do when the best action is unavailable (no double, no surrender, no split). */
  fallback: ActionCode;
  margin: number;
  dealer: OutcomeProbs;
  stand: SideProbs;
  double?: SideProbs;
  hitBust: number;
  blackjack: boolean;
  total: number;
  soft: boolean;
  pairRank: number | null;
  /** Compositions of this total whose exact best play differs from the chart. */
  exceptions?: { ranks: [number, number]; best: ActionCode; margin: number }[];
}

const PAT: Float64Array[] = [];
for (let t = 17; t <= 21; t++) {
  const row = new Float64Array(6);
  row[t - 16] = 1;
  PAT.push(row);
}
const BUST_DIST = Float64Array.of(1, 0, 0, 0, 0, 0);

let UP = 0;
let H17 = false;
let DAS = true;

const distMemo = new Map<bigint, Float64Array>();
const playMemo = new Map<bigint, Float64Array>();
const drawMemo = new Map<bigint, Float64Array>();
const oneMemo = new Map<bigint, number>();
const splitMemo = new Map<bigint, number>();

export function clearMemos(): void {
  distMemo.clear();
  playMemo.clear();
  drawMemo.clear();
  oneMemo.clear();
  splitMemo.clear();
}

function pack(counts: Uint8Array): bigint {
  let key = 0n;
  for (let i = 0; i < 10; i++) key = (key << 8n) | BigInt(counts[i]);
  return key;
}

export function rulesKey(rules: Rules): string {
  return `${rules.decks}|${rules.hitSoft17 ? "H17" : "S17"}|${rules.das ? "DAS" : "NDAS"}|${rules.surrender ? "LS" : "NS"}`;
}

export function rankValue(rank: number): number {
  return rank === 9 ? 10 : rank + 1;
}

export function rankLabel(rank: number): string {
  return RANK_LABELS[rank] ?? "?";
}

export function freshCounts(decks: number): Uint8Array {
  const counts = new Uint8Array(10);
  for (let i = 0; i < 9; i++) counts[i] = 4 * decks;
  counts[9] = 16 * decks;
  return counts;
}

export function scoreRanks(ranks: number[]): {
  total: number;
  soft: boolean;
  bust: boolean;
  blackjack: boolean;
  pairRank: number | null;
} {
  let sum = 0;
  let aces = 0;
  for (const rank of ranks) {
    if (rank === 0) aces += 1;
    sum += rankValue(rank);
  }
  let soft = false;
  if (aces > 0 && sum + 10 <= 21) {
    sum += 10;
    soft = true;
  }
  const pairRank = ranks.length === 2 && ranks[0] === ranks[1] ? ranks[0] : null;
  return {
    total: sum,
    soft,
    bust: sum > 21,
    blackjack: ranks.length === 2 && sum === 21 && aces === 1 && pairRank === null,
    pairRank,
  };
}

function sumCounts(counts: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < 10; i++) n += counts[i];
  return n;
}

function applyContext(rules: Rules, up: number): void {
  UP = up;
  H17 = rules.hitSoft17;
  DAS = rules.das;
}

function addCard(total: number, soft: boolean, rank: number): { total: number; soft: boolean; bust: boolean } {
  const value = rankValue(rank);
  let nextTotal = total + value;
  let nextSoft = soft;
  if (rank === 0 && !soft && total + 11 <= 21) {
    nextTotal = total + 11;
    nextSoft = true;
  }
  if (nextTotal > 21 && nextSoft) {
    nextTotal -= 10;
    nextSoft = false;
  }
  return { total: nextTotal, soft: nextSoft, bust: nextTotal > 21 };
}

function twoCard(a: number, b: number): { total: number; soft: boolean } {
  const first = addCard(0, false, a);
  return addCard(first.total, first.soft, b);
}

function dealerPlay(total: number, soft: boolean, counts: Uint8Array): Float64Array {
  if (total > 21) {
    if (soft) return dealerPlay(total - 10, false, counts);
    return BUST_DIST;
  }
  if (total >= 17 && !(H17 && soft && total === 17)) {
    return PAT[total - 17];
  }
  const key = (pack(counts) << 12n) | BigInt((total << 3) | (soft ? 4 : 0) | (H17 ? 2 : 0) | 1);
  const cached = playMemo.get(key);
  if (cached) return cached;

  const dist = new Float64Array(6);
  const n = sumCounts(counts);
  for (let rank = 0; rank < 10; rank++) {
    const have = counts[rank];
    if (!have) continue;
    const p = have / n;
    counts[rank]--;
    const next = addCard(total, soft, rank);
    const sub = dealerPlay(next.total, next.soft, counts);
    counts[rank]++;
    for (let i = 0; i < 6; i++) dist[i] += p * sub[i];
  }
  playMemo.set(key, dist);
  return dist;
}

/** Dealer final distribution from `counts`, which still includes the hole card. Conditional on no blackjack. */
function dealerDist(counts: Uint8Array): Float64Array {
  const key = (pack(counts) << 8n) | BigInt((H17 ? 32 : 0) + UP);
  const cached = distMemo.get(key);
  if (cached) return cached;

  const n = sumCounts(counts);
  const dist = new Float64Array(6);
  let mass = 0;
  for (let hole = 0; hole < 10; hole++) {
    const have = counts[hole];
    if (!have) continue;
    if ((UP === 0 && hole === 9) || (UP === 9 && hole === 0)) continue;
    const p = have / n;
    counts[hole]--;
    const start = twoCard(UP, hole);
    const sub = dealerPlay(start.total, start.soft, counts);
    counts[hole]++;
    for (let i = 0; i < 6; i++) dist[i] += p * sub[i];
    mass += p;
  }
  if (mass > 0) {
    const inv = 1 / mass;
    for (let i = 0; i < 6; i++) dist[i] *= inv;
  }
  distMemo.set(key, dist);
  return dist;
}

function drawProbs(counts: Uint8Array): Float64Array {
  const key = (pack(counts) << 8n) | BigInt(64 + UP);
  const cached = drawMemo.get(key);
  if (cached) return cached;

  const n = sumCounts(counts);
  const probs = new Float64Array(10);
  if (n <= 1) {
    drawMemo.set(key, probs);
    return probs;
  }

  // Upcards 2–9 cannot be blackjack, and the next-card marginal is just the shoe.
  if (UP !== 0 && UP !== 9) {
    for (let rank = 0; rank < 10; rank++) probs[rank] = counts[rank] / n;
    drawMemo.set(key, probs);
    return probs;
  }

  let mass = 0;
  for (let hole = 0; hole < 10; hole++) {
    const have = counts[hole];
    if (!have) continue;
    if ((UP === 0 && hole === 9) || (UP === 9 && hole === 0)) continue;
    const holeP = have / n;
    const remaining = n - 1;
    for (let rank = 0; rank < 10; rank++) {
      const left = counts[rank] - (rank === hole ? 1 : 0);
      if (left <= 0) continue;
      const w = holeP * (left / remaining);
      probs[rank] += w;
      mass += w;
    }
  }
  if (mass > 0) {
    for (let rank = 0; rank < 10; rank++) probs[rank] /= mass;
  }
  drawMemo.set(key, probs);
  return probs;
}

function unitStand(total: number, dist: Float64Array): number {
  let ev = dist[0];
  for (let totalDealer = 17; totalDealer <= 21; totalDealer++) {
    const p = dist[totalDealer - 16];
    if (totalDealer < total) ev += p;
    else if (totalDealer > total) ev -= p;
  }
  return ev;
}

function sideProbs(total: number, dist: Float64Array): SideProbs {
  if (total > 21) return { win: 0, push: 0, lose: 1 };
  let win = dist[0];
  let push = 0;
  let lose = 0;
  for (let totalDealer = 17; totalDealer <= 21; totalDealer++) {
    const p = dist[totalDealer - 16];
    if (totalDealer < total) win += p;
    else if (totalDealer > total) lose += p;
    else push += p;
  }
  return { win, push, lose };
}

function toOutcome(dist: Float64Array): OutcomeProbs {
  return {
    bust: dist[0],
    p17: dist[1],
    p18: dist[2],
    p19: dist[3],
    p20: dist[4],
    p21: dist[5],
  };
}

function evOne(total: number, soft: boolean, counts: Uint8Array): number {
  if (total >= 21) return unitStand(Math.min(total, 21), dealerDist(counts));
  if (!soft && total >= 17) return unitStand(total, dealerDist(counts));
  if (soft && total >= 19) return unitStand(total, dealerDist(counts));

  const key = (pack(counts) << 12n) | BigInt((total << 5) | (soft ? 16 : 0) | (H17 ? 8 : 0) | UP);
  const cached = oneMemo.get(key);
  if (cached !== undefined) return cached;

  const stand = unitStand(total, dealerDist(counts));
  const probs = drawProbs(counts);
  let hit = 0;
  for (let rank = 0; rank < 10; rank++) {
    const p = probs[rank];
    if (!p) continue;
    counts[rank]--;
    const next = addCard(total, soft, rank);
    hit += p * (next.bust ? -1 : evOne(next.total, next.soft, counts));
    counts[rank]++;
  }
  const best = hit > stand ? hit : stand;
  oneMemo.set(key, best);
  return best;
}

function expectedHit(total: number, soft: boolean, counts: Uint8Array): number {
  const probs = drawProbs(counts);
  let ev = 0;
  for (let rank = 0; rank < 10; rank++) {
    const p = probs[rank];
    if (!p) continue;
    counts[rank]--;
    const next = addCard(total, soft, rank);
    ev += p * (next.bust ? -1 : evOne(next.total, next.soft, counts));
    counts[rank]++;
  }
  return ev;
}

function expectedDouble(total: number, soft: boolean, counts: Uint8Array): number {
  const probs = drawProbs(counts);
  let ev = 0;
  for (let rank = 0; rank < 10; rank++) {
    const p = probs[rank];
    if (!p) continue;
    counts[rank]--;
    const next = addCard(total, soft, rank);
    ev += p * (next.bust ? -2 : 2 * unitStand(next.total, dealerDist(counts)));
    counts[rank]++;
  }
  return ev;
}

function doubleSides(total: number, soft: boolean, counts: Uint8Array): SideProbs {
  const probs = drawProbs(counts);
  let win = 0;
  let push = 0;
  let lose = 0;
  for (let rank = 0; rank < 10; rank++) {
    const p = probs[rank];
    if (!p) continue;
    counts[rank]--;
    const next = addCard(total, soft, rank);
    if (next.bust) {
      lose += p;
    } else {
      const side = sideProbs(next.total, dealerDist(counts));
      win += p * side.win;
      push += p * side.push;
      lose += p * side.lose;
    }
    counts[rank]++;
  }
  return { win, push, lose };
}

function hitBustProb(total: number, soft: boolean, counts: Uint8Array): number {
  if (soft || total >= 21) return 0;
  const probs = drawProbs(counts);
  let bust = 0;
  for (let rank = 0; rank < 10; rank++) {
    if (!probs[rank]) continue;
    if (addCard(total, false, rank).bust) bust += probs[rank];
  }
  return bust;
}

/**
 * Expected profit of one split hand starting from a single card of `rank`.
 * A resplit is valued as two such hands sharing the shoe (linearity, not the
 * full joint draw). Accurate for the split / don't-split decision at 2+ decks,
 * and cheap enough to run in the browser.
 */
function evSplitOne(rank: number, generation: number, counts: Uint8Array): number {
  const key =
    (pack(counts) << 16n) |
    BigInt((rank << 10) | (generation << 7) | (DAS ? 64 : 0) | (H17 ? 32 : 0) | UP);
  const cached = splitMemo.get(key);
  if (cached !== undefined) return cached;

  const probs = drawProbs(counts);
  const baseSoft = rank === 0;
  const baseTotal = baseSoft ? 11 : rankValue(rank);
  let ev = 0;
  for (let card = 0; card < 10; card++) {
    const p = probs[card];
    if (!p) continue;
    counts[card]--;
    const next = addCard(baseTotal, baseSoft, card);
    ev += p * (baseSoft ? unitStand(next.total, dealerDist(counts)) : evSplitTwo(rank, card, next.total, next.soft, generation, counts));
    counts[card]++;
  }
  splitMemo.set(key, ev);
  return ev;
}

function evSplitTwo(
  rank: number,
  second: number,
  total: number,
  soft: boolean,
  generation: number,
  counts: Uint8Array,
): number {
  let best = unitStand(total, dealerDist(counts));
  const canHit = !(!soft && total >= 17) && !(soft && total >= 19);
  if (canHit) {
    const hit = expectedHit(total, soft, counts);
    if (hit > best) best = hit;
  }
  const canDouble = DAS && total < 21 && !(!soft && total >= 17) && !(soft && total >= 20);
  if (canDouble) {
    const doubled = expectedDouble(total, soft, counts);
    if (doubled > best) best = doubled;
  }
  // generation 1 is the first split hand. Allow two further resplits (4 hands).
  if (second === rank && generation < 3) {
    const resplit = 2 * evSplitOne(rank, generation + 1, counts);
    if (resplit > best) best = resplit;
  }
  return best;
}

function splitEv(rank: number, counts: Uint8Array): number {
  return 2 * evSplitOne(rank, 1, counts);
}

const PICK_ORDER: ActionCode[] = ["S", "H", "D", "P", "R"];

function pickBest(actions: Partial<Record<ActionCode, number>>): { best: ActionCode; fallback: ActionCode; margin: number } {
  let best: ActionCode = "S";
  let bestEv = Number.NEGATIVE_INFINITY;
  for (const code of PICK_ORDER) {
    const ev = actions[code];
    if (ev === undefined) continue;
    if (ev > bestEv) {
      bestEv = ev;
      best = code;
    }
  }

  const secondPool = (codes: ActionCode[]) => {
    let code: ActionCode = "H";
    let ev = Number.NEGATIVE_INFINITY;
    let found = false;
    for (const candidate of codes) {
      const value = actions[candidate];
      if (value === undefined) continue;
      if (!found || value > ev) {
        found = true;
        ev = value;
        code = candidate;
      }
    }
    return { code, ev };
  };

  let fallback: ActionCode = best;
  if (best === "D") fallback = secondPool(["S", "H"]).code;
  else if (best === "R") fallback = secondPool(["S", "H", "D", "P"]).code;
  else if (best === "P") fallback = secondPool(["S", "H", "D"]).code;

  let runner = Number.NEGATIVE_INFINITY;
  for (const code of PICK_ORDER) {
    if (code === best) continue;
    const ev = actions[code];
    if (ev === undefined) continue;
    if (ev > runner) runner = ev;
  }
  const margin = runner === Number.NEGATIVE_INFINITY ? 0 : bestEv - runner;
  return { best, fallback, margin };
}

function prepare(ranks: number[], up: number, rules: Rules): { counts: Uint8Array; scored: ReturnType<typeof scoreRanks> } {
  const counts = freshCounts(rules.decks);
  for (const rank of ranks) {
    if (counts[rank] <= 0) throw new Error("Shoe does not contain that card");
    counts[rank]--;
  }
  if (counts[up] <= 0) throw new Error("Shoe does not contain the dealer upcard");
  counts[up]--;
  applyContext(rules, up);
  return { counts, scored: scoreRanks(ranks) };
}

export function dealerOutcomes(up: number, rules: Rules, removed: number[] = []): OutcomeProbs {
  const counts = freshCounts(rules.decks);
  for (const rank of removed) {
    if (counts[rank] <= 0) throw new Error("Shoe does not contain that card");
    counts[rank]--;
  }
  if (counts[up] <= 0) throw new Error("Shoe does not contain the dealer upcard");
  counts[up]--;
  applyContext(rules, up);
  return toOutcome(dealerDist(counts));
}

export function evaluateHand(ranks: number[], up: number, rules: Rules): HandEvaluation {
  const { counts, scored } = prepare(ranks, up, rules);
  const dealer = toOutcome(dealerDist(counts));

  if (scored.blackjack) {
    const n = sumCounts(counts);
    let pBlackjack = 0;
    if (up === 9 && n > 0) pBlackjack = counts[0] / n;
    if (up === 0 && n > 0) pBlackjack = counts[9] / n;
    const ev = (1 - pBlackjack) * 1.5;
    return {
      actions: { S: ev },
      best: "S",
      fallback: "S",
      margin: 0,
      dealer,
      stand: { win: 1 - pBlackjack, push: pBlackjack, lose: 0 },
      hitBust: 0,
      blackjack: true,
      total: 21,
      soft: true,
      pairRank: null,
    };
  }

  const { total, soft, pairRank } = scored;
  const initial = ranks.length === 2;
  const dist = dealerDist(counts);
  const actions: Partial<Record<ActionCode, number>> = {
    S: total > 21 ? -1 : unitStand(total, dist),
  };

  if (total < 21) actions.H = expectedHit(total, soft, counts);
  if (initial && total < 21) actions.D = expectedDouble(total, soft, counts);
  if (initial && rules.surrender) actions.R = -0.5;
  if (initial && pairRank !== null) actions.P = splitEv(pairRank, counts);

  const { best, fallback, margin } = pickBest(actions);
  return {
    actions,
    best,
    fallback,
    margin,
    dealer,
    stand: sideProbs(total, dist),
    double: initial && total < 21 ? doubleSides(total, soft, counts) : undefined,
    hitBust: hitBustProb(total, soft, counts),
    blackjack: false,
    total,
    soft,
    pairRank,
  };
}

function orderedWeight(first: number, up: number, second: number, decks: number): number {
  const n = 52 * decks;
  const counts = freshCounts(decks);
  if (counts[first] <= 0) return 0;
  let weight = counts[first] / n;
  counts[first]--;
  if (counts[up] <= 0) return 0;
  weight *= counts[up] / (n - 1);
  counts[up]--;
  if (counts[second] <= 0) return 0;
  weight *= counts[second] / (n - 2);
  return weight;
}

/**
 * Total-dependent basic strategy for a hard total: each legal action's EV is
 * the deal-weighted average over every two-card composition of that total,
 * pairs excluded (those have their own row).
 */
export function evaluateHardTotal(total: number, up: number, rules: Rules): HandEvaluation {
  const acc: Partial<Record<ActionCode, number>> = {};
  let weightSum = 0;
  let bust = 0;
  let p17 = 0;
  let p18 = 0;
  let p19 = 0;
  let p20 = 0;
  let p21 = 0;
  let win = 0;
  let push = 0;
  let lose = 0;
  let hitBust = 0;
  let doubleWin = 0;
  let doublePush = 0;
  let doubleLose = 0;
  let sawDouble = false;
  const exceptions: { ranks: [number, number]; best: ActionCode; margin: number }[] = [];
  const seen = new Set<string>();

  for (let a = 0; a < 10; a++) {
    for (let b = 0; b < 10; b++) {
      const scored = scoreRanks([a, b]);
      if (scored.pairRank !== null || scored.soft || scored.blackjack || scored.total !== total) continue;
      const weight = orderedWeight(a, up, b, rules.decks);
      if (weight <= 0) continue;
      const ev = evaluateHand([a, b], up, rules);
      weightSum += weight;
      for (const code of ["H", "S", "D", "P", "R"] as const) {
        const value = ev.actions[code];
        if (value === undefined) continue;
        acc[code] = (acc[code] ?? 0) + weight * value;
      }
      bust += weight * ev.dealer.bust;
      p17 += weight * ev.dealer.p17;
      p18 += weight * ev.dealer.p18;
      p19 += weight * ev.dealer.p19;
      p20 += weight * ev.dealer.p20;
      p21 += weight * ev.dealer.p21;
      win += weight * ev.stand.win;
      push += weight * ev.stand.push;
      lose += weight * ev.stand.lose;
      hitBust += weight * ev.hitBust;
      if (ev.double) {
        sawDouble = true;
        doubleWin += weight * ev.double.win;
        doublePush += weight * ev.double.push;
        doubleLose += weight * ev.double.lose;
      }
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!seen.has(key)) {
        seen.add(key);
        exceptions.push({ ranks: [a, b], best: ev.best, margin: ev.margin });
      }
    }
  }

  if (weightSum <= 0) throw new Error(`No two-card hands total hard ${total}`);
  const inv = 1 / weightSum;
  const actions: Partial<Record<ActionCode, number>> = {};
  for (const code of ["H", "S", "D", "P", "R"] as const) {
    if (acc[code] !== undefined) actions[code] = acc[code]! * inv;
  }
  const picked = pickBest(actions);
  const differing = exceptions.filter((item) => item.best !== picked.best);

  return {
    actions,
    best: picked.best,
    fallback: picked.fallback,
    margin: picked.margin,
    dealer: {
      bust: bust * inv,
      p17: p17 * inv,
      p18: p18 * inv,
      p19: p19 * inv,
      p20: p20 * inv,
      p21: p21 * inv,
    },
    stand: { win: win * inv, push: push * inv, lose: lose * inv },
    double: sawDouble
      ? { win: doubleWin * inv, push: doublePush * inv, lose: doubleLose * inv }
      : undefined,
    hitBust: hitBust * inv,
    blackjack: false,
    total,
    soft: false,
    pairRank: null,
    exceptions: differing,
  };
}

/** Representative two-card ranks for a basic-strategy row. */
export function representativeRanks(group: "hard" | "soft" | "pair", row: number): number[] {
  if (group === "pair") return [row, row];
  if (group === "soft") return [0, row - 12];
  if (row <= 11) {
    const low: Record<number, [number, number]> = {
      5: [1, 2],
      6: [1, 3],
      7: [1, 4],
      8: [2, 4],
      9: [3, 4],
      10: [3, 5],
      11: [4, 5],
    };
    return low[row];
  }
  return [9, row - 11];
}
