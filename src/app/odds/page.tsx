import type { Metadata } from "next";
import { Suspense } from "react";
import { OddsView } from "@/components/odds-view";

export const metadata: Metadata = { title: "Odds lab" };

export default function OddsPage() {
  return (
    <Suspense fallback={<p className="font-serif text-2xl">Opening the odds lab…</p>}>
      <OddsView />
    </Suspense>
  );
}
