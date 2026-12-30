/**
 * Runs once when the server starts. On the deployed server (BOT_DISPATCHER=on,
 * set in docker-compose.yml) with TELEGRAM_BOT_TOKEN, it starts the official
 * bot's reminder dispatcher. Never on a local `next dev` / `next start`, so a
 * developer machine can't message real users.
 */
export async function register() {
  // Next's own form (`=== "nodejs"` around the import): the bundler drops the branch from the edge build at compile time.
  // An early `return` is not seen as dead code — Next 15.5.28+ then bundles the dispatcher (canvas, web-push) for the edge.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NODE_ENV !== "production" || process.env.BOT_DISPATCHER !== "on") return
    const { startBotDispatcher } = await import("@/lib/server/bot-dispatch")
    startBotDispatcher()
  }
}
