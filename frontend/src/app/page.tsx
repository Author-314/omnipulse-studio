import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SchedulerPreview } from "@/components/SchedulerPreview";
import Script from "next/script";

export default function Home() {
  return (
    <>
      <main id="main-content" tabIndex={-1}>
        <section className="hero publishing-hero" data-enter>
          <div className="wrap hero-wrap">
            <div className="hero-text hero-copy">
              <h1>
                Social scheduling
                <br className="desktop-break" /> for video creators.
              </h1>
              <p>
                Schedule on three platforms. Choose a time for YouTube,
                Instagram and Facebook, then check each publishing receipt in
                the queue.
              </p>
              <a className="action btn btn--primary" href="/api/auth/google">
                Sign in with Google <ArrowUpRight size={17} aria-hidden />
              </a>
              <div className="hero-visual hero__stage" data-enter-media>
                <div className="preview-stage">
                  <div className="scene-depth" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                  <SchedulerPreview />
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="publishing-details">
          <div className="wrap">
            <h2>Publishing limits and timing</h2>
            <div className="delivery-facts" data-moment="counter-rolls">
              <div>
                <p className="t-stat">50 MB</p>
                <p>Upload an MP4, MOV or JPEG.</p>
              </div>
              <div>
                <p className="t-stat">1 minute</p>
                <p>Between checks for posts that are due.</p>
              </div>
            </div>
            <p className="receipt-copy">
              Each destination has its own queue entry. When its platform
              accepts the post, that entry shows the receipt.
            </p>
            <Link className="secondary btn btn--secondary" href="/how-to">
              Read the setup guide <ArrowUpRight size={16} aria-hidden />
            </Link>
            <footer className="public-footer">
              <strong>OmniPulse Studio</strong>
              <Link href="/privacy">Privacy policy</Link>
              <Link href="/help">Help desk</Link>
            </footer>
          </div>
        </section>
      </main>
      <Script
        src="/studio-assets/moments/moments.js"
        type="module"
        strategy="afterInteractive"
      />
    </>
  );
}
