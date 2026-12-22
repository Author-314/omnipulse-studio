import type { Metadata } from "next";
import { StudioShell } from "@/components/StudioShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "OmniPulse Studio — Multi-Account Creator HQ",
  description:
    "Schedule posts, videos, and shorts across YouTube, Instagram, and Facebook with 90-second live view counts, live traffic sources, and a cross-platform analytics desk.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <StudioShell>{children}</StudioShell>
      </body>
    </html>
  );
}
