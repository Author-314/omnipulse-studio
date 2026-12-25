import Script from "next/script";
import { StudioShell } from "@/components/StudioShell";
import "./globals.css";
import "./publishing.css";

const description =
  "Schedule posts on YouTube, Instagram and Facebook and check each platform’s publishing receipt.";

export const metadata = {
  title: "OmniPulse Studio | Social media scheduler",
  description,
  other: { "page-type": "software", "site-kind": "software" },
  openGraph: { title: "OmniPulse Studio", description, type: "website" },
  twitter: { card: "summary", title: "OmniPulse Studio", description },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-type="software"
      data-radius="soft"
      data-buttons="solid"
      data-motion="live"
      suppressHydrationWarning
    >
      <head>
        <link rel="stylesheet" href="/studio-assets/motion.css" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('m-enter');setTimeout(function(){document.documentElement.classList.add('m-enter-done')},1800);",
          }}
        />
      </head>
      <body>
        <StudioShell>{children}</StudioShell>
        <Script
          src="/studio-assets/motion.js"
          type="module"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
