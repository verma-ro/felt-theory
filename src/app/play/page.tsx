import type { Metadata } from "next";
import { PlayView } from "@/components/play-view";

export const metadata: Metadata = { title: "Table" };

export default function PlayPage() {
  return <PlayView />;
}
