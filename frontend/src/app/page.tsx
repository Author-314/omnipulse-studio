import Link from "next/link";
import {
  Youtube,
  Instagram,
  Facebook,
  Check,
  Clock3,
  ArrowUpRight,
} from "lucide-react";
export default function Home() {
  return (
    <>
      <main>
        <div>
          <h1>One studio for every channel.</h1>
          <p>
            Plan your next post, schedule it across YouTube, Instagram and
            Facebook, then see how it performed.
          </p>
          <a className="action" href="/api/auth/google">
            Continue with Google <ArrowUpRight size={19} />
          </a>
          <small>
            Signing in connects your YouTube channel.{" "}
            <Link href="/privacy">Privacy policy</Link>
          </small>
        </div>
        <figure aria-label="Example publishing plan">
          <div className="film">
            <svg
              viewBox="0 0 440 290"
              role="img"
              aria-label="Illustration of a coastal sunset"
            >
              <defs>
                <linearGradient id="dusk" x2="0" y2="1">
                  <stop stopColor="#8570ee" />
                  <stop offset=".68" stopColor="#ff9e88" />
                  <stop offset="1" stopColor="#ffdf94" />
                </linearGradient>
              </defs>
              <path fill="url(#dusk)" d="M0 0H440V290H0Z" />
              <circle cx="276" cy="125" r="65" fill="#ffe7a1" />
              <path
                fill="#785aad"
                d="M0 60L56 91 119 87 229 165 310 154 440 105V290H0Z"
              />
              <path
                fill="#473f90"
                d="M0 111L75 135 148 131 243 178 362 142 440 135V290H0Z"
              />
              <path fill="#b89eea" d="M0 176H440V290H0Z" />
              <path
                fill="#ffce95"
                d="M240 176H326L267 183 336 186 230 191 286 197 190 209 275 191 214 190 289 181Z"
              />
              <path
                fill="#232959"
                d="M0 145Q117 170 184 200L66 218 218 237 440 169V290H0Z"
              />
              <path fill="#121733" d="M440 204L158 290H440Z" />
              {[50, 93, 380, 405].map((x, i) => (
                <path
                  key={x}
                  transform={
                    "translate(" +
                    x +
                    " " +
                    (i < 2 ? 220 : 250) +
                    ") scale(" +
                    (i % 2 ? 0.74 : 1) +
                    ")"
                  }
                  fill="#131735"
                  d="M0 -115L-16 -67H-9L-24 -35H-16L-32 0H32L16 -35H24L9 -67H16Z"
                />
              ))}
              <circle cx="220" cy="145" r="30" fill="#121630" opacity=".8" />
              <path fill="white" d="M214 133V157L232 145Z" />
            </svg>
            <div>
              <b>Pacific coast diaries</b>
              <span>00:42</span>
            </div>
          </div>
          <figcaption>Example schedule</figcaption>
          {[
            [Youtube, "YouTube", "Submitted"],
            [Instagram, "Instagram", "Today, 4 PM"],
            [Facebook, "Facebook", "Fri, 9 AM"],
          ].map(([I, name, time], i) => {
            const Icon = [Youtube, Instagram, Facebook][i];
            return (
              <div className="slot" key={i}>
                <Icon />
                <b>{String(name)}</b>
                {i ? <Clock3 size={16} /> : <Check size={16} />}
                {String(time)}
              </div>
            );
          })}
        </figure>
      </main>
      <footer>
        OmniPulse Studio <Link href="/privacy">Privacy</Link>
        <Link href="/help">Support</Link>
      </footer>
    </>
  );
}
