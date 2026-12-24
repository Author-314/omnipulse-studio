import { StudioShell } from "@/components/StudioShell";
import "./globals.css";
export const metadata = {
  title: "OmniPulse Studio",
  description:
    "Plan posts and measure performance across YouTube, Instagram and Facebook.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StudioShell>{children}</StudioShell>
      </body>
    </html>
  );
}
