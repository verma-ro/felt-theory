import type { ActionCode } from "./engine";

export const ACTION_NAME: Record<ActionCode, string> = {
  H: "Hit",
  S: "Stand",
  D: "Double",
  P: "Split",
  R: "Surrender",
};

export function money(value: number): string {
  const abs = Math.abs(value);
  const digits = abs >= 0.995 ? 2 : 3;
  const body = abs.toFixed(digits);
  if (value > 0.0005) return `+$${body}`;
  if (value < -0.0005) return `−$${body}`;
  return "$0.000";
}

export function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function upLabel(rank: number): string {
  if (rank === 0) return "ace";
  if (rank === 9) return "10";
  return String(rank + 1);
}
