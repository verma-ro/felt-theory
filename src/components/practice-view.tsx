"use client";

import { useEffect, useState } from "react";
import { PlayingCard, ranksToCards } from "@/components/playing-card";
import { Counting } from "@/components/counting";
import { useGame } from "@/components/game-provider";
import { Button } from "@/components/ui/button";
import { ACTION_NAME, money } from "@/lib/blackjack/format";
import { rankLabel, UP_ORDER, type ActionCode } from "@/lib/blackjack/engine";
import { loadDrill, saveDrill, type DrillStats } from "@/lib/blackjack/storage";
import { HARD_ROWS, PAIR_ROWS, SOFT_ROWS, cellKey, handTitle, type ChartCell, type StrategyChart } from "@/lib/blackjack/strategy";

interface Question {
  key: string;
  ranks: number[];
  up: number;
  title: string;
  correct: ActionCode;
  legal: ActionCode[];
  cell: ChartCell;
  threeCard: boolean;
}

export function PracticeView() {
  const { rules, chart } = useGame();
  const [stats, setStats] = useState<DrillStats | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [picked, setPicked] = useState<ActionCode | null>(null);
  const [lastKey, setLastKey] = useState("");

  useEffect(() => {
    setStats(loadDrill());
  }, []);

  useEffect(() => {
    if (!chart.chart || !stats || question) return;
    const next = drawQuestion(chart.chart, stats, lastKey, rules.surrender);
    setQuestion(next);
  }, [chart.chart, stats, question, lastKey, rules.surrender]);

  if (!chart.chart || !stats) {
    return <Counting done={chart.done} total={chart.total} label={chart.label} />;
  }
  if (!question) return <Counting done={1} total={1} label="Dealing the next hand" />;

  const correct = picked !== null && picked === question.correct;
  const accuracy = stats.attempts === 0 ? 0 : Math.round((stats.correct / stats.attempts) * 100);
  const weak = weakest(stats);

  function answer(code: ActionCode) {
    if (picked || !question) return;
    const right = code === question.correct;
    const next: DrillStats = {
      attempts: stats!.attempts + 1,
      correct: stats!.correct + (right ? 1 : 0),
      streak: right ? stats!.streak + 1 : 0,
      bestStreak: Math.max(stats!.bestStreak, right ? stats!.streak + 1 : stats!.streak),
      hands: { ...stats!.hands },
    };
    const prior = next.hands[question.key] ?? { seen: 0, wrong: 0 };
    next.hands[question.key] = { seen: prior.seen + 1, wrong: prior.wrong + (right ? 0 : 1) };
    setStats(next);
    saveDrill(next);
    setPicked(code);
  }

  function another() {
    if (!question) return;
    setLastKey(question.key);
    setPicked(null);
    setQuestion(drawQuestion(chart.chart!, stats!, question.key, rules.surrender));
  }

  function reset() {
    const empty: DrillStats = { attempts: 0, correct: 0, streak: 0, bestStreak: 0, hands: {} };
    setStats(empty);
    saveDrill(empty);
    setPicked(null);
    setQuestion(null);
  }

  const dealer = ranksToCards([question.up], 11)[0];
  const player = ranksToCards(question.ranks, question.up + 5);
  const gap = (question.cell.actions[question.correct] ?? 0) - (picked ? (question.cell.actions[picked] ?? question.cell.actions[question.correct] ?? 0) : 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl tracking-tight md:text-5xl">Drill</h1>
          <p className="text-muted-foreground mt-2 max-w-xl text-sm md:text-base">
            Rohan, play the decision. Hands you miss come back more often.
          </p>
        </div>
        <button type="button" onClick={reset} className="text-sm underline-offset-4 hover:underline">
          Reset record
        </button>
      </header>

      <div className="grid grid-cols-3 gap-2 md:max-w-lg">
        <Stat label="Accuracy" value={stats.attempts ? `${accuracy}%` : "—"} />
        <Stat label="Streak" value={String(stats.streak)} />
        <Stat label="Best" value={String(stats.bestStreak)} />
      </div>

      <section className="felt-rail rounded-[28px] p-2 md:p-3">
        <div className="felt rounded-[22px] px-4 py-6 text-[#f4efe6]">
          <p className="text-center text-xs tracking-[0.18em] text-[#f4efe6]/70 uppercase">Dealer</p>
          <div className="mt-3 flex justify-center">
            <PlayingCard card={dealer} size="lg" />
          </div>
          <p className="mt-6 text-center text-xs tracking-[0.18em] text-[#f4efe6]/70 uppercase">You · {question.title}</p>
          <div className="mt-3 flex justify-center gap-2">
            {player.map((card) => (
              <PlayingCard key={card.id} card={card} size="lg" />
            ))}
          </div>
          {question.threeCard && <p className="mt-3 text-center text-sm text-[#f4efe6]/80">You already took a card, so double and surrender are gone.</p>}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {question.legal.map((code) => (
          <Button
            key={code}
            type="button"
            size="lg"
            variant={picked === code ? (code === question.correct ? "default" : "destructive") : "secondary"}
            className="h-12 border border-black/10 bg-white text-base text-ink shadow-sm"
            onClick={() => answer(code)}
            disabled={picked !== null}
          >
            {ACTION_NAME[code]}
          </Button>
        ))}
      </div>

      {picked && (
        <section className="rounded-3xl border border-black/5 bg-card p-5 shadow-sm">
          <h2 className="font-serif text-2xl">{correct ? "That’s the chart." : `Chart says ${ACTION_NAME[question.correct]}.`}</h2>
          <p className="mt-2 text-sm leading-relaxed">
            {question.title} against a {rankLabel(question.up)} is a {ACTION_NAME[question.correct].toLowerCase()}
            {question.cell.label !== question.correct ? ` (${question.cell.label})` : ""}.{" "}
            {picked === question.correct
              ? `It’s worth ${money(question.cell.actions[question.correct] ?? 0)} per dollar.`
              : `Choosing ${ACTION_NAME[picked].toLowerCase()} gives up ${money(Math.abs(gap))} per dollar versus the chart.`}
          </p>
          {question.cell.exceptions.length > 0 && question.ranks.length === 2 && (
            <p className="text-muted-foreground mt-2 text-sm">
              Exact cards can nibble at the edge:{" "}
              {question.cell.exceptions
                .slice(0, 2)
                .map((item) => `${rankLabel(item.ranks[0])}+${rankLabel(item.ranks[1])} prefers ${ACTION_NAME[item.best].toLowerCase()}`)
                .join("; ")}
              . The drill still scores the chart.
            </p>
          )}
          <Button type="button" className="mt-4" onClick={another}>
            Next hand
          </Button>
        </section>
      )}

      <p className="text-muted-foreground text-sm">
        {stats.attempts === 0 ? "No hands yet. The first one is on the felt." : `${stats.correct} of ${stats.attempts} matched the chart.`}
        {weak ? ` Coming back often: ${weak}.` : ""}
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card px-3 py-3 shadow-sm">
      <div className="font-serif text-2xl">{value}</div>
      <div className="text-muted-foreground text-xs">{label}</div>
    </div>
  );
}

function weakest(stats: DrillStats): string {
  const ranked = Object.entries(stats.hands)
    .filter(([, record]) => record.wrong > 0)
    .sort((a, b) => b[1].wrong - a[1].wrong)
    .slice(0, 2)
    .map(([key]) => labelKey(key));
  return ranked.join(" · ");
}

function labelKey(key: string): string {
  const [group, row, up] = key.split(":");
  const upName = rankLabel(Number(up));
  if (group === "hard") return `hard ${row} vs ${upName}`;
  if (group === "soft") return `soft ${row} vs ${upName}`;
  return `${rankLabel(Number(row))}s vs ${upName}`;
}

function drawQuestion(chart: StrategyChart, stats: DrillStats, avoid: string, surrender: boolean): Question {
  const pool = allSpots(chart).filter((spot) => spot.key !== avoid);
  const source = pool.length ? pool : allSpots(chart);
  let total = 0;
  const weights = source.map((spot) => {
    const record = stats.hands[spot.key];
    let weight = 1 + (record?.wrong ?? 0) * 4;
    if (!record) weight += 0.4;
    if (spot.trivial) weight *= 0.18;
    total += weight;
    return weight;
  });
  let cursor = Math.random() * total;
  let chosen = source[0];
  for (let i = 0; i < source.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) {
      chosen = source[i];
      break;
    }
  }
  const threeCard = chosen.group === "hard" && (chosen.cell.best === "D" || chosen.cell.best === "R") && Math.random() < 0.18;
  const ranks = threeCard ? threeCardHard(chosen.row) ?? twoCard(chosen) : twoCard(chosen);
  const usedThree = ranks.length === 3;
  const correct: ActionCode = usedThree ? chosen.cell.fallback : chosen.cell.best;
  const legal = legalActions(correct, chosen, usedThree, surrender);
  if (!legal.includes(correct)) legal.unshift(correct);
  return {
    key: chosen.key,
    ranks,
    up: chosen.up,
    title: handTitle(ranks),
    correct,
    legal,
    cell: chosen.cell,
    threeCard: usedThree,
  };
}

interface Spot {
  key: string;
  group: "hard" | "soft" | "pair";
  row: number;
  up: number;
  cell: ChartCell;
  trivial: boolean;
}

function allSpots(chart: StrategyChart): Spot[] {
  const spots: Spot[] = [];
  for (const row of HARD_ROWS) {
    UP_ORDER.forEach((up, index) => {
      const cell = chart.hard[String(row)]?.[index];
      if (!cell) return;
      spots.push({ key: cellKey("hard", row, up), group: "hard", row, up, cell, trivial: row >= 17 });
    });
  }
  for (const row of SOFT_ROWS) {
    UP_ORDER.forEach((up, index) => {
      const cell = chart.soft[String(row)]?.[index];
      if (!cell) return;
      spots.push({ key: cellKey("soft", row, up), group: "soft", row, up, cell, trivial: row >= 19 });
    });
  }
  for (const row of PAIR_ROWS) {
    UP_ORDER.forEach((up, index) => {
      const cell = chart.pairs[String(row)]?.[index];
      if (!cell) return;
      spots.push({ key: cellKey("pair", row, up), group: "pair", row, up, cell, trivial: row === 9 });
    });
  }
  return spots;
}

function twoCard(spot: Spot): number[] {
  if (spot.group === "pair") return [spot.row, spot.row];
  if (spot.group === "soft") return [0, spot.row - 12];
  if (spot.row <= 11) {
    const low: Record<number, [number, number]> = { 8: [2, 4], 9: [3, 4], 10: [3, 5], 11: [4, 5] };
    return low[spot.row] ?? [2, 4];
  }
  return [9, spot.row - 11];
}

function threeCardHard(total: number): number[] | null {
  for (let a = 1; a <= 8; a++) {
    for (let b = a; b <= 8; b++) {
      const valueA = a + 1;
      const valueB = b + 1;
      const rest = total - valueA - valueB;
      if (rest >= 2 && rest <= 9) return [a, b, rest - 1];
    }
  }
  return null;
}

function legalActions(correct: ActionCode, spot: Spot, threeCard: boolean, surrender: boolean): ActionCode[] {
  if (threeCard) return ["H", "S"];
  const actions: ActionCode[] = ["H", "S"];
  if (spot.cell.actions.D !== undefined) actions.push("D");
  if (spot.group === "pair") actions.push("P");
  if (surrender && spot.cell.actions.R !== undefined) actions.push("R");
  if (!actions.includes(correct)) actions.push(correct);
  return actions;
}
