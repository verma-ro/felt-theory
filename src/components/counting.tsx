export function Counting({ done, total, label }: { done: number; total: number; label: string }) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <section className="rounded-3xl border border-black/5 bg-card px-5 py-6 shadow-sm">
      <p className="font-serif text-2xl tracking-tight">Counting the shoe</p>
      <p className="text-muted-foreground mt-1 max-w-xl text-sm">
        {label || "Dealing every hard total, soft total, and pair against each upcard."} The chart is the play with the higher expected value, not a memorized table.
      </p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary">
        <div className="bg-felt h-full transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-muted-foreground mt-2 text-xs">{percent}% of this ruleset</p>
    </section>
  );
}
