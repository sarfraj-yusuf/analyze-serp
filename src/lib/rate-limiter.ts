import { NextRequest } from 'next/server';
import {
  isIpBannedFast,
  logSecurityIncident,
  consumeDistributedRateLimitBucket,
} from '@/lib/db';
import { getTrustedClientIp } from '@/lib/client-ip';

export interface SuspiciousBotRecord {
  ip: string;
  callsLastMinute: number;
  peakCount: number;
  severity: 'high' | 'critical';
  details: string;
  detectedAt: string;
  lastSeenAt: string;
  isBanned: boolean;
  status: 'active_flood' | 'quarantined' | 'banned';
}

/**
 * High-Velocity Bot & Scraper Detection Engine
 * Tracks cross-endpoint tool call velocity and flags IPs making 50+ calls / 60 seconds
 */
class BotDetectionEngine {
  private ipCalls = new Map<
    string,
    {
      timestamps: number[];
      lastIncidentLoggedAt?: number;
      flaggedAt?: number;
      peakCount: number;
    }
  >();
  private windowMs = 60 * 1000; // 60 seconds rolling window
  private botThreshold = 50; // 50 requests in 60s
  private criticalThreshold = 100; // 100 requests in 60s
  private quarantineDurationMs = 5 * 60 * 1000; // 5 minutes quarantine penalty
  private lastCleanup: number = Date.now();
  private maxMapEntries: number = 5000;

  /**
   * Purges stale IP tracking records to prevent unbounded memory growth
   */
  private cleanup(now: number): void {
    this.lastCleanup = now;
    const windowStart = now - this.windowMs;
    const quarantineCutoff = now - this.quarantineDurationMs;

    for (const [ip, data] of this.ipCalls.entries()) {
      data.timestamps = data.timestamps.filter((t) => t > windowStart);
      const isQuarantined = data.flaggedAt ? data.flaggedAt > quarantineCutoff : false;
      if (data.timestamps.length === 0 && !isQuarantined) {
        this.ipCalls.delete(ip);
      }
    }

    // Hard ceiling safety cap: evict oldest entries if map exceeds capacity limit
    if (this.ipCalls.size > this.maxMapEntries) {
      const excess = this.ipCalls.size - this.maxMapEntries;
      const keysToDelete = Array.from(this.ipCalls.keys()).slice(0, excess);
      for (const k of keysToDelete) {
        this.ipCalls.delete(k);
      }
    }
  }

  /**
   * Record an incoming request from an IP across any tool or endpoint
   */
  public recordRequest(
    ip: string,
    endpoint?: string
  ): { isSuspiciousBot: boolean; callsInWindow: number; isQuarantined: boolean } {
    if (isIpBannedFast(ip)) {
      return { isSuspiciousBot: true, callsInWindow: 0, isQuarantined: true };
    }

    const now = Date.now();

    // Periodic prune of stale IPs or capacity overflow protection
    if (now - this.lastCleanup > 2 * 60 * 1000 || this.ipCalls.size > this.maxMapEntries) {
      this.cleanup(now);
    }

    const windowStart = now - this.windowMs;

    let data = this.ipCalls.get(ip);
    if (!data) {
      data = { timestamps: [], peakCount: 0 };
      this.ipCalls.set(ip, data);
    }

    // Filter to current 60s window
    data.timestamps = data.timestamps.filter((t) => t > windowStart);
    data.timestamps.push(now);

    const callsInWindow = data.timestamps.length;
    data.peakCount = Math.max(data.peakCount || 0, callsInWindow);

    const isBot = callsInWindow >= this.botThreshold;

    if (isBot) {
      if (!data.flaggedAt) {
        data.flaggedAt = now;
      }

      // Debounce security incident logging to MySQL (at most once every 2 minutes per IP)
      if (!data.lastIncidentLoggedAt || now - data.lastIncidentLoggedAt > 2 * 60 * 1000) {
        data.lastIncidentLoggedAt = now;
        const severity = callsInWindow >= this.criticalThreshold ? 'critical' : 'high';
        logSecurityIncident({
          incident_type: 'SUSPICIOUS_BOT_FLOOD',
          severity,
          ip_address: ip,
          target_endpoint: endpoint || null,
          details: `High-frequency bot scraping detected: ${callsInWindow} requests in 60s (Burst peak: ${data.peakCount})`,
        }).catch(() => {});
      }

      return {
        isSuspiciousBot: true,
        callsInWindow,
        isQuarantined: true,
      };
    }

    // Check if still in cool-down quarantine
    const isQuarantined = data.flaggedAt ? now - data.flaggedAt < this.quarantineDurationMs : false;

    return {
      isSuspiciousBot: false,
      callsInWindow,
      isQuarantined,
    };
  }

  /**
   * Return detected suspicious bots list for Admin Dashboard
   */
  public getSuspiciousBots(): SuspiciousBotRecord[] {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const results: SuspiciousBotRecord[] = [];

    for (const [ip, data] of this.ipCalls.entries()) {
      const activeTimestamps = data.timestamps.filter((t) => t > windowStart);
      const callsInWindow = activeTimestamps.length;
      const isBanned = isIpBannedFast(ip);

      const isRecentlyFlagged = data.flaggedAt && now - data.flaggedAt < 24 * 60 * 60 * 1000;
      if (callsInWindow >= this.botThreshold || isRecentlyFlagged) {
        const severity = (data.peakCount || callsInWindow) >= this.criticalThreshold ? 'critical' : 'high';
        const status: 'active_flood' | 'quarantined' | 'banned' = isBanned
          ? 'banned'
          : callsInWindow >= this.botThreshold
          ? 'active_flood'
          : 'quarantined';

        results.push({
          ip,
          callsLastMinute: callsInWindow,
          peakCount: data.peakCount || callsInWindow,
          severity,
          details: `Automated Tool Scraping Flood: ${data.peakCount || callsInWindow} calls/min peak`,
          detectedAt: new Date(data.flaggedAt || now).toISOString(),
          lastSeenAt: new Date(data.timestamps[data.timestamps.length - 1] || now).toISOString(),
          isBanned,
          status,
        });
      }
    }

    return results.sort((a, b) => b.callsLastMinute - a.callsLastMinute);
  }
}

export const botDetectionEngine = new BotDetectionEngine();
export const getDetectedSuspiciousBots = () => botDetectionEngine.getSuspiciousBots();

interface RateLimitRecord {
  timestamps: number[];
}

/**
 * In-memory sliding-window IP Rate Limiter
 */
class RateLimiter {
  private requests = new Map<string, RateLimitRecord>();
  private windowMs: number;
  private maxRequests: number;
  private cleanupIntervalMs: number;
  private lastCleanup: number = Date.now();
  private maxEntries: number = 5000;

  /**
   * @param windowMs Time window in milliseconds (e.g. 60,000 for 1 minute)
   * @param maxRequests Maximum allowed requests per IP per window
   */
  constructor(windowMs: number = 60000, maxRequests: number = 10) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.cleanupIntervalMs = windowMs * 2;
  }

  /**
   * Extract client IP address securely using canonical trusted IP resolver.
   */
  public getClientIp(req: NextRequest | Request): string {
    return getTrustedClientIp(req);
  }

  /**
   * Check if an IP address has exceeded the rate limit or is banned
   * @param ip Client IP address
   * @param endpoint Target endpoint string for logging
   * @param weight Number of units to consume (e.g. multi-URL batch size). Defaults to 1.
   */
  public check(
    ip: string,
    endpoint?: string,
    weight: number = 1
  ): {
    success: boolean;
    limit: number;
    remaining: number;
    resetMs: number;
    banned?: boolean;
    suspiciousBot?: boolean;
    callsInWindow?: number;
  } {
    const cost = Math.max(1, Math.floor(weight));

    // 1. Instant check for blacklisted IPs
    if (isIpBannedFast(ip)) {
      return {
        success: false,
        limit: 0,
        remaining: 0,
        resetMs: 86400000,
        banned: true,
      };
    }

    // 2. Cross-cutting Bot Detection check (50+ calls/min)
    const botCheck = botDetectionEngine.recordRequest(ip, endpoint);
    if (botCheck.isSuspiciousBot || botCheck.isQuarantined) {
      return {
        success: false,
        limit: this.maxRequests,
        remaining: 0,
        resetMs: 300000, // 5 min quarantine
        banned: false,
        suspiciousBot: true,
        callsInWindow: botCheck.callsInWindow,
      };
    }

    const now = Date.now();
    const windowStart = now - this.windowMs;

    // Periodic cleanup of stale IPs or capacity overflow protection
    if (now - this.lastCleanup > this.cleanupIntervalMs || this.requests.size > this.maxEntries) {
      this.cleanup(windowStart);
    }

    let record = this.requests.get(ip);
    if (!record) {
      record = { timestamps: [] };
      this.requests.set(ip, record);
    }

    // Filter out timestamps outside current window
    record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

    if (record.timestamps.length + cost > this.maxRequests) {
      const oldestInWindow = record.timestamps[0] || now;
      const resetMs = oldestInWindow + this.windowMs - now;

      // Log security incident asynchronously
      logSecurityIncident({
        incident_type: 'RATE_LIMIT_429',
        severity: 'medium',
        ip_address: ip,
        target_endpoint: endpoint || null,
        details: `Exceeded request limit (${this.maxRequests} units / ${Math.round(this.windowMs / 1000)}s, attempted ${cost})`,
      }).catch(() => {});

      return {
        success: false,
        limit: this.maxRequests,
        remaining: Math.max(0, this.maxRequests - record.timestamps.length),
        resetMs: Math.max(1000, resetMs),
      };
    }

    for (let i = 0; i < cost; i++) {
      record.timestamps.push(now);
    }
    const remaining = Math.max(0, this.maxRequests - record.timestamps.length);

    return {
      success: true,
      limit: this.maxRequests,
      remaining,
      resetMs: this.windowMs,
    };
  }

  /**
   * Purge IP records older than the active window and enforce capacity limit
   */
  private cleanup(windowStart: number): void {
    this.lastCleanup = Date.now();
    for (const [ip, record] of this.requests.entries()) {
      record.timestamps = record.timestamps.filter((ts) => ts > windowStart);
      if (record.timestamps.length === 0) {
        this.requests.delete(ip);
      }
    }

    // Hard ceiling safety cap: evict oldest entries if map exceeds capacity limit
    if (this.requests.size > this.maxEntries) {
      const excess = this.requests.size - this.maxEntries;
      const keysToDelete = Array.from(this.requests.keys()).slice(0, excess);
      for (const k of keysToDelete) {
        this.requests.delete(k);
      }
    }
  }

  /**
   * Distributed sliding/fixed bucket check backed by MySQL when configured, falling back to RAM.
   */
  public async checkDistributed(
    ip: string,
    endpoint?: string,
    weight: number = 1
  ): Promise<{
    success: boolean;
    limit: number;
    remaining: number;
    resetMs: number;
    banned?: boolean;
    suspiciousBot?: boolean;
    callsInWindow?: number;
  }> {
    const cost = Math.max(1, Math.floor(weight));

    if (isIpBannedFast(ip)) {
      return { success: false, limit: 0, remaining: 0, resetMs: 86400000, banned: true };
    }

    const botCheck = botDetectionEngine.recordRequest(ip, endpoint);
    if (botCheck.isSuspiciousBot || botCheck.isQuarantined) {
      return {
        success: false,
        limit: this.maxRequests,
        remaining: 0,
        resetMs: 300000,
        banned: false,
        suspiciousBot: true,
        callsInWindow: botCheck.callsInWindow,
      };
    }

    const bucketKey = `rl:${(endpoint || 'global').slice(0, 60)}:${ip.slice(0, 100)}`;
    const distResult = await consumeDistributedRateLimitBucket(bucketKey, this.maxRequests, this.windowMs, cost);
    if (distResult) {
      if (!distResult.success) {
        logSecurityIncident({
          incident_type: 'RATE_LIMIT_429',
          severity: 'medium',
          ip_address: ip,
          target_endpoint: endpoint || null,
          details: `Exceeded distributed limit (${this.maxRequests} units / ${Math.round(this.windowMs / 1000)}s, attempted ${cost})`,
        }).catch(() => {});
      }
      return distResult;
    }

    return this.check(ip, endpoint, weight);
  }
}

// 1. Audit Rate Limiter: max 15 URL scrapes per IP per 1 minute (weighted by batch size)
export const auditRateLimiter = new RateLimiter(60 * 1000, 15);

// 2. PageSpeed API Rate Limiter: max 6 requests per IP per 1 minute (safeguards upstream Google API quota)
export const pageSpeedRateLimiter = new RateLimiter(60 * 1000, 6);

// 3. Diagnostic Utilities Rate Limiter: max 20 requests per IP per 1 minute (contrast, redirect tracing)
export const diagnosticRateLimiter = new RateLimiter(60 * 1000, 20);

// 4. AI Generation Rate Limiter: max 10 requests per IP per 1 minute
export const aiRateLimiter = new RateLimiter(60 * 1000, 10);
