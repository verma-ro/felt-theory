import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { GameProvider } from "@/components/game-provider";
import { Shell } from "@/components/shell";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  title: {
    default: "Felt Theory",
    template: "%s · Felt Theory",
  },
  description: "Learn blackjack basic strategy and the odds behind every hit, stand, double, and split.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${outfit.variable} ${fraunces.variable} antialiased`}>
        <GameProvider>
          <Shell>{children}</Shell>
        </GameProvider>
      </body>
    </html>
  );
}
