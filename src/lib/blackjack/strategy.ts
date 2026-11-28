import {
  UP_ORDER,
  evaluateHand,
  evaluateHardTotal,
  rankLabel,
  rulesKey,
  scoreRanks,
  type ActionCode,
  type HandEvaluation,
  type Rules,
  type SideProbs,
} from "./engine";

export interface ChartCell {
  best: ActionCode;
  fallback: ActionCode;
  label: string;
  actions: Partial<Record<ActionCode, number>>;
  margin: number;
  dealerBust: number;
  hitBust: number;
  stand: SideProbs;
  double?: SideProbs;
  exceptions: { ranks: [number, number]; best: ActionCode; margin: number }[];
}

export interface StrategyChart {
  key: string;
  hard: Record<string, ChartCell[]>;
  soft: Record<string, ChartCell[]>;
  pairs: Record<string, ChartCell[]>;
}

export const HARD_ROWS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;
export const SOFT_ROWS = [13, 14, 15, 16, 17, 18, 19, 20] as const;
/** A, 10, 9 … 2 — the order printed on the chart. */
export const PAIR_ROWS = [0, 9, 8, 7, 6, 5, 4, 3, 2, 1] as const;

export function actionLabel(best: ActionCode, fallback: ActionCode): string {
  if (best === "D") return fallback === "S" ? "Ds" : "Dh";
  if (best === "R") {
    if (fallback === "S") return "Rs";
    if (fallback === "P") return "Rp";
    if (fallback === "D") return "Rd";
    return "Rh";
  }
  return best;
}

export function rulesSummary(rules: Rules): string {
  const decks = rules.decks === 1 ? "1 deck" : `${rules.decks} decks`;
  return `${decks} · ${rules.hitSoft17 ? "H17" : "S17"} · ${rules.das ? "DAS" : "no DAS"} · ${rules.surrender ? "surrender" : "no surrender"}`;
}

function cellFrom(ev: HandEvaluation): ChartCell {
  return {
    best: ev.best,
    fallback: ev.fallback,
    label: actionLabel(ev.best, ev.fallback),
    actions: ev.actions,
    margin: ev.margin,
    dealerBust: ev.dealer.bust,
    hitBust: ev.hitBust,
    stand: ev.stand,
    double: ev.double,
    exceptions: (ev.exceptions ?? []).map((item) => ({
      ranks: item.ranks,
      best: item.best,
      margin: item.margin,
    })),
  };
}

interface Job {
  label: string;
  run: () => void;
}

function jobsFor(rules: Rules, chart: StrategyChart): Job[] {
  const jobs: Job[] = [];
  for (const row of HARD_ROWS) {
    chart.hard[String(row)] = [];
    UP_ORDER.forEach((up, index) => {
      jobs.push({
        label: `Hard ${row} vs ${rankLabel(up)}`,
        run: () => {
          chart.hard[String(row)][index] = cellFrom(evaluateHardTotal(row, up, rules));
        },
      });
    });
  }
  for (const row of SOFT_ROWS) {
    chart.soft[String(row)] = [];
    UP_ORDER.forEach((up, index) => {
      jobs.push({
        label: `Soft ${row} vs ${rankLabel(up)}`,
        run: () => {
          chart.soft[String(row)][index] = cellFrom(evaluateHand([0, row - 12], up, rules));
        },
      });
    });
  }
  for (const row of PAIR_ROWS) {
    chart.pairs[String(row)] = [];
    UP_ORDER.forEach((up, index) => {
      jobs.push({
        label: `Pair of ${rankLabel(row)}s vs ${rankLabel(up)}`,
        run: () => {
          chart.pairs[String(row)][index] = cellFrom(evaluateHand([row, row], up, rules));
        },
      });
    });
  }
  return jobs;
}

export function emptyChart(rules: Rules): StrategyChart {
  return { key: rulesKey(rules), hard: {}, soft: {}, pairs: {} };
}

export function buildChartSync(rules: Rules): StrategyChart {
  const chart = emptyChart(rules);
  for (const job of jobsFor(rules, chart)) job.run();
  return chart;
}

export async function buildChart(
  rules: Rules,
  onProgress?: (done: number, total: number, label: string) => void,
  shouldCancel?: () => boolean,
): Promise<StrategyChart | null> {
  const chart = emptyChart(rules);
  const jobs = jobsFor(rules, chart);
  for (let i = 0; i < jobs.length; i++) {
    if (shouldCancel?.()) return null;
    jobs[i].run();
    onProgress?.(i + 1, jobs.length, jobs[i].label);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return chart;
}

export function upIndex(rank: number): number {
  return UP_ORDER.indexOf(rank as (typeof UP_ORDER)[number]);
}

export interface Advice {
  action: ActionCode;
  label: string;
  cell: ChartCell | null;
  title: string;
}

export function advise(chart: StrategyChart, ranks: number[], up: number): Advice {
  const scored = scoreRanks(ranks);
  const index = upIndex(up);
  const title = handTitle(ranks);

  if (scored.blackjack) {
    return { action: "S", label: "BJ", cell: null, title: "Blackjack" };
  }

  let cell: ChartCell | null = null;
  if (ranks.length === 2 && scored.pairRank !== null && index >= 0) {
    cell = chart.pairs[String(scored.pairRank)]?.[index] ?? null;
  } else if (scored.soft && scored.total >= 13 && scored.total <= 20 && index >= 0) {
    cell = chart.soft[String(scored.total)]?.[index] ?? null;
  } else if (!scored.soft && scored.total >= 8 && scored.total <= 17 && index >= 0) {
    cell = chart.hard[String(scored.total)]?.[index] ?? null;
  }

  if (!cell) {
    const stand = scored.total >= 17 && !scored.soft;
    const action: ActionCode = stand || scored.total >= 21 ? "S" : "H";
    return { action, label: action, cell: null, title };
  }

  const special = cell.best === "D" || cell.best === "R" || cell.best === "P";
  const legalSpecial = ranks.length === 2 && (cell.best !== "P" || scored.pairRank !== null);
  if (special && !legalSpecial) {
    return { action: cell.fallback, label: cell.fallback, cell, title };
  }
  return { action: cell.best, label: cell.label, cell, title };
}

export function handTitle(ranks: number[]): string {
  const scored = scoreRanks(ranks);
  if (scored.blackjack) return "Blackjack";
  if (scored.pairRank !== null) {
    const name = rankLabel(scored.pairRank);
    return name === "A" ? "Pair of aces" : name === "10" ? "Pair of 10s" : `Pair of ${name}s`;
  }
  if (scored.soft) return `Soft ${scored.total}`;
  return `Hard ${scored.total}`;
}

export function cellKey(group: "hard" | "soft" | "pair", row: number, up: number): string {
  return `${group}:${row}:${up}`;
}
