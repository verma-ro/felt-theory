import type { Metadata } from "next";
import { ChartView } from "@/components/chart-view";

export const metadata: Metadata = { title: "Strategy chart" };

export default function HomePage() {
  return <ChartView />;
}
