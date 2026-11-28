import { writeFileSync } from "node:fs";
import { DEFAULT_RULES } from "../src/lib/blackjack/engine.ts";
import { buildChartSync, type StrategyChart } from "../src/lib/blackjack/strategy.ts";

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function roundChart(chart: StrategyChart): StrategyChart {
  const walk = (cells: StrategyChart["hard"]) => {
    for (const row of Object.values(cells)) {
      for (const cell of row) {
        cell.margin = round(cell.margin);
        cell.dealerBust = round(cell.dealerBust);
        cell.hitBust = round(cell.hitBust);
        for (const key of Object.keys(cell.actions) as (keyof typeof cell.actions)[]) {
          const value = cell.actions[key];
          if (value !== undefined) cell.actions[key] = round(value);
        }
        cell.stand = { win: round(cell.stand.win), push: round(cell.stand.push), lose: round(cell.stand.lose) };
        if (cell.double) {
          cell.double = { win: round(cell.double.win), push: round(cell.double.push), lose: round(cell.double.lose) };
        }
        cell.exceptions = cell.exceptions.map((item) => ({ ...item, margin: round(item.margin) }));
      }
    }
  };
  walk(chart.hard);
  walk(chart.soft);
  walk(chart.pairs);
  return chart;
}

const started = Date.now();
const chart = roundChart(buildChartSync(DEFAULT_RULES));
writeFileSync(new URL("../src/lib/blackjack/default-chart.json", import.meta.url), JSON.stringify(chart));
console.log(`wrote default chart in ${((Date.now() - started) / 1000).toFixed(1)}s`);
