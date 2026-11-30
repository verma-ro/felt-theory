"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import bundledChart from "@/lib/blackjack/default-chart.json";
import { DEFAULT_RULES, rulesKey, type Rules } from "@/lib/blackjack/engine";
import { loadChart, loadRules, saveChart, saveRules } from "@/lib/blackjack/storage";
import { buildChart, type StrategyChart } from "@/lib/blackjack/strategy";

interface ChartStatus {
  chart: StrategyChart | null;
  building: boolean;
  done: number;
  total: number;
  label: string;
}

interface GameContextValue {
  rules: Rules;
  setRules: (rules: Rules) => void;
  hydrated: boolean;
  chart: ChartStatus;
}

const GameContext = createContext<GameContextValue | null>(null);
const memory = new Map<string, StrategyChart>();

function complete(chart: StrategyChart | null | undefined): chart is StrategyChart {
  return Boolean(chart && chart.hard?.["16"]?.length === 10 && chart.pairs?.["0"]?.length === 10);
}

const bundled = bundledChart as unknown as StrategyChart;
if (complete(bundled)) memory.set(bundled.key, bundled);

let queue: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  queue = queue.then(task, task);
  return queue;
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [rules, setRulesState] = useState<Rules>(DEFAULT_RULES);
  const [hydrated, setHydrated] = useState(false);
  const [chart, setChart] = useState<StrategyChart | null>(complete(bundled) ? bundled : null);
  const [building, setBuilding] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(1);
  const [label, setLabel] = useState("");

  useEffect(() => {
    const saved = loadRules();
    setRulesState(saved);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const key = rulesKey(rules);
    const cached = memory.get(key) ?? loadChart(rules);
    if (complete(cached) && cached.key === key) {
      memory.set(key, cached);
      setChart(cached);
      setBuilding(false);
      return;
    }
    let cancel = false;
    setBuilding(true);
    setChart(null);
    setDone(0);
    setLabel("Shuffling the shoe");
    enqueue(async () => {
      if (cancel) return;
      const built = await buildChart(
        rules,
        (finished, count, hand) => {
          if (cancel) return;
          setDone(finished);
          setTotal(count);
          setLabel(hand);
        },
        () => cancel,
      );
      if (!built || cancel) return;
      memory.set(built.key, built);
      saveChart(built);
      setChart(built);
      setBuilding(false);
    });
    return () => {
      cancel = true;
    };
  }, [rules, hydrated]);

  const value = useMemo<GameContextValue>(
    () => ({
      rules,
      hydrated,
      setRules: (next) => {
        setRulesState(next);
        saveRules(next);
      },
      chart: { chart, building, done, total, label },
    }),
    [rules, hydrated, chart, building, done, total, label],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const value = useContext(GameContext);
  if (!value) throw new Error("useGame must be used inside GameProvider");
  return value;
}
