import { DEFAULT_RULES, rulesKey, type Rules } from "./engine";
import type { StrategyChart } from "./strategy";

const RULES_KEY = "felt-theory:rules";
const DRILL_KEY = "felt-theory:drill";
const TABLE_KEY = "felt-theory:table";

export interface DrillStats {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  hands: Record<string, { seen: number; wrong: number }>;
}

export const EMPTY_DRILL: DrillStats = {
  attempts: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  hands: {},
};

export function loadRules(): Rules {
  if (typeof window === "undefined") return DEFAULT_RULES;
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (!raw) return DEFAULT_RULES;
    const parsed = JSON.parse(raw) as Rules;
    const decks = [1, 2, 4, 6, 8].includes(parsed.decks) ? parsed.decks : 6;
    return {
      decks,
      hitSoft17: Boolean(parsed.hitSoft17),
      das: Boolean(parsed.das),
      surrender: Boolean(parsed.surrender),
    };
  } catch {
    return DEFAULT_RULES;
  }
}

export function saveRules(rules: Rules) {
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
}

export function chartStorageKey(rules: Rules) {
  return `felt-theory:chart:${rulesKey(rules)}`;
}

export function loadChart(rules: Rules): StrategyChart | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(chartStorageKey(rules));
    if (!raw) return null;
    const chart = JSON.parse(raw) as StrategyChart;
    if (chart.key !== rulesKey(rules)) return null;
    return chart;
  } catch {
    return null;
  }
}

export function saveChart(chart: StrategyChart) {
  try {
    localStorage.setItem(`felt-theory:chart:${chart.key}`, JSON.stringify(chart));
  } catch {
    // A full chart is optional cache. The in-memory copy still works this session.
  }
}

export function loadDrill(): DrillStats {
  if (typeof window === "undefined") return EMPTY_DRILL;
  try {
    const raw = localStorage.getItem(DRILL_KEY);
    if (!raw) return EMPTY_DRILL;
    const parsed = JSON.parse(raw) as DrillStats;
    return {
      attempts: parsed.attempts || 0,
      correct: parsed.correct || 0,
      streak: parsed.streak || 0,
      bestStreak: parsed.bestStreak || 0,
      hands: parsed.hands || {},
    };
  } catch {
    return EMPTY_DRILL;
  }
}

export function saveDrill(stats: DrillStats) {
  localStorage.setItem(DRILL_KEY, JSON.stringify(stats));
}

export function loadBankroll(): number {
  if (typeof window === "undefined") return 1000;
  const raw = localStorage.getItem(TABLE_KEY);
  const value = raw ? Number(raw) : 1000;
  return Number.isFinite(value) ? value : 1000;
}

export function saveBankroll(value: number) {
  localStorage.setItem(TABLE_KEY, String(Math.round(value)));
}
