import "server-only";

interface RateWindowStore {
  buckets: Map<string, number[]>;
}

const globalForRateLimits = globalThis as typeof globalThis & {
  __finguardRateWindows?: RateWindowStore;
};

function getBuckets(): Map<string, number[]> {
  if (!globalForRateLimits.__finguardRateWindows) {
    globalForRateLimits.__finguardRateWindows = { buckets: new Map() };
  }
  return globalForRateLimits.__finguardRateWindows.buckets;
}

export function extractCallerRateKey(
  request: Request,
  verifiedUid?: string | null
): string {
  if (verifiedUid) {
    return `uid:${verifiedUid}`;
  }
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return forwarded ? `ip:${forwarded}` : "ip:anonymous";
}

/**
 * Enforces an in-memory sliding-window rate limit per route + caller key.
 */
export function enforceSlidingWindowRateLimit(params: {
  routeName: string;
  callerKey: string;
  maxRequests: number;
  windowMs?: number;
}): boolean {
  const { routeName, callerKey, maxRequests, windowMs = 60_000 } = params;
  const buckets = getBuckets();
  const compositeKey = `${routeName}:${callerKey}`;
  const now = Date.now();

  const existing = (buckets.get(compositeKey) ?? []).filter(
    (ts) => now - ts < windowMs
  );
  if (existing.length >= maxRequests) {
    buckets.set(compositeKey, existing);
    return false;
  }

  existing.push(now);
  buckets.set(compositeKey, existing);
  return true;
}

/**
 * Wraps an upstream AI call with a strict timeout so hung network sockets
 * never stall Cloud Run request workers indefinitely.
 */
export async function withRequestTimeout<T>(
  operation: Promise<T>,
  timeoutMs = 25_000
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`UPSTREAM_TIMEOUT_${timeoutMs}MS`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function classifyUpstreamGeminiError(err: unknown): {
  status: 429 | 503 | 502;
  kind: "rate_limited" | "unavailable_or_timeout" | "upstream_error";
  safeMessage: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const clean = raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]")
    .replace(/AQ\.[0-9A-Za-z._-]{20,}/g, "[REDACTED]")
    .slice(0, 140);

  if (/\b429\b|quota|rate\s*limit|resource_exhausted/i.test(clean)) {
    return {
      status: 429,
      kind: "rate_limited",
      safeMessage:
        "Gemini API quota or rate limit temporarily reached. Please retry shortly.",
    };
  }

  if (/\b503\b|\b504\b|UPSTREAM_TIMEOUT|unavailable|deadline/i.test(clean)) {
    return {
      status: 503,
      kind: "unavailable_or_timeout",
      safeMessage:
        "Gemini service is temporarily busy or timed out. Please retry shortly.",
    };
  }

  return {
    status: 502,
    kind: "upstream_error",
    safeMessage: clean || "Upstream Gemini API error.",
  };
}
