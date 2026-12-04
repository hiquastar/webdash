import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  devIndicators: false, // no Next.js "N" button over the page in dev: it covers the phone tab bar
  agentRules: false, // do not write AGENTS.md on `next dev`
  experimental: {
    // Keep a page you just saw for 60 s, so going back to Jobb or Översikt is instant instead of asking the
    // server again (Next.js keeps dynamic pages 0 s by default). Our own saves still show at once: the
    // Server Actions call revalidatePath, which clears this cache. A change made on another phone can take
    // up to 60 s to appear when you only switch tabs; pull to refresh shows it right away.
    // static: pages loaded ahead of time by the menu (Link prefetch), kept 60 s too instead of 5 min,
    // so a prefetched page is never older than one you opened yourself.
    staleTimes: { dynamic: 60, static: 60 },
  },
};

export default nextConfig;

// Lets `next dev` reach Cloudflare bindings (like IMAGES) the same way the live Worker does.
import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
