"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useGame } from "@/components/game-provider";
import { Counting } from "@/components/counting";
import { ACTION_NAME, money, pct } from "@/lib/blackjack/format";
import { rankLabel, UP_ORDER, type ActionCode } from "@/lib/blackjack/engine";
import { HARD_ROWS, PAIR_ROWS, SOFT_ROWS, handTitle, type ChartCell, type StrategyChart } from "@/lib/blackjack/strategy";

const UP_LABELS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "A"];

const FAMILY: Record<string, string> = { H: "H", S: "S", D: "D", P: "P", R: "R", Dh: "D", Ds: "D", Rh: "R", Rs: "R", Rp: "R", Rd: "R" };

export function ChartView() {
  const { chart } = useGame();
  const [selected, setSelected] = useState<{ group: "hard" | "soft" | "pair"; row: number; index: number }>({
    group: "hard",
    row: 16,
    index: 8,
  });

  if (!chart.chart) {
    return <Counting done={chart.done} total={chart.total} label={chart.label} />;
  }

  const cell = readCell(chart.chart, selected);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        <header>
          <h1 className="font-serif text-4xl tracking-tight md:text-5xl">Basic strategy</h1>
          <p className="text-muted-foreground mt-2 max-w-2xl text-sm md:text-base">
            Read your total down the side and the dealer’s upcard across the top. Tap a cell for the expected value. Hard totals are averaged over every two-card way to make them. Pairs and soft hands are exact.
          </p>
        </header>
        <Legend />
        <ChartTable title="Hard totals" rows={HARD_ROWS.map((row) => ({ row, label: String(row) }))} group="hard" chart={chart.chart} selected={selected} onSelect={setSelected} />
        <ChartTable
          title="Soft totals"
          rows={SOFT_ROWS.map((row) => ({ row, label: `A,${rankLabel(row - 12)}` }))}
          group="soft"
          chart={chart.chart}
          selected={selected}
          onSelect={setSelected}
        />
        <ChartTable
          title="Pairs"
          rows={PAIR_ROWS.map((row) => ({ row, label: rankLabel(row) === "A" ? "A,A" : `${rankLabel(row)},${rankLabel(row)}` }))}
          group="pair"
          chart={chart.chart}
          selected={selected}
          onSelect={setSelected}
        />
        <p className="text-muted-foreground max-w-2xl text-xs leading-relaxed">
          Blackjack pays 3 to 2. The dealer peeks for blackjack. You may double any first two cards, resplit to four hands, and a split ace gets only one card. Any two 10-value cards may be split. Insurance is a side bet basic strategy never takes. Dh means double, otherwise hit. Ds means double, otherwise stand.
        </p>
      </div>
      {cell && (
        <CellDetail
          cell={cell}
          title={detailTitle(selected)}
          up={UP_LABELS[selected.index]}
        />
      )}
    </div>
  );
}

function Legend() {
  const items = [
    ["H", "Hit"],
    ["S", "Stand"],
    ["D", "Double"],
    ["P", "Split"],
    ["R", "Surrender"],
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(([code, name]) => (
        <span key={code} className={`cell-${code} rounded-full px-2.5 py-1 text-xs font-semibold`}>
          {code} {name}
        </span>
      ))}
    </div>
  );
}

function ChartTable({
  title,
  rows,
  group,
  chart,
  selected,
  onSelect,
}: {
  title: string;
  rows: { row: number; label: string }[];
  group: "hard" | "soft" | "pair";
  chart: StrategyChart;
  selected: { group: string; row: number; index: number };
  onSelect: (next: { group: "hard" | "soft" | "pair"; row: number; index: number }) => void;
}) {
  return (
    <section>
      <h2 className="font-serif mb-2 text-xl">{title}</h2>
      <div className="overflow-x-auto rounded-2xl border border-black/5 bg-card p-2 shadow-sm">
        <table className="w-full border-separate border-spacing-1 text-center">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-card px-2 text-left text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Hand</th>
              {UP_LABELS.map((label) => (
                <th key={label} className="px-1 text-[11px] font-medium text-muted-foreground">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ row, label }) => (
              <tr key={label}>
                <th className="sticky left-0 z-10 bg-card pr-2 text-left text-sm font-semibold whitespace-nowrap">{label}</th>
                {UP_ORDER.map((up, index) => {
                  const cell = readCell(chart, { group, row, index });
                  const family = FAMILY[cell?.label ?? "H"] ?? "H";
                  const active = selected.group === group && selected.row === row && selected.index === index;
                  return (
                    <td key={up} className="p-0">
                      <button
                        type="button"
                        data-active={active}
                        className={`cell-${family} min-h-8 min-w-[1.65rem] rounded-md px-0.5 text-[11px] font-bold sm:min-h-9 sm:min-w-9 sm:text-xs md:min-h-10 md:min-w-10 md:text-sm`}
                        onClick={() => onSelect({ group, row, index })}
                        aria-label={`${label} versus ${UP_LABELS[index]}: ${cell?.label ?? ""}`}
                      >
                        {cell?.label}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function readCell(chart: StrategyChart, selected: { group: "hard" | "soft" | "pair"; row: number; index: number }): ChartCell | null {
  const bucket = selected.group === "hard" ? chart.hard : selected.group === "soft" ? chart.soft : chart.pairs;
  return bucket[String(selected.row)]?.[selected.index] ?? null;
}

function detailTitle(selected: { group: "hard" | "soft" | "pair"; row: number }): string {
  if (selected.group === "hard") return `Hard ${selected.row}`;
  if (selected.group === "soft") return `Soft ${selected.row}`;
  return handTitle([selected.row, selected.row]);
}

function CellDetail({ cell, title, up }: { cell: ChartCell; title: string; up: string }) {
  const actions = useMemo(() => {
    return (["S", "H", "D", "P", "R"] as ActionCode[])
      .filter((code) => cell.actions[code] !== undefined)
      .sort((a, b) => (cell.actions[b] ?? 0) - (cell.actions[a] ?? 0));
  }, [cell]);
  const best = cell.actions[cell.best] ?? 0;
  const oddsHref = oddsLink(title, up);

  return (
    <aside className="h-fit rounded-3xl border border-black/5 bg-card p-5 shadow-sm lg:sticky lg:top-4">
      <p className="text-muted-foreground text-xs tracking-wide uppercase">
        {title} vs {up}
      </p>
      <h2 className="font-serif mt-1 text-3xl">{ACTION_NAME[cell.best]}</h2>
      <p className="mt-2 text-sm leading-relaxed">
        {money(best)} per dollar. The dealer busts {pct(cell.dealerBust)} of the time
        {cell.actions.H !== undefined ? `, and the next card busts you ${pct(cell.hitBust)} of the time` : ""}.
      </p>
      <div className="mt-4 space-y-2">
        {actions.map((code) => (
          <EvRow key={code} code={code} value={cell.actions[code] ?? 0} best={best} active={code === cell.best} />
        ))}
      </div>
      {cell.best === "D" && (
        <p className="text-muted-foreground mt-3 text-xs">If you can’t double, {ACTION_NAME[cell.fallback].toLowerCase()}.</p>
      )}
      {cell.exceptions.length > 0 && (
        <p className="mt-3 text-xs leading-relaxed">
          A few exact hands disagree:{" "}
          {cell.exceptions
            .slice(0, 3)
            .map((item) => `${rankLabel(item.ranks[0])}+${rankLabel(item.ranks[1])} wants ${ACTION_NAME[item.best].toLowerCase()}`)
            .join("; ")}
          . The chart keeps one play for the total.
        </p>
      )}
      <Link href={oddsHref} className="text-felt mt-4 inline-block text-sm font-medium underline-offset-4 hover:underline">
        Open this hand in the odds lab
      </Link>
    </aside>
  );
}

function EvRow({ code, value, best, active }: { code: ActionCode; value: number; best: number; active: boolean }) {
  const span = Math.max(Math.abs(best), Math.abs(value), 0.25);
  const width = Math.min(100, (Math.abs(value) / span) * 100);
  return (
    <div className="grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-2 text-sm">
      <span className={active ? "font-semibold" : "text-muted-foreground"}>{ACTION_NAME[code]}</span>
      <div className="bg-secondary relative h-2 overflow-hidden rounded-full">
        <div className={value >= 0 ? "bg-felt h-full" : "h-full bg-[#9c2f2f]"} style={{ width: `${width}%` }} />
      </div>
      <span className="text-right tabular-nums">{money(value)}</span>
    </div>
  );
}

function oddsLink(title: string, up: string): string {
  const params = new URLSearchParams({ hand: title, up });
  return `/odds?${params.toString()}`;
}
