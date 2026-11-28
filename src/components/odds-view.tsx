"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PlayingCard, ranksToCards } from "@/components/playing-card";
import { useGame } from "@/components/game-provider";
import { explainHand } from "@/lib/blackjack/explain";
import { ACTION_NAME, money, pct, upLabel } from "@/lib/blackjack/format";
import {
  dealerOutcomes,
  evaluateHand,
  rankLabel,
  scoreRanks,
  UP_ORDER,
  type ActionCode,
  type HandEvaluation,
  type OutcomeProbs,
} from "@/lib/blackjack/engine";
import { advise } from "@/lib/blackjack/strategy";

const RANKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

const PRESETS: { label: string; ranks: number[]; up: number }[] = [
  { label: "16 vs 10", ranks: [9, 5], up: 9 },
  { label: "12 vs 4", ranks: [9, 1], up: 3 },
  { label: "11 vs 6", ranks: [4, 5], up: 5 },
  { label: "Soft 18 vs 9", ranks: [0, 6], up: 8 },
  { label: "Aces vs 6", ranks: [0, 0], up: 5 },
  { label: "8s vs 10", ranks: [7, 7], up: 9 },
];

export function OddsView() {
  const params = useSearchParams();
  const { rules, chart } = useGame();
  const [ranks, setRanks] = useState<number[]>([9, 5]);
  const [up, setUp] = useState(9);
  const [ev, setEv] = useState<HandEvaluation | null>(null);
  const [counting, setCounting] = useState(true);

  useEffect(() => {
    const hand = params.get("hand");
    const upParam = params.get("up");
    if (!hand || !upParam) return;
    const upIndex = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "A"].indexOf(upParam);
    if (upIndex < 0) return;
    const parsed = presetFromTitle(hand);
    if (!parsed) return;
    setRanks(parsed);
    setUp(UP_ORDER[upIndex]);
  }, [params]);

  useEffect(() => {
    let cancel = false;
    setCounting(true);
    const timer = setTimeout(() => {
      try {
        const next = evaluateHand(ranks, up, rules);
        if (!cancel) setEv(next);
      } catch {
        if (!cancel) setEv(null);
      } finally {
        if (!cancel) setCounting(false);
      }
    }, 20);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [ranks, up, rules]);

  const dealerTable = useMemo(() => UP_ORDER.map((rank) => ({ rank, outcome: dealerOutcomes(rank, rules) })), [rules]);
  const chartBest = chart.chart ? advise(chart.chart, ranks, up).action : undefined;
  const copy = ev ? explainHand(ranks, up, ev, chartBest) : [];
  const scored = scoreRanks(ranks);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-4xl tracking-tight md:text-5xl">Odds lab</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm md:text-base">
          Pick the cards in your hand and the dealer’s upcard. The numbers are counted out of the remaining shoe, conditional on the dealer not having blackjack.
        </p>
      </header>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="rounded-3xl border border-black/5 bg-card p-4 shadow-sm md:p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-muted-foreground text-xs tracking-wide uppercase">Your hand</p>
              <p className="font-serif text-2xl">{scored.blackjack ? "Blackjack" : scored.soft ? `Soft ${scored.total}` : `Hard ${scored.total}`}</p>
            </div>
            <button type="button" className="text-sm underline-offset-4 hover:underline" onClick={() => setRanks((current) => current.slice(0, -1))} disabled={ranks.length <= 2}>
              Remove card
            </button>
          </div>
          <div className="mt-3 flex min-h-[6.2rem] gap-2">
            {ranksToCards(ranks, up + 3).map((card) => (
              <PlayingCard key={card.id} card={card} />
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-1.5">
            {RANKS.map((rank) => (
              <button
                key={rank}
                type="button"
                className="bg-secondary hover:bg-ink hover:text-cream min-h-10 min-w-10 rounded-lg text-sm font-semibold"
                onClick={() => setRanks((current) => (current.length >= 8 ? current : [...current, rank]))}
              >
                {rankLabel(rank)}
              </button>
            ))}
          </div>
          <p className="text-muted-foreground mt-4 text-xs tracking-wide uppercase">Dealer upcard</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {ranksToCards(UP_ORDER as unknown as number[], 2).map((card) => (
              <button key={card.rank} type="button" onClick={() => setUp(card.rank)} className={up === card.rank ? "rounded-xl ring-2 ring-ink ring-offset-2" : ""}>
                <PlayingCard card={card} size="sm" />
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setRanks(preset.ranks);
                  setUp(preset.up);
                }}
                className="rounded-full border border-black/10 px-3 py-1 text-xs font-medium"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-black/5 bg-card p-4 shadow-sm md:p-5">
          {counting || !ev ? (
            <p className="font-serif text-2xl">Counting outcomes…</p>
          ) : (
            <Result ev={ev} copy={copy} up={up} />
          )}
        </div>
      </section>

      <section>
        <h2 className="font-serif text-2xl">Dealer bust rate by upcard</h2>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
          Full shoe, only the upcard removed, after the dealer checks and does not have blackjack. {rules.hitSoft17 ? "Dealer hits soft 17." : "Dealer stands on soft 17."}
        </p>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-black/5 bg-card">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-muted-foreground text-xs tracking-wide uppercase">
              <tr>
                <th className="px-3 py-2 font-medium">Up</th>
                <th className="px-3 py-2 font-medium">Bust</th>
                <th className="px-3 py-2 font-medium">17</th>
                <th className="px-3 py-2 font-medium">18</th>
                <th className="px-3 py-2 font-medium">19</th>
                <th className="px-3 py-2 font-medium">20</th>
                <th className="px-3 py-2 font-medium">21</th>
              </tr>
            </thead>
            <tbody>
              {dealerTable.map(({ rank, outcome }) => (
                <tr key={rank} className={rank === up ? "bg-secondary/80" : ""}>
                  <td className="px-3 py-2 font-semibold">{rankLabel(rank)}</td>
                  <OutcomeCells outcome={outcome} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Result({ ev, copy, up }: { ev: HandEvaluation; copy: string[]; up: number }) {
  const order = (["S", "H", "D", "P", "R"] as ActionCode[]).filter((code) => ev.actions[code] !== undefined);
  const bestValue = ev.actions[ev.best] ?? 0;
  const span = Math.max(0.4, ...order.map((code) => Math.abs(ev.actions[code] ?? 0)));
  return (
    <div>
      <p className="text-muted-foreground text-xs tracking-wide uppercase">Best play vs {upLabel(up)}</p>
      <h2 className="font-serif text-4xl">{ev.blackjack ? "Blackjack" : ACTION_NAME[ev.best]}</h2>
      <div className="mt-4 space-y-3">
        {copy.map((paragraph) => (
          <p key={paragraph.slice(0, 24)} className="text-sm leading-relaxed">
            {paragraph}
          </p>
        ))}
      </div>
      <div className="mt-5 space-y-2">
        {order.map((code) => {
          const value = ev.actions[code] ?? 0;
          return (
            <div key={code} className="grid grid-cols-[5.5rem_1fr_4.8rem] items-center gap-2 text-sm">
              <span className={code === ev.best ? "font-semibold" : "text-muted-foreground"}>{ACTION_NAME[code]}</span>
              <div className="bg-secondary h-2.5 overflow-hidden rounded-full">
                <div className={value >= 0 ? "bg-felt h-full" : "h-full bg-[#9c2f2f]"} style={{ width: `${(Math.abs(value) / span) * 100}%` }} />
              </div>
              <span className="text-right tabular-nums">{money(value)}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        <Stat label="Win if stand" value={pct(ev.stand.win)} />
        <Stat label="Push if stand" value={pct(ev.stand.push)} />
        <Stat label="Lose if stand" value={pct(ev.stand.lose)} />
      </div>
      {ev.double && (
        <p className="text-muted-foreground mt-3 text-xs">
          If you double: win {pct(ev.double.win)}, push {pct(ev.double.push)}, lose {pct(ev.double.lose)}. The best play is ahead of the runner-up by {money(bestValue - runner(ev))}.
        </p>
      )}
    </div>
  );
}

function runner(ev: HandEvaluation): number {
  let best = Number.NEGATIVE_INFINITY;
  for (const code of ["S", "H", "D", "P", "R"] as const) {
    if (code === ev.best) continue;
    const value = ev.actions[code];
    if (value !== undefined && value > best) best = value;
  }
  return best === Number.NEGATIVE_INFINITY ? 0 : best;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-secondary px-2 py-3">
      <div className="font-serif text-xl">{value}</div>
      <div className="text-muted-foreground text-[11px]">{label}</div>
    </div>
  );
}

function OutcomeCells({ outcome }: { outcome: OutcomeProbs }) {
  return (
    <>
      {[outcome.bust, outcome.p17, outcome.p18, outcome.p19, outcome.p20, outcome.p21].map((value, index) => (
        <td key={index} className="px-3 py-2 tabular-nums">
          {pct(value)}
        </td>
      ))}
    </>
  );
}

function presetFromTitle(title: string): number[] | null {
  if (title.startsWith("Hard ")) {
    const total = Number(title.slice(5));
    if (total >= 12 && total <= 20) return [9, total - 11];
    if (total === 11) return [4, 5];
    if (total === 10) return [3, 5];
    if (total === 9) return [3, 4];
    if (total === 8) return [2, 4];
  }
  if (title.startsWith("Soft ")) {
    const total = Number(title.slice(5));
    if (total >= 13 && total <= 20) return [0, total - 12];
  }
  if (title.startsWith("Pair")) {
    if (title.includes("ace")) return [0, 0];
    if (title.includes("10")) return [9, 9];
    const digit = title.match(/\d/);
    if (digit) return [Number(digit[0]) - 1, Number(digit[0]) - 1];
  }
  return null;
}
