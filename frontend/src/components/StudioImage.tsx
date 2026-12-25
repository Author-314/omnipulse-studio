"use client";

import Image from "next/image";
import { useState } from "react";

const optimized = (host: string) =>
  host === "i.ytimg.com" ||
  host === "yt3.ggpht.com" ||
  host.endsWith(".googleusercontent.com") ||
  host.endsWith(".cdninstagram.com") ||
  host.endsWith(".fbcdn.net");

export function StudioImage({
  src,
  alt,
  width,
  height,
  className,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
}) {
  const [failed, setFailed] = useState<string>();
  let url: URL | undefined;
  try {
    const candidate = new URL(src);
    if (
      candidate.protocol === "https:" &&
      !candidate.username &&
      !candidate.password
    )
      url = candidate;
  } catch {
    // Invalid upstream thumbnail.
  }
  const style = { width, height, objectFit: "cover" as const, flexShrink: 0 };
  if (!url || failed === src)
    return (
      <span
        aria-hidden={!alt}
        aria-label={alt || undefined}
        className={className}
        style={{ ...style, display: "inline-block", background: "#e1e8f2" }}
      />
    );
  const props = {
    src,
    alt,
    width,
    height,
    className,
    style,
    onError: () => setFailed(src),
    loading: "lazy" as const,
  };
  if (optimized(url.hostname)) return <Image {...props} />;
  return <img {...props} decoding="async" referrerPolicy="no-referrer" />;
}
