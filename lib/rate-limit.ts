import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv();
const RATE_LIMIT_PER_IP = 5;
const DAILY_RATE_LIMIT = 200;

const perIp = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(RATE_LIMIT_PER_IP, "1 m"),
  prefix: "ratelimit:ip",
});

const daily = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(DAILY_RATE_LIMIT, "1 d"),
  prefix: "ratelimit:daily",
});

async function check(limiter: Ratelimit, key: string) {
  const { success, reset, reason } = await limiter.limit(key);

  if (reason === "timeout") {
    throw new Error("Rate limiter timed out");
  }

  return {
    allowed: success,
    retryAfterSeconds: Math.max(0, Math.ceil((reset - Date.now()) / 1000)),
  };
}

export const checkIpLimit = (ip: string) => check(perIp, ip);
export const checkDailyLimit = () => check(daily, "global");
