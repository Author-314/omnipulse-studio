import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { StudioShell } from "@/components/StudioShell";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "OmniPulse — Live Shorts & Reels Telemetry",
  description:
    "Track 60-second view velocity and compare YouTube Shorts, Instagram Reels, and Facebook performance from one monochrome workspace.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${jetbrains.variable}`}>
      <body>
        <StudioShell>{children}</StudioShell>
      </body>
    </html>
  );
}
