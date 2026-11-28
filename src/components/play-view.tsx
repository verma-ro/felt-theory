"use client";

import { useEffect, useState } from "react";
import { PlayingCard } from "@/components/playing-card";
import { useGame } from "@/components/game-provider";
import { Button } from "@/components/ui/button";
import { ACTION_NAME } from "@/lib/blackjack/format";
import { scoreRanks } from "@/lib/blackjack/engine";
import { loadBankroll, saveBankroll } from "@/lib/blackjack/storage";
import { advise } from "@/lib/blackjack/strategy";
import {
  canDouble,
  canSplit,
  canSurrender,
  createTable,
  deal,
  doubleDown,
  hit,
  rebuy,
  setBet,
  split,
  stand,
  surrender,
  type TableState,
} from "@/lib/blackjack/table";

export function PlayView() {
  const { rules, chart } = useGame();
  const [hint, setHint] = useState(false);
  const [table, setTable] = useState<TableState | null>(null);

  useEffect(() => {
    const bankroll = loadBankroll();
    setTable(createTable(rules, bankroll));
  }, [rules]);

  useEffect(() => {
    if (table) saveBankroll(table.bankroll);
  }, [table]);

  if (!table) return null;
  const active = table.hands[table.active];
  const advice =
    hint && chart.chart && table.phase === "acting" && active && table.dealer[0]
      ? advise(
          chart.chart,
          active.cards.map((card) => card.rank),
          table.dealer[0].rank,
        )
      : null;

  function update(next: TableState) {
    setTable(next);
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl tracking-tight md:text-5xl">The table</h1>
          <p className="text-muted-foreground mt-2 max-w-xl text-sm md:text-base">
            A full shoe against the dealer. Turn the hint on when you want basic strategy looking over your shoulder.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setHint((value) => !value)}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ${hint ? "bg-ink text-cream" : "bg-card text-ink"}`}
          aria-pressed={hint}
        >
          Hint {hint ? "on" : "off"}
        </button>
      </header>

      <section className="felt-rail rounded-[28px] p-2 md:p-3">
        <div className="felt min-h-[420px] rounded-[22px] px-4 py-6 text-[#f4efe6]">
          <div className="flex items-start justify-between text-xs tracking-wide text-[#f4efe6]/70 uppercase">
            <span>Dealer</span>
            <span>{table.shoe.length} cards in the shoe</span>
          </div>
          <div className="mt-3 flex justify-center gap-2">
            {table.dealer.length === 0 && <PlayingCard hidden size="lg" />}
            {table.dealer.map((card, index) => (
              <PlayingCard key={card.id} card={card} hidden={table.holeHidden && index === 1} size="lg" />
            ))}
          </div>

          <p className="mx-auto mt-6 max-w-md text-center font-serif text-xl">{table.message}</p>

          <div className={`mt-6 grid gap-4 ${table.hands.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {table.hands.map((hand, index) => {
              const scored = scoreRanks(hand.cards.map((card) => card.rank));
              const live = table.phase === "acting" && index === table.active;
              return (
                <div key={index} className={`rounded-2xl px-3 py-3 ${live ? "bg-white/10" : ""}`}>
                  <p className="text-center text-xs tracking-wide text-[#f4efe6]/70 uppercase">
                    {table.hands.length > 1 ? `Hand ${index + 1}` : "You"}
                    {hand.doubled ? " · doubled" : ""}
                    {hand.surrendered ? " · surrendered" : ""}
                    {scored.bust ? " · bust" : table.phase === "done" || !table.holeHidden ? ` · ${scored.soft ? "soft" : "hard"} ${scored.total}` : ""}
                  </p>
                  <div className="mt-2 flex justify-center gap-2">
                    {hand.cards.map((card) => (
                      <PlayingCard key={card.id} card={card} />
                    ))}
                  </div>
                  <p className="mt-2 text-center text-sm text-[#f4efe6]/80">${hand.bet}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-serif text-2xl">${table.bankroll.toLocaleString()}</p>
        {advice && (
          <p className="text-sm">
            Hint: <span className="font-semibold">{advice.action === "S" && advice.label === "BJ" ? "Blackjack" : ACTION_NAME[advice.action]}</span>
            {advice.title ? ` on ${advice.title}` : ""}
          </p>
        )}
      </div>

      {table.phase === "betting" && (
        <div className="flex flex-wrap items-center gap-2">
          {[10, 25, 100].map((amount) => (
            <Button key={amount} type="button" variant={table.bet === amount ? "default" : "secondary"} onClick={() => update(setBet(table, amount))} disabled={table.bankroll < amount}>
              ${amount}
            </Button>
          ))}
          <Button type="button" size="lg" onClick={() => update(deal(table, rules))} disabled={table.bankroll < 10}>
            Deal ${Math.min(table.bet, table.bankroll)}
          </Button>
          {table.bankroll < 10 && (
            <Button type="button" variant="outline" onClick={() => update(rebuy(rules))}>
              Rebuy $1,000
            </Button>
          )}
        </div>
      )}

      {table.phase === "acting" && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          <Button
            type="button"
            size="lg"
            variant="secondary"
            className={advice?.action === "H" ? "ring-2 ring-gold ring-offset-2" : ""}
            onClick={() => update(hit(table, rules))}
            disabled={Boolean(active && scoreRanks(active.cards.map((card) => card.rank)).total >= 21)}
          >
            Hit
          </Button>
          <Button type="button" size="lg" variant="secondary" className={advice?.action === "S" ? "ring-2 ring-gold ring-offset-2" : ""} onClick={() => update(stand(table, rules))}>
            Stand
          </Button>
          <Button type="button" size="lg" variant="secondary" disabled={!canDouble(table, rules)} className={advice?.action === "D" ? "ring-2 ring-gold ring-offset-2" : ""} onClick={() => update(doubleDown(table, rules))}>
            Double
          </Button>
          <Button type="button" size="lg" variant="secondary" disabled={!canSplit(table)} className={advice?.action === "P" ? "ring-2 ring-gold ring-offset-2" : ""} onClick={() => update(split(table, rules))}>
            Split
          </Button>
          <Button type="button" size="lg" variant="secondary" disabled={!canSurrender(table, rules)} className={advice?.action === "R" ? "ring-2 ring-gold ring-offset-2" : ""} onClick={() => update(surrender(table))}>
            Surrender
          </Button>
        </div>
      )}

      {table.phase === "done" && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="lg" onClick={() => update({ ...table, phase: "betting", hands: [], dealer: [], message: "Next hand. Change the bet or deal.", holeHidden: true })}>
            Next hand
          </Button>
          {table.bankroll < 10 && (
            <Button type="button" variant="outline" onClick={() => update(rebuy(rules))}>
              Rebuy $1,000
            </Button>
          )}
        </div>
      )}

      <p className="text-muted-foreground text-xs">Insurance isn’t offered. Basic strategy never takes it, and the hint follows the chart for these rules.</p>
    </div>
  );
}
