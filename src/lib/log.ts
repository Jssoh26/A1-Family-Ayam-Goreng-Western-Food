// Structured server logging. Never pass passwords, tokens or API keys here.
// Swap console for an error-reporting service (e.g. Sentry) in production.
export function logError(event: string, err: unknown, context: Record<string, unknown> = {}) {
  const e = err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : { value: String(err) };
  console.error(JSON.stringify({ level: "error", event, ...context, error: e, at: new Date().toISOString() }));
}

export function logInfo(event: string, context: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ level: "info", event, ...context, at: new Date().toISOString() }));
}
