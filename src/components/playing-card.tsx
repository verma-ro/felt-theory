import { cardName, type TableCard } from "@/lib/blackjack/table";
import { cn } from "cn";

const SUIT = { s: "♠", h: "♥", d: "♦", c: "♣" };

export function PlayingCard({
  card,
  hidden = false,
  size = "md",
}: {
  card?: TableCard;
  hidden?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const dim = size === "sm" ? "h-[4.6rem] w-[3.25rem]" : size === "lg" ? "h-[7.2rem] w-[5.1rem]" : "h-[5.8rem] w-[4.1rem]";
  const corner = size === "lg" ? "text-lg" : size === "sm" ? "text-[13px]" : "text-[15px]";
  const pip = size === "lg" ? "text-4xl" : size === "sm" ? "text-2xl" : "text-3xl";
  if (hidden || !card) {
    return (
      <div className={cn("pcard back overflow-hidden", dim)} aria-label="Face-down card">
        <span className="m-auto font-serif text-xl text-[#f0e2c2]">♠</span>
      </div>
    );
  }
  const red = card.suit === "h" || card.suit === "d";
  return (
    <div className={cn("pcard", dim, red && "red")} aria-label={cardName(card)}>
      <div className={cn("absolute top-1.5 left-2 font-serif leading-none font-semibold", corner)}>
        <div>{card.face}</div>
        <div className="mt-0.5 text-[0.85em]">{SUIT[card.suit]}</div>
      </div>
      <div className={cn("absolute inset-0 grid place-items-center font-serif leading-none", pip)}>{SUIT[card.suit]}</div>
    </div>
  );
}

export function ranksToCards(ranks: number[], seed = 1): TableCard[] {
  const suits = ["s", "h", "d", "c"] as const;
  const faces = ["10", "J", "Q", "K"];
  return ranks.map((rank, index) => {
    const suit = suits[(seed + index * 3) % 4];
    const face = rank === 0 ? "A" : rank === 9 ? faces[(seed + index) % 4] : String(rank + 1);
    return { id: `v-${seed}-${index}-${rank}`, rank, face, suit };
  });
}
