"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Percent, Spade, Target } from "lucide-react";
import { cn } from "cn";
import { useGame } from "@/components/game-provider";
import { rulesSummary } from "@/lib/blackjack/strategy";
import type { Rules } from "@/lib/blackjack/engine";

const LINKS = [
  { href: "/", label: "Chart", icon: LayoutGrid },
  { href: "/odds", label: "Odds", icon: Percent },
  { href: "/practice", label: "Drill", icon: Target },
  { href: "/play", label: "Table", icon: Spade },
];

function isActive(pathname: string, href: string) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path === href;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { rules, setRules } = useGame();

  return (
    <div className="app-pad min-h-screen">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 pt-4 md:px-6">
        <Link href="/" className="group flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-felt text-lg text-cream">♠</span>
          <span>
            <span className="font-serif block text-xl leading-none tracking-tight">Felt Theory</span>
            <span className="text-muted-foreground text-xs">Blackjack, with the odds showing</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm",
                  active ? "bg-ink text-cream" : "text-ink/80 hover:bg-secondary",
                )}
              >
                <Icon className="size-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <div className="mx-auto w-full max-w-6xl px-4 pt-4 md:px-6">
        <RulesBar rules={rules} onChange={setRules} />
      </div>
      <main className="mx-auto w-full max-w-6xl px-4 py-5 md:px-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-[#fffaf3]/95 backdrop-blur md:hidden">
        <div className="grid grid-cols-4 px-2 pt-1 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
          {LINKS.map((link) => {
            const active = isActive(pathname, link.href);
            const Icon = link.icon;
            return (
              <Link key={link.href} href={link.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-xs", active ? "text-felt" : "text-ink/60")}>
                <Icon className="size-5" />
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function RulesBar({ rules, onChange }: { rules: Rules; onChange: (rules: Rules) => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-black/5 bg-card/80 px-3 py-3 shadow-sm md:flex-row md:items-center md:justify-between">
      <p className="text-sm">
        <span className="font-medium">{rulesSummary(rules)}</span>
        <span className="text-muted-foreground"> · 3:2 · dealer peeks</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Segment
          label="Decks"
          value={String(rules.decks)}
          options={["1", "2", "4", "6", "8"]}
          onChange={(value) => onChange({ ...rules, decks: Number(value) })}
        />
        <Segment
          label="Dealer"
          value={rules.hitSoft17 ? "H17" : "S17"}
          options={["S17", "H17"]}
          onChange={(value) => onChange({ ...rules, hitSoft17: value === "H17" })}
        />
        <Segment
          label="DAS"
          value={rules.das ? "On" : "Off"}
          options={["On", "Off"]}
          onChange={(value) => onChange({ ...rules, das: value === "On" })}
        />
        <Segment
          label="Surrender"
          value={rules.surrender ? "On" : "Off"}
          options={["Off", "On"]}
          onChange={(value) => onChange({ ...rules, surrender: value === "On" })}
        />
      </div>
    </div>
  );
}

function Segment({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground text-[11px] tracking-wide uppercase">{label}</span>
      <div className="flex rounded-full bg-secondary p-0.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={cn(
              "min-w-8 rounded-full px-2 py-1 text-xs font-medium",
              option === value ? "bg-ink text-cream" : "text-ink/70",
            )}
            aria-pressed={option === value}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
