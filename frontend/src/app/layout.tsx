import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { StudioShell } from "@/components/StudioShell";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OmniPulse Studio — Real-Time Creator Operating System",
  description:
    "Every creator metric in one live pulse. Track 90-second real-time views, deep Channel Insights, and multi-account publishing across YouTube, Instagram, and Facebook.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${jakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <StudioShell>{children}</StudioShell>
      </body>
    </html>
  );
}
