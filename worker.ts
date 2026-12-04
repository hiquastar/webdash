// @map The Worker's entry (wrangler.jsonc "main"). Wraps the app OpenNext builds (.open-next/worker.js) and adds
// one thing: the nightly cron (wrangler.jsonc "triggers") that puts the public demo's data back (lib/demoReset.mjs).
// .open-next/worker.js only exists after `opennextjs-cloudflare build` and has no types: hence the ts-ignore.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- see above: before a build the file is missing, after it has no types
// @ts-ignore
import { default as handler } from "./.open-next/worker.js";
import { resetDemo } from "@/lib/demoReset.mjs";

export default {
  fetch: handler.fetch,
  async scheduled(_controller: ScheduledController, env: CloudflareEnv, ctx: ExecutionContext) {
    ctx.waitUntil(resetDemo(env.DB));
  },
} satisfies ExportedHandler<CloudflareEnv>;

// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- see above: before a build the file is missing, after it has no types
// @ts-ignore
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
