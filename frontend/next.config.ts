import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/webp"],
    remotePatterns: [
      "i.ytimg.com",
      "yt3.ggpht.com",
      "**.googleusercontent.com",
      "**.cdninstagram.com",
      "**.fbcdn.net",
    ].map((hostname) => ({ protocol: "https" as const, hostname })),
  },
};

export default nextConfig;
