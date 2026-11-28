import type { Metadata } from "next";
import { PracticeView } from "@/components/practice-view";

export const metadata: Metadata = { title: "Drill" };

export default function PracticePage() {
  return <PracticeView />;
}
