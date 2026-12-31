import mysql from 'mysql2/promise';
import crypto from 'crypto';
import { getLatestAvailableGeminiModel } from './gemini';

/**
 * Hostinger MySQL Connection Pool Configuration
 * Strictly capped to 10 connections to respect Hostinger shared hosting limits.
 * Global singleton pattern ensures zero connection pool multiplication across Next.js reloads.
 */
const globalForDb = globalThis as unknown as {
  analyzeSerpPool?: mysql.Pool | null;
  analyzeSerpTablesInitPromise?: Promise<void> | null;
  analyzeSerpTablesInitialized?: boolean;
};

let pool: mysql.Pool | null = globalForDb.analyzeSerpPool || null;
let isTablesInitialized: boolean = globalForDb.analyzeSerpTablesInitialized || false;
let tablesInitPromise: Promise<void> | null = globalForDb.analyzeSerpTablesInitPromise || null;

function getPool(): mysql.Pool | null {
  const rawHost = process.env.MYSQL_HOST;
  const user = process.env.MYSQL_USER;
  const password = process.env.MYSQL_PASSWORD;
  const database = process.env.MYSQL_DATABASE;
  const port = Number(process.env.MYSQL_PORT) || 3306;

  if (!rawHost || !user || !database) {
    // MySQL credentials not provided in environment, fallback gracefully
    return null;
  }

  // Force IPv4 127.0.0.1 if 'localhost' is passed to prevent 'user'@'::1' IPv6 Access Denied on Hostinger
  const host = rawHost === 'localhost' ? '127.0.0.1' : rawHost;

  // Explicit TLS / SSL transport encryption configuration
  // Activated when MYSQL_SSL is 'true'/'1' or MYSQL_SSL_MODE is configured
  let sslConfig: mysql.SslOptions | undefined = undefined;
  const isSslRequested =
    process.env.MYSQL_SSL === 'true' ||
    process.env.MYSQL_SSL === '1' ||
    process.env.MYSQL_SSL_MODE === 'REQUIRED';

  if (isSslRequested) {
    sslConfig = {
      rejectUnauthorized: process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== 'false',
      minVersion: 'TLSv1.2',
      ...(process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA } : {}),
    };
  }

  if (!pool) {
    pool = mysql.createPool({
      host,
      user,
      password,
      database,
      port,
      ssl: sslConfig,
      connectionLimit: 10, // Strict connection limit for Hostinger
      waitForConnections: true,
      queueLimit: 0,
      connectTimeout: 10000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 0,
      idleTimeout: 60000,
    });
    globalForDb.analyzeSerpPool = pool;
  }

  return pool;
}

// In-Memory Fallback Stores for local dev before Hostinger DB is connected
export interface LocalFeedbackItem {
  id: number;
  user_type: string;
  rating: number;
  category: string;
  message: string;
  email: string | null;
  ip_address: string;
  triage_status?: 'new' | 'reviewed' | 'resolved' | 'spam';
  admin_note?: string | null;
  triaged_at?: string | Date | null;
  created_at: string;
}

export interface DbAdminAuditLog {
  id: number;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  ip_address: string | null;
  created_at: string | Date;
}

export interface LocalActivityLog {
  id: number;
  session_id: string;
  ip_address: string;
  tool_name: string;
  target_url: string | null;
  used_at: string;
}

export interface DbUser {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  provider: string;
  provider_id: string;
  daily_ai_credits_used: number;
  daily_ai_credits_limit: number;
  daily_audit_credits_used?: number;
  daily_audit_credits_limit?: number;
  last_audit_reset?: string | Date;
  daily_serp_credits_used?: number;
  daily_serp_credits_limit?: number;
  last_serp_reset?: string | Date;
  role?: 'user' | 'pro' | 'admin';
  status?: 'active' | 'suspended';
  last_credit_reset: string | Date;
  created_at: string | Date;
}

export interface DbUserAudit {
  id: number;
  user_email: string;
  url: string;
  title: string | null;
  score: number | null;
  word_count: number | null;
  status: string;
  competitor_urls?: string | null;
  competitor_count?: number | null;
  target_keyword?: string | null;
  session_id?: string | null;
  created_at: string | Date;
}

export interface DbUserAiActivity {
  id: number;
  user_email: string;
  action_type: string;
  target_summary: string;
  result_summary: string;
  created_at: string | Date;
}

export interface DbAiTokenUsageLog {
  id: number;
  user_email: string;
  source: string;
  action_type: string;
  model_id: string;
  prompt_tokens: number;
  output_tokens: number;
  total_tokens: number;
  status: string;
  error_code: number | null;
  error_message: string | null;
  latency_ms: number;
  created_at: string | Date;
}

export interface AdminAiUserTokenSummary {
  user_email: string;
  requests: number;
  successCount: number;
  errorCount: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  creditsUsedToday: number;
  dailyLimit: number;
  lastModel: string;
  lastAction: string;
  lastUsedAt: string;
}

export interface AdminAiTokenUsageSummary {
  totals: {
    totalRequests: number;
    successRequests: number;
    failedRequests: number;
    rateLimitedRequests: number;
    totalPromptTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    last24hRequests: number;
    last24hTokens: number;
  };
  byUser: AdminAiUserTokenSummary[];
  byAction: Array<{
    action_type: string;
    source: string;
    requests: number;
    promptTokens: number;
    outputTokens: number;
    totalTokens: number;
  }>;
  byModel: Array<{
    model_id: string;
    requests: number;
    successCount: number;
    errorCount: number;
    totalTokens: number;
  }>;
  recentLogs: DbAiTokenUsageLog[];
  historicalAiActionsCount: number;
}

export interface DbUserAuditSnapshot {
  id: number;
  user_email: string;
  url: string;
  label: string;
  score: number;
  target_keyword: string | null;
  snapshot_json: string;
  created_at: string | Date;
}

const memoryFeedbackStore: LocalFeedbackItem[] = [];
const memoryActivityStore: LocalActivityLog[] = [];
const memoryUserStore = new Map<string, DbUser>();
const memorySerpCache = new Map<string, { payload: any; expiresAt: number }>();
const memoryGuestSerpQuota = new Map<string, { count: number; resetAt: number }>();
const memoryAuditHistory: DbUserAudit[] = [];
const memoryAiHistory: DbUserAiActivity[] = [];
const memoryAiTokenLogs: DbAiTokenUsageLog[] = [];
const memorySnapshotHistory: DbUserAuditSnapshot[] = [];
let localFeedbackIdCounter = 1;
let localActivityIdCounter = 1;
let localAuditIdCounter = 1;
let localAiIdCounter = 1;
let localTokenLogIdCounter = 1;
let localSnapshotIdCounter = 1;

/**
 * Ensures required DB tables exist on Hostinger MySQL
 */
export async function initDatabaseTables(): Promise<void> {
  if (isTablesInitialized || globalForDb.analyzeSerpTablesInitialized) {
    return;
  }
  if (tablesInitPromise) {
    return tablesInitPromise;
  }

  const db = getPool();
  if (!db) return;

  tablesInitPromise = (async () => {
    try {
      const connection = await db.getConnection();
      try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(255) PRIMARY KEY,
          name VARCHAR(255) NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          image VARCHAR(500) NULL,
          provider VARCHAR(50) NOT NULL,
          provider_id VARCHAR(255) NOT NULL,
          daily_ai_credits_used INT DEFAULT 0,
          daily_ai_credits_limit INT DEFAULT 5,
          daily_audit_credits_used INT DEFAULT 0,
          daily_audit_credits_limit INT DEFAULT 20,
          last_audit_reset TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          daily_serp_credits_used INT DEFAULT 0,
          daily_serp_credits_limit INT DEFAULT 5,
          last_serp_reset TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          role VARCHAR(20) DEFAULT 'user',
          status VARCHAR(20) DEFAULT 'active',
          last_credit_reset TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Safe non-destructive column additions for existing production tables
      try {
        const [roleCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'
        `)) as any;
        if (roleCol && roleCol[0] && Number(roleCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT 'user'`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] role check:', colErr);
      }

      try {
        const [statusCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'status'
        `)) as any;
        if (statusCol && statusCol[0] && Number(statusCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN status VARCHAR(20) DEFAULT 'active'`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] status check:', colErr);
      }

      try {
        const [auditUsedCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'daily_audit_credits_used'
        `)) as any;
        if (auditUsedCol && auditUsedCol[0] && Number(auditUsedCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN daily_audit_credits_used INT DEFAULT 0`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] daily_audit_credits_used check:', colErr);
      }

      try {
        const [auditLimitCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'daily_audit_credits_limit'
        `)) as any;
        if (auditLimitCol && auditLimitCol[0] && Number(auditLimitCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN daily_audit_credits_limit INT DEFAULT 20`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] daily_audit_credits_limit check:', colErr);
      }

      try {
        const [auditResetCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_audit_reset'
        `)) as any;
        if (auditResetCol && auditResetCol[0] && Number(auditResetCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN last_audit_reset TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] last_audit_reset check:', colErr);
      }

      try {
        const [serpUsedCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'daily_serp_credits_used'
        `)) as any;
        if (serpUsedCol && serpUsedCol[0] && Number(serpUsedCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN daily_serp_credits_used INT DEFAULT 0`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] daily_serp_credits_used check:', colErr);
      }

      try {
        const [serpLimitCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'daily_serp_credits_limit'
        `)) as any;
        if (serpLimitCol && serpLimitCol[0] && Number(serpLimitCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN daily_serp_credits_limit INT DEFAULT 5`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] daily_serp_credits_limit check:', colErr);
      }

      try {
        const [serpResetCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'last_serp_reset'
        `)) as any;
        if (serpResetCol && serpResetCol[0] && Number(serpResetCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE users ADD COLUMN last_serp_reset TIMESTAMP DEFAULT CURRENT_TIMESTAMP`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] last_serp_reset check:', colErr);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS user_feedback (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_type VARCHAR(50) DEFAULT 'Guest',
          rating INT NOT NULL,
          category VARCHAR(50) NOT NULL,
          message TEXT NOT NULL,
          email VARCHAR(255) NULL,
          ip_address VARCHAR(45) NULL,
          triage_status VARCHAR(24) NOT NULL DEFAULT 'new',
          admin_note TEXT NULL,
          triaged_at TIMESTAMP NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      try {
        const [triageCols] = (await connection.query(`
          SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_feedback'
            AND COLUMN_NAME IN ('triage_status', 'admin_note', 'triaged_at')
        `)) as any;
        const existingFeedbackCols = new Set((Array.isArray(triageCols) ? triageCols : []).map((r: any) => String(r.COLUMN_NAME)));
        if (!existingFeedbackCols.has('triage_status')) {
          await connection.query(`ALTER TABLE user_feedback ADD COLUMN triage_status VARCHAR(24) NOT NULL DEFAULT 'new' AFTER ip_address`);
        }
        if (!existingFeedbackCols.has('admin_note')) {
          await connection.query(`ALTER TABLE user_feedback ADD COLUMN admin_note TEXT NULL AFTER triage_status`);
        }
        if (!existingFeedbackCols.has('triaged_at')) {
          await connection.query(`ALTER TABLE user_feedback ADD COLUMN triaged_at TIMESTAMP NULL AFTER admin_note`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] user_feedback triage check:', colErr);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS admin_action_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          admin_email VARCHAR(255) NOT NULL,
          action VARCHAR(100) NOT NULL,
          target_type VARCHAR(64) NOT NULL,
          target_id VARCHAR(255) NOT NULL DEFAULT '',
          details TEXT NOT NULL,
          ip_address VARCHAR(64) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_admin_log_created (created_at),
          INDEX idx_admin_log_action (action)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS user_activity_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          session_id VARCHAR(64) NOT NULL,
          ip_address VARCHAR(45) NOT NULL,
          tool_name VARCHAR(100) NOT NULL,
          target_url VARCHAR(500) NULL,
          used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_session (session_id),
          INDEX idx_tool (tool_name),
          INDEX idx_ip (ip_address)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS user_audit_history (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_email VARCHAR(255) NOT NULL,
          url VARCHAR(500) NOT NULL,
          title VARCHAR(500) NULL,
          score INT NULL,
          word_count INT NULL,
          status VARCHAR(50) DEFAULT 'success',
          competitor_urls TEXT NULL,
          competitor_count INT DEFAULT 0,
          target_keyword VARCHAR(255) NULL,
          session_id VARCHAR(64) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_audit_email (user_email),
          INDEX idx_audit_created (created_at),
          INDEX idx_audit_session (session_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Safe non-destructive column additions for user_audit_history
      try {
        const [compUrlsCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_audit_history' AND COLUMN_NAME = 'competitor_urls'
        `)) as any;
        if (compUrlsCol && compUrlsCol[0] && Number(compUrlsCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE user_audit_history ADD COLUMN competitor_urls TEXT NULL`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] competitor_urls check:', colErr);
      }

      try {
        const [compCountCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_audit_history' AND COLUMN_NAME = 'competitor_count'
        `)) as any;
        if (compCountCol && compCountCol[0] && Number(compCountCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE user_audit_history ADD COLUMN competitor_count INT DEFAULT 0`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] competitor_count check:', colErr);
      }

      try {
        const [targetKwCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_audit_history' AND COLUMN_NAME = 'target_keyword'
        `)) as any;
        if (targetKwCol && targetKwCol[0] && Number(targetKwCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE user_audit_history ADD COLUMN target_keyword VARCHAR(255) NULL`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] target_keyword check:', colErr);
      }

      try {
        const [sessIdCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_audit_history' AND COLUMN_NAME = 'session_id'
        `)) as any;
        if (sessIdCol && sessIdCol[0] && Number(sessIdCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE user_audit_history ADD COLUMN session_id VARCHAR(64) NULL`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] session_id check:', colErr);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS user_ai_history (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_email VARCHAR(255) NOT NULL,
          action_type VARCHAR(50) NOT NULL,
          target_summary VARCHAR(500) NOT NULL,
          result_summary TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_ai_email (user_email),
          INDEX idx_ai_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS ai_token_usage_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_email VARCHAR(255) NOT NULL,
          source VARCHAR(64) NOT NULL,
          action_type VARCHAR(64) NOT NULL,
          model_id VARCHAR(100) NOT NULL,
          prompt_tokens INT NOT NULL DEFAULT 0,
          output_tokens INT NOT NULL DEFAULT 0,
          total_tokens INT NOT NULL DEFAULT 0,
          status VARCHAR(32) NOT NULL DEFAULT 'success',
          error_code INT NULL,
          error_message VARCHAR(500) NULL,
          latency_ms INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_token_email (user_email),
          INDEX idx_token_created (created_at),
          INDEX idx_token_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS user_audit_snapshots (
          id INT AUTO_INCREMENT PRIMARY KEY,
          user_email VARCHAR(255) NOT NULL,
          url VARCHAR(500) NOT NULL,
          label VARCHAR(255) NOT NULL,
          score INT NOT NULL,
          target_keyword VARCHAR(255) NULL,
          snapshot_json MEDIUMTEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_snap_email (user_email),
          INDEX idx_snap_url (url),
          INDEX idx_snap_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS security_incident_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          incident_type VARCHAR(50) NOT NULL,
          severity VARCHAR(20) NOT NULL,
          ip_address VARCHAR(45) NOT NULL,
          target_endpoint VARCHAR(255) NULL,
          details TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_incident_ip (ip_address),
          INDEX idx_incident_type (incident_type),
          INDEX idx_incident_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS ip_blacklist (
          id INT AUTO_INCREMENT PRIMARY KEY,
          ip_address VARCHAR(45) UNIQUE NOT NULL,
          reason VARCHAR(255) NOT NULL,
          banned_by VARCHAR(100) DEFAULT 'admin',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_banned_ip (ip_address)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS site_configurations (
          config_key VARCHAR(100) PRIMARY KEY,
          config_value TEXT NOT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS waitlist (
          id INT AUTO_INCREMENT PRIMARY KEY,
          email VARCHAR(255) NOT NULL UNIQUE,
          source VARCHAR(50) NOT NULL DEFAULT 'unknown',
          status VARCHAR(24) NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      try {
        const [waitlistStatusCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'waitlist' AND COLUMN_NAME = 'status'
        `)) as any;
        if (waitlistStatusCol && waitlistStatusCol[0] && Number(waitlistStatusCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE waitlist ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'pending' AFTER source`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] waitlist status check:', colErr);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS blog_posts (
          id INT AUTO_INCREMENT PRIMARY KEY,
          slug VARCHAR(191) NOT NULL UNIQUE,
          title VARCHAR(255) NOT NULL,
          seo_title VARCHAR(255) NULL,
          focus_keyword VARCHAR(180) NULL,
          description VARCHAR(500) NOT NULL DEFAULT '',
          content_mdx LONGTEXT NOT NULL,
          category VARCHAR(100) NOT NULL DEFAULT 'General SEO',
          tags TEXT NOT NULL,
          image VARCHAR(500) NOT NULL DEFAULT '/og-image.jpg',
          image_alt VARCHAR(300) NOT NULL DEFAULT '',
          author VARCHAR(120) NOT NULL DEFAULT 'Sarfraj Yusuf',
          author_role VARCHAR(150) NOT NULL DEFAULT 'Founder & Senior SEO Strategist',
          status VARCHAR(20) NOT NULL DEFAULT 'draft',
          featured TINYINT(1) NOT NULL DEFAULT 0,
          published_at DATETIME NULL,
          scheduled_at DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_blog_status_pub (status, published_at, scheduled_at),
          INDEX idx_blog_category (category)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      try {
        const [blogCols] = (await connection.query(`
          SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blog_posts'
            AND COLUMN_NAME IN ('scheduled_at', 'focus_keyword')
        `)) as any;
        const existingBlogCols = new Set((Array.isArray(blogCols) ? blogCols : []).map((r: any) => String(r.COLUMN_NAME)));
        if (!existingBlogCols.has('scheduled_at')) {
          await connection.query(`ALTER TABLE blog_posts ADD COLUMN scheduled_at DATETIME NULL AFTER published_at`);
        }
        if (!existingBlogCols.has('focus_keyword')) {
          await connection.query(`ALTER TABLE blog_posts ADD COLUMN focus_keyword VARCHAR(180) NULL AFTER seo_title`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] blog_posts column check:', colErr);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS blog_media (
          id INT AUTO_INCREMENT PRIMARY KEY,
          filename VARCHAR(255) NOT NULL UNIQUE,
          url VARCHAR(500) NOT NULL,
          alt_text VARCHAR(300) NOT NULL DEFAULT '',
          caption VARCHAR(500) NOT NULL DEFAULT '',
          description TEXT NOT NULL,
          mime_type VARCHAR(100) NOT NULL DEFAULT 'image/webp',
          size_bytes INT NOT NULL DEFAULT 0,
          data LONGBLOB NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_media_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS blog_post_stats (
          slug VARCHAR(191) PRIMARY KEY,
          views_count INT NOT NULL DEFAULT 0,
          unique_visitors INT NOT NULL DEFAULT 0,
          reads_completed INT NOT NULL DEFAULT 0,
          helpful_yes INT NOT NULL DEFAULT 0,
          helpful_no INT NOT NULL DEFAULT 0,
          last_viewed_at TIMESTAMP NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS blog_analytics_daily (
          slug VARCHAR(191) NOT NULL,
          stat_date DATE NOT NULL,
          views_count INT NOT NULL DEFAULT 0,
          unique_visitors INT NOT NULL DEFAULT 0,
          reads_completed INT NOT NULL DEFAULT 0,
          PRIMARY KEY (slug, stat_date),
          INDEX idx_blog_daily_date (stat_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      try {
        const [dataCol] = (await connection.query(`
          SELECT COUNT(*) as cnt FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'blog_media' AND COLUMN_NAME = 'data'
        `)) as any;
        if (dataCol && dataCol[0] && Number(dataCol[0].cnt) === 0) {
          await connection.query(`ALTER TABLE blog_media ADD COLUMN data LONGBLOB NULL AFTER size_bytes`);
        }
      } catch (colErr) {
        console.error('[DB Migration Error] blog_media data check:', colErr);
      }

      await connection.query(`
        CREATE TABLE IF NOT EXISTS rate_limit_buckets (
          bucket_key VARCHAR(191) PRIMARY KEY,
          hits INT NOT NULL DEFAULT 0,
          window_reset_at BIGINT NOT NULL DEFAULT 0,
          cooldown_until BIGINT NOT NULL DEFAULT 0,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS url_audit_cache (
          url_hash VARCHAR(64) PRIMARY KEY,
          normalized_url VARCHAR(768) NOT NULL,
          audit_json LONGTEXT NOT NULL,
          body_text LONGTEXT NULL,
          expires_at BIGINT NOT NULL,
          INDEX idx_url_cache_expires (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS serp_query_cache (
          query_hash VARCHAR(64) PRIMARY KEY,
          normalized_query VARCHAR(255) NOT NULL,
          country_code VARCHAR(10) NOT NULL DEFAULT 'us',
          provider VARCHAR(32) NOT NULL,
          result_json LONGTEXT NOT NULL,
          expires_at BIGINT NOT NULL,
          INDEX idx_serp_cache_expires (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS domain_authority_cache (
          host_key VARCHAR(255) PRIMARY KEY,
          result_json LONGTEXT NOT NULL,
          expires_at BIGINT NOT NULL,
          INDEX idx_domain_auth_expires (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS crawl_jobs (
          id VARCHAR(64) PRIMARY KEY,
          user_email VARCHAR(255) NULL,
          seed_url VARCHAR(768) NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'completed',
          pages_crawled INT NOT NULL DEFAULT 0,
          orphans_count INT NOT NULL DEFAULT 0,
          broken_count INT NOT NULL DEFAULT 0,
          duplicates_count INT NOT NULL DEFAULT 0,
          summary_json LONGTEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_crawl_user (user_email),
          INDEX idx_crawl_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS user_gsc_tokens (
          user_email VARCHAR(255) PRIMARY KEY,
          encrypted_refresh_token TEXT NOT NULL,
          encrypted_access_token TEXT NULL,
          expires_at BIGINT NOT NULL DEFAULT 0,
          scope TEXT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
    } finally {
      connection.release();
    }
    isTablesInitialized = true;
    globalForDb.analyzeSerpTablesInitialized = true;
  } catch (error) {
    console.error('[DB Init Warning] Failed to initialize MySQL tables:', error);
    tablesInitPromise = null;
    globalForDb.analyzeSerpTablesInitPromise = null;
  }
})();

  globalForDb.analyzeSerpTablesInitPromise = tablesInitPromise;
  return tablesInitPromise;
}

/**
 * Inserts user feedback into DB (or memory fallback)
 */
export async function saveUserFeedback(data: {
  user_type?: string;
  rating: number;
  category: string;
  message: string;
  email?: string | null;
  ip_address: string;
}): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO user_feedback (user_type, rating, category, message, email, ip_address) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            data.user_type || 'Guest',
            data.rating,
            data.category,
            data.message,
            data.email || null,
            data.ip_address,
          ]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to save feedback to MySQL, using fallback:', error);
    }
  }

  // Fallback memory insertion
  memoryFeedbackStore.unshift({
    id: localFeedbackIdCounter++,
    user_type: data.user_type || 'Guest',
    rating: data.rating,
    category: data.category,
    message: data.message,
    email: data.email || null,
    ip_address: data.ip_address,
    triage_status: 'new',
    admin_note: null,
    triaged_at: null,
    created_at: new Date().toISOString(),
  });
  return true;
}

/**
 * Logs tool usage activity into DB (or memory fallback)
 */
export async function saveActivityLog(data: {
  session_id: string;
  ip_address: string;
  tool_name: string;
  target_url?: string | null;
}): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO user_activity_logs (session_id, ip_address, tool_name, target_url) VALUES (?, ?, ?, ?)`,
          [data.session_id, data.ip_address, data.tool_name, data.target_url || null]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to save activity log to MySQL, using fallback:', error);
    }
  }

  // Fallback memory insertion
  memoryActivityStore.unshift({
    id: localActivityIdCounter++,
    session_id: data.session_id,
    ip_address: data.ip_address,
    tool_name: data.tool_name,
    target_url: data.target_url || null,
    used_at: new Date().toISOString(),
  });
  return true;
}

/**
 * Fetches all feedback entries for Admin Panel
 */
export async function getAllFeedback(): Promise<LocalFeedbackItem[]> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT id, user_type, rating, category, message, email, ip_address, COALESCE(triage_status, 'new') AS triage_status, admin_note, triaged_at, created_at FROM user_feedback ORDER BY created_at DESC LIMIT 200`
        )) as any;
        return (Array.isArray(rows) ? rows : []).map((r: any) => ({
          ...r,
          triage_status: ['new', 'reviewed', 'resolved', 'spam'].includes(r.triage_status) ? r.triage_status : 'new',
          admin_note: r.admin_note ?? null,
          triaged_at: r.triaged_at ?? null,
        })) as LocalFeedbackItem[];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch feedback from MySQL:', error);
    }
  }

  return memoryFeedbackStore;
}

/**
 * Updates triage status and optional internal note on a feedback/contact item.
 */
export async function updateFeedbackTriage(
  id: number,
  updates: { triage_status?: 'new' | 'reviewed' | 'resolved' | 'spam'; admin_note?: string | null }
): Promise<LocalFeedbackItem | null> {
  const numericId = Math.floor(Number(id));
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const validStatuses = ['new', 'reviewed', 'resolved', 'spam'] as const;
  const nextStatus = updates.triage_status && validStatuses.includes(updates.triage_status) ? updates.triage_status : undefined;
  const nextNote = updates.admin_note !== undefined ? (updates.admin_note ? String(updates.admin_note).trim().slice(0, 1000) : null) : undefined;
  const nowIso = new Date().toISOString();

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const setClauses: string[] = ['triaged_at = NOW()'];
        const values: any[] = [];
        if (nextStatus !== undefined) {
          setClauses.push('triage_status = ?');
          values.push(nextStatus);
        }
        if (nextNote !== undefined) {
          setClauses.push('admin_note = ?');
          values.push(nextNote);
        }
        values.push(numericId);
        await connection.execute(
          `UPDATE user_feedback SET ${setClauses.join(', ')} WHERE id = ?`,
          values
        );
        const [rows] = (await connection.execute(
          `SELECT id, user_type, rating, category, message, email, ip_address, COALESCE(triage_status, 'new') AS triage_status, admin_note, triaged_at, created_at FROM user_feedback WHERE id = ? LIMIT 1`,
          [numericId]
        )) as any;
        return rows?.[0] || null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to update feedback triage:', error);
      return null;
    }
  }

  const item = memoryFeedbackStore.find((f) => f.id === numericId);
  if (!item) return null;
  if (nextStatus !== undefined) item.triage_status = nextStatus;
  if (nextNote !== undefined) item.admin_note = nextNote;
  item.triaged_at = nowIso;
  return item;
}

/**
 * Deletes a feedback/contact inquiry entry (for spam/cleanup).
 */
export async function deleteFeedbackEntry(id: number): Promise<boolean> {
  const numericId = Math.floor(Number(id));
  if (!Number.isInteger(numericId) || numericId <= 0) return false;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [res] = (await connection.execute(`DELETE FROM user_feedback WHERE id = ?`, [numericId])) as any;
        return Number(res?.affectedRows || 0) > 0;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to delete feedback entry:', error);
      return false;
    }
  }

  const idx = memoryFeedbackStore.findIndex((f) => f.id === numericId);
  if (idx === -1) return false;
  memoryFeedbackStore.splice(idx, 1);
  return true;
}

const memoryAdminActionLogs: DbAdminAuditLog[] = [];
let localAdminActionLogCounter = 1;

/**
 * Records an immutable audit trail entry whenever an administrator performs a mutation.
 */
export async function logAdminAction(entry: {
  admin_email: string;
  action: string;
  target_type: string;
  target_id?: string;
  details: string;
  ip_address?: string | null;
}): Promise<void> {
  const safeEmail = (entry.admin_email || 'admin').slice(0, 255);
  const safeAction = (entry.action || 'UNKNOWN').slice(0, 100);
  const safeType = (entry.target_type || 'system').slice(0, 64);
  const safeId = String(entry.target_id || '').slice(0, 255);
  const safeDetails = String(entry.details || '').slice(0, 2000);
  const safeIp = entry.ip_address ? String(entry.ip_address).slice(0, 64) : null;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO admin_action_logs (admin_email, action, target_type, target_id, details, ip_address)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [safeEmail, safeAction, safeType, safeId, safeDetails, safeIp]
        );
        return;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to write admin_action_logs:', error);
    }
  }

  memoryAdminActionLogs.unshift({
    id: localAdminActionLogCounter++,
    admin_email: safeEmail,
    action: safeAction,
    target_type: safeType,
    target_id: safeId,
    details: safeDetails,
    ip_address: safeIp,
    created_at: new Date().toISOString(),
  });
  if (memoryAdminActionLogs.length > 500) {
    memoryAdminActionLogs.length = 500;
  }
}

/**
 * Retrieves recent administrative audit logs for the Admin Console.
 */
export async function getAdminActionLogs(limit: number = 200): Promise<DbAdminAuditLog[]> {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 200)));
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT id, admin_email, action, target_type, target_id, details, ip_address, created_at FROM admin_action_logs ORDER BY created_at DESC LIMIT ${safeLimit}`
        )) as any;
        return (Array.isArray(rows) ? rows : []) as DbAdminAuditLog[];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch admin_action_logs:', error);
    }
  }

  return memoryAdminActionLogs.slice(0, safeLimit);
}

/**
 * Fetches activity logs for Admin Panel
 */
export async function getActivityLogs(): Promise<LocalActivityLog[]> {
  const db = getPool();

  if (db) {
    try {
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.query(`SELECT * FROM user_activity_logs ORDER BY used_at DESC LIMIT 500`);
        return rows as LocalActivityLog[];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch activity logs from MySQL:', error);
    }
  }

  return memoryActivityStore;
}

/**
 * Upserts user upon login (inserts if new, updates provider/image/name if existing)
 */
export async function upsertUser(user: {
  id: string;
  name?: string | null;
  email: string;
  image?: string | null;
  provider: string;
  provider_id: string;
}): Promise<DbUser> {
  const normalizedEmail = user.email.trim().toLowerCase();
  const siteConfig = await getSiteConfigurations();
  const defaultDailyLimit = siteConfig?.credits?.freeUserDailyCredits || 5;
  const proAiLimit = Math.max(50, siteConfig?.credits?.proUserDailyCredits || 50);
  const defaultSerpLimit = siteConfig?.credits?.freeUserDailySerpCredits ?? 5;
  const proSerpLimit = Math.max(20, siteConfig?.credits?.proUserDailySerpCredits ?? 50);
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        // Check if email was pre-approved for Pro via the admin Waitlist tab
        const [wlRows] = (await connection.execute(
          `SELECT status FROM waitlist WHERE LOWER(email) = ? LIMIT 1`,
          [normalizedEmail]
        )) as any;
        const isPreApprovedPro = Boolean(wlRows?.[0]?.status === 'pro_granted');
        const initialRole = isPreApprovedPro ? 'pro' : 'user';
        const initialAiLimit = isPreApprovedPro ? proAiLimit : defaultDailyLimit;
        const initialAuditLimit = isPreApprovedPro ? 200 : 20;
        const initialSerpLimit = isPreApprovedPro ? proSerpLimit : defaultSerpLimit;

        await connection.execute(
          `INSERT INTO users (id, name, email, image, provider, provider_id, role, daily_ai_credits_used, daily_ai_credits_limit, daily_audit_credits_used, daily_audit_credits_limit, daily_serp_credits_used, daily_serp_credits_limit, last_credit_reset, last_audit_reset, last_serp_reset)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, 0, ?, NOW(), NOW(), NOW())
           ON DUPLICATE KEY UPDATE
             name = COALESCE(VALUES(name), name),
             image = COALESCE(VALUES(image), image),
             provider = VALUES(provider),
             provider_id = VALUES(provider_id),
             role = IF(role = 'user' AND VALUES(role) = 'pro', 'pro', role),
             daily_ai_credits_limit = IF(role = 'user' AND VALUES(role) = 'pro', GREATEST(daily_ai_credits_limit, VALUES(daily_ai_credits_limit)), daily_ai_credits_limit),
             daily_audit_credits_limit = IF(role = 'user' AND VALUES(role) = 'pro', GREATEST(daily_audit_credits_limit, VALUES(daily_audit_credits_limit)), daily_audit_credits_limit),
             daily_serp_credits_limit = IF(role = 'user' AND VALUES(role) = 'pro', GREATEST(daily_serp_credits_limit, VALUES(daily_serp_credits_limit)), daily_serp_credits_limit)`,
          [user.id, user.name || null, user.email, user.image || null, user.provider, user.provider_id, initialRole, initialAiLimit, initialAuditLimit, initialSerpLimit]
        );

        const [rows] = await connection.execute(
          `SELECT * FROM users WHERE email = ? LIMIT 1`,
          [user.email]
        );
        const users = rows as DbUser[];
        if (users.length > 0) {
          return users[0];
        }
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to upsert user in MySQL, using fallback:', error);
    }
  }

  // Memory fallback for local dev
  const preApprovedPro = memoryWaitlistStore.some(
    (item) => item.email.toLowerCase() === normalizedEmail && item.status === 'pro_granted'
  );
  const existing = memoryUserStore.get(user.email);
  if (existing) {
    existing.name = user.name || existing.name;
    existing.image = user.image || existing.image;
    existing.provider = user.provider;
    existing.provider_id = user.provider_id;
    if (preApprovedPro && existing.role === 'user') {
      existing.role = 'pro';
      existing.daily_ai_credits_limit = Math.max(proAiLimit, existing.daily_ai_credits_limit || proAiLimit);
      existing.daily_audit_credits_limit = Math.max(200, existing.daily_audit_credits_limit || 200);
      existing.daily_serp_credits_limit = Math.max(proSerpLimit, existing.daily_serp_credits_limit || proSerpLimit);
    }
    return existing;
  }

  const newUser: DbUser = {
    id: user.id,
    name: user.name || null,
    email: user.email,
    image: user.image || null,
    provider: user.provider,
    provider_id: user.provider_id,
    daily_ai_credits_used: 0,
    daily_ai_credits_limit: preApprovedPro ? proAiLimit : defaultDailyLimit,
    daily_audit_credits_used: 0,
    daily_audit_credits_limit: preApprovedPro ? 200 : 20,
    last_audit_reset: new Date(),
    daily_serp_credits_used: 0,
    daily_serp_credits_limit: preApprovedPro ? proSerpLimit : defaultSerpLimit,
    last_serp_reset: new Date(),
    role: preApprovedPro ? 'pro' : 'user',
    status: 'active',
    last_credit_reset: new Date(),
    created_at: new Date(),
  };
  memoryUserStore.set(user.email, newUser);
  return newUser;
}

/**
 * Fetches user from DB by email
 */
export async function getUserByEmail(email: string): Promise<DbUser | null> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(
          `SELECT * FROM users WHERE email = ? LIMIT 1`,
          [email]
        );
        const users = rows as DbUser[];
        if (users.length > 0) {
          return users[0];
        }
        return null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch user by email from MySQL:', error);
    }
  }

  return memoryUserStore.get(email) || null;
}

/**
 * Updates user credit count and optional reset timestamp
 */
export async function updateUserCredits(
  email: string,
  creditsUsed: number,
  lastReset?: Date
): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        if (lastReset) {
          await connection.execute(
            `UPDATE users SET daily_ai_credits_used = ?, last_credit_reset = ? WHERE email = ?`,
            [creditsUsed, lastReset, email]
          );
        } else {
          await connection.execute(
            `UPDATE users SET daily_ai_credits_used = ? WHERE email = ?`,
            [creditsUsed, email]
          );
        }
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to update user credits in MySQL:', error);
    }
  }

  const user = memoryUserStore.get(email);
  if (user) {
    user.daily_ai_credits_used = creditsUsed;
    if (lastReset) {
      user.last_credit_reset = lastReset;
    }
    return true;
  }
  return false;
}

/**
 * Updates user audit quota count and optional reset timestamp
 */
export async function updateUserAuditCredits(
  email: string,
  creditsUsed: number,
  lastReset?: Date
): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        if (lastReset) {
          await connection.execute(
            `UPDATE users SET daily_audit_credits_used = ?, last_audit_reset = ? WHERE email = ?`,
            [creditsUsed, lastReset, email]
          );
        } else {
          await connection.execute(
            `UPDATE users SET daily_audit_credits_used = ? WHERE email = ?`,
            [creditsUsed, email]
          );
        }
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to update user audit credits in MySQL:', error);
    }
  }

  const user = memoryUserStore.get(email);
  if (user) {
    user.daily_audit_credits_used = creditsUsed;
    if (lastReset) {
      user.last_audit_reset = lastReset;
    }
    return true;
  }
  return false;
}

/**
 * Atomically reserves 1 AI credit at the database level to prevent race conditions.
 */
export async function atomicReserveUserAiCredit(email: string): Promise<{
  success: boolean;
  remainingCredits: number;
  limit: number;
  error?: string;
}> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        // 1. Auto-reset credits if 24 hours have elapsed
        await connection.execute(
          `UPDATE users
           SET daily_ai_credits_used = 0, last_credit_reset = NOW()
           WHERE email = ?
             AND (last_credit_reset IS NULL OR last_credit_reset < DATE_SUB(NOW(), INTERVAL 1 DAY))`,
          [email]
        );

        // 2. Atomic conditional increment: ensures daily_ai_credits_used < limit
        const [updateResult] = (await connection.execute(
          `UPDATE users
           SET daily_ai_credits_used = daily_ai_credits_used + 1
           WHERE email = ?
             AND status = 'active'
             AND daily_ai_credits_used < daily_ai_credits_limit`,
          [email]
        )) as any;

        if (updateResult && updateResult.affectedRows > 0) {
          const [rows] = (await connection.execute(
            `SELECT daily_ai_credits_used, daily_ai_credits_limit FROM users WHERE email = ? LIMIT 1`,
            [email]
          )) as any;
          const user = rows?.[0];
          const limit = user ? Number(user.daily_ai_credits_limit) : 5;
          const used = user ? Number(user.daily_ai_credits_used) : 1;
          return {
            success: true,
            remainingCredits: Math.max(0, limit - used),
            limit,
          };
        }

        // Reservation failed: diagnose reason
        const [userRows] = (await connection.execute(
          `SELECT status, daily_ai_credits_used, daily_ai_credits_limit FROM users WHERE email = ? LIMIT 1`,
          [email]
        )) as any;
        const user = userRows?.[0];
        if (!user) {
          return {
            success: false,
            remainingCredits: 0,
            limit: 0,
            error: 'User account not found.',
          };
        }
        if (user.status === 'suspended') {
          return {
            success: false,
            remainingCredits: 0,
            limit: Number(user.daily_ai_credits_limit),
            error: 'Your account has been suspended by an administrator. Please contact support.',
          };
        }

        const limit = Number(user.daily_ai_credits_limit);
        const used = Number(user.daily_ai_credits_used);
        return {
          success: false,
          remainingCredits: Math.max(0, limit - used),
          limit,
          error: `Daily free AI limit reached (${used}/${limit} credits used). Resets in 24 hours.`,
        };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to atomicReserveUserAiCredit in MySQL:', error);
    }
  }

  // In-memory fallback
  const user = memoryUserStore.get(email);
  if (!user) {
    return { success: false, remainingCredits: 0, limit: 0, error: 'User not found' };
  }
  if (user.status === 'suspended') {
    return { success: false, remainingCredits: 0, limit: user.daily_ai_credits_limit, error: 'Account suspended' };
  }

  const now = Date.now();
  const lastReset = new Date(user.last_credit_reset).getTime();
  if (now - lastReset >= 24 * 60 * 60 * 1000) {
    user.daily_ai_credits_used = 0;
    user.last_credit_reset = new Date();
  }

  if (user.daily_ai_credits_used < user.daily_ai_credits_limit) {
    user.daily_ai_credits_used += 1;
    return {
      success: true,
      remainingCredits: Math.max(0, user.daily_ai_credits_limit - user.daily_ai_credits_used),
      limit: user.daily_ai_credits_limit,
    };
  }

  return {
    success: false,
    remainingCredits: 0,
    limit: user.daily_ai_credits_limit,
    error: `Daily free AI limit reached (${user.daily_ai_credits_limit} credits used).`,
  };
}

/**
 * Atomically refunds 1 AI credit if Gemini API fails
 */
export async function atomicRefundUserAiCredit(email: string): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `UPDATE users
           SET daily_ai_credits_used = GREATEST(0, daily_ai_credits_used - 1)
           WHERE email = ?`,
          [email]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to atomicRefundUserAiCredit in MySQL:', error);
    }
  }

  const user = memoryUserStore.get(email);
  if (user) {
    user.daily_ai_credits_used = Math.max(0, user.daily_ai_credits_used - 1);
    return true;
  }
  return false;
}

/**
 * Atomically reserves audit quota at the database level to prevent concurrent batch race conditions.
 */
export async function atomicReserveUserAuditCredits(
  email: string,
  count: number
): Promise<{
  success: boolean;
  remainingCredits: number;
  limit: number;
  error?: string;
}> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        // 1. Auto-reset audit credits if 24 hours have elapsed
        await connection.execute(
          `UPDATE users
           SET daily_audit_credits_used = 0, last_audit_reset = NOW()
           WHERE email = ?
             AND (last_audit_reset IS NULL OR last_audit_reset < DATE_SUB(NOW(), INTERVAL 1 DAY))`,
          [email]
        );

        // 2. Atomic conditional increment
        const [updateResult] = (await connection.execute(
          `UPDATE users
           SET daily_audit_credits_used = daily_audit_credits_used + ?
           WHERE email = ?
             AND status = 'active'
             AND (
               role IN ('admin', 'pro')
               OR (daily_audit_credits_used + ?) <= daily_audit_credits_limit
             )`,
          [count, email, count]
        )) as any;

        if (updateResult && updateResult.affectedRows > 0) {
          const [rows] = (await connection.execute(
            `SELECT daily_audit_credits_used, daily_audit_credits_limit, role FROM users WHERE email = ? LIMIT 1`,
            [email]
          )) as any;
          const user = rows?.[0];
          const isUnlimited = user?.role === 'admin' || user?.role === 'pro';
          const limit = isUnlimited ? 9999 : (user ? Number(user.daily_audit_credits_limit || 20) : 20);
          const used = user ? Number(user.daily_audit_credits_used || 0) : count;
          return {
            success: true,
            remainingCredits: isUnlimited ? 9999 : Math.max(0, limit - used),
            limit,
          };
        }

        // Reservation failed: diagnose reason
        const [userRows] = (await connection.execute(
          `SELECT status, daily_audit_credits_used, daily_audit_credits_limit, role FROM users WHERE email = ? LIMIT 1`,
          [email]
        )) as any;
        const user = userRows?.[0];
        if (!user) {
          return {
            success: false,
            remainingCredits: 0,
            limit: 0,
            error: 'User account not found.',
          };
        }
        if (user.status === 'suspended') {
          return {
            success: false,
            remainingCredits: 0,
            limit: Number(user.daily_audit_credits_limit || 20),
            error: 'Your account has been suspended by an administrator. Please contact support.',
          };
        }

        const limit = Number(user.daily_audit_credits_limit || 20);
        const used = Number(user.daily_audit_credits_used || 0);
        return {
          success: false,
          remainingCredits: Math.max(0, limit - used),
          limit,
          error: `Daily audit quota limit reached (${used}/${limit} audits used).`,
        };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to atomicReserveUserAuditCredits in MySQL:', error);
    }
  }

  // In-memory fallback
  const user = memoryUserStore.get(email);
  if (!user) {
    return { success: false, remainingCredits: 0, limit: 0, error: 'User not found' };
  }
  if (user.status === 'suspended') {
    return { success: false, remainingCredits: 0, limit: user.daily_audit_credits_limit || 20, error: 'Account suspended' };
  }

  const role = user.role || 'user';
  if (role === 'admin' || role === 'pro') {
    user.daily_audit_credits_used = (user.daily_audit_credits_used || 0) + count;
    return { success: true, remainingCredits: 9999, limit: 9999 };
  }

  const now = Date.now();
  const lastReset = user.last_audit_reset ? new Date(user.last_audit_reset).getTime() : 0;
  if (!lastReset || now - lastReset >= 24 * 60 * 60 * 1000) {
    user.daily_audit_credits_used = 0;
    user.last_audit_reset = new Date();
  }

  const limit = user.daily_audit_credits_limit || 20;
  const used = user.daily_audit_credits_used || 0;
  if (used + count <= limit) {
    user.daily_audit_credits_used = used + count;
    return {
      success: true,
      remainingCredits: Math.max(0, limit - user.daily_audit_credits_used),
      limit,
    };
  }

  return {
    success: false,
    remainingCredits: Math.max(0, limit - used),
    limit,
    error: `Daily audit quota limit reached (${used}/${limit} audits used).`,
  };
}

/**
 * Atomically refunds audit credits if scraping fails
 */
export async function atomicRefundUserAuditCredits(email: string, count: number): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `UPDATE users
           SET daily_audit_credits_used = GREATEST(0, daily_audit_credits_used - ?)
           WHERE email = ?`,
          [count, email]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to atomicRefundUserAuditCredits in MySQL:', error);
    }
  }

  const user = memoryUserStore.get(email);
  if (user) {
    user.daily_audit_credits_used = Math.max(0, (user.daily_audit_credits_used || 0) - count);
    return true;
  }
  return false;
}

/**
 * Atomically reserves 1 daily SERP keyword search credit for an authenticated user (24h reset)
 */
export async function atomicReserveUserSerpCredit(email: string): Promise<{
  success: boolean;
  remainingCredits: number;
  limit: number;
  usedCredits: number;
  error?: string;
}> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `UPDATE users
           SET daily_serp_credits_used = 0, last_serp_reset = NOW()
           WHERE email = ?
             AND (last_serp_reset IS NULL OR last_serp_reset < DATE_SUB(NOW(), INTERVAL 1 DAY))`,
          [email]
        );

        const [updateResult] = (await connection.execute(
          `UPDATE users
           SET daily_serp_credits_used = COALESCE(daily_serp_credits_used, 0) + 1
           WHERE email = ?
             AND status = 'active'
             AND COALESCE(daily_serp_credits_used, 0) < COALESCE(daily_serp_credits_limit, 5)`,
          [email]
        )) as any;

        if (updateResult && updateResult.affectedRows > 0) {
          const [rows] = (await connection.execute(
            `SELECT daily_serp_credits_used, daily_serp_credits_limit FROM users WHERE email = ? LIMIT 1`,
            [email]
          )) as any;
          const row = rows?.[0];
          const limit = row ? Number(row.daily_serp_credits_limit ?? 5) : 5;
          const used = row ? Number(row.daily_serp_credits_used ?? 1) : 1;
          return {
            success: true,
            remainingCredits: Math.max(0, limit - used),
            limit,
            usedCredits: used,
          };
        }

        const [userRows] = (await connection.execute(
          `SELECT status, daily_serp_credits_used, daily_serp_credits_limit FROM users WHERE email = ? LIMIT 1`,
          [email]
        )) as any;
        const user = userRows?.[0];
        if (!user) {
          return { success: false, remainingCredits: 0, limit: 0, usedCredits: 0, error: 'User account not found.' };
        }
        if (user.status === 'suspended') {
          return {
            success: false,
            remainingCredits: 0,
            limit: Number(user.daily_serp_credits_limit ?? 5),
            usedCredits: Number(user.daily_serp_credits_used ?? 0),
            error: 'Your account has been suspended by an administrator.',
          };
        }

        const limit = Number(user.daily_serp_credits_limit ?? 5);
        const used = Number(user.daily_serp_credits_used ?? 0);
        return {
          success: false,
          remainingCredits: Math.max(0, limit - used),
          limit,
          usedCredits: used,
          error: `Daily keyword search limit reached (${used}/${limit} searches used today). Resets in 24 hours.`,
        };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to atomicReserveUserSerpCredit in MySQL:', error);
    }
  }

  const user = memoryUserStore.get(email);
  if (!user) {
    return { success: false, remainingCredits: 0, limit: 0, usedCredits: 0, error: 'User not found' };
  }
  if (user.status === 'suspended') {
    return {
      success: false,
      remainingCredits: 0,
      limit: user.daily_serp_credits_limit ?? 5,
      usedCredits: user.daily_serp_credits_used ?? 0,
      error: 'Account suspended',
    };
  }

  const now = Date.now();
  const lastReset = user.last_serp_reset ? new Date(user.last_serp_reset).getTime() : 0;
  if (!lastReset || now - lastReset >= 24 * 60 * 60 * 1000) {
    user.daily_serp_credits_used = 0;
    user.last_serp_reset = new Date();
  }

  const limit = user.daily_serp_credits_limit ?? 5;
  const used = user.daily_serp_credits_used ?? 0;
  if (used < limit) {
    user.daily_serp_credits_used = used + 1;
    return {
      success: true,
      remainingCredits: Math.max(0, limit - user.daily_serp_credits_used),
      limit,
      usedCredits: user.daily_serp_credits_used,
    };
  }

  return {
    success: false,
    remainingCredits: 0,
    limit,
    usedCredits: used,
    error: `Daily keyword search limit reached (${used}/${limit} searches used today).`,
  };
}

/**
 * Atomically refunds 1 SERP keyword search credit if upstream SERP provider fails
 */
export async function atomicRefundUserSerpCredit(email: string): Promise<boolean> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `UPDATE users
           SET daily_serp_credits_used = GREATEST(0, COALESCE(daily_serp_credits_used, 0) - 1)
           WHERE email = ?`,
          [email]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to atomicRefundUserSerpCredit in MySQL:', error);
    }
  }

  const user = memoryUserStore.get(email);
  if (user) {
    user.daily_serp_credits_used = Math.max(0, (user.daily_serp_credits_used ?? 0) - 1);
    return true;
  }
  return false;
}

/**
 * Enforces daily keyword search quota for unauthenticated guests by IP (default 5 per 24h)
 */
export async function reserveDistributedGuestSerpQuota(
  ip: string,
  maxSearches: number = 5,
  windowMs: number = 24 * 60 * 60 * 1000
): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const bucketKey = `serp_guest:${ip}`;
  const now = Date.now();
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        // 1. Atomic increment for active window under quota limit
        const [incResult] = (await connection.execute(
          `UPDATE rate_limit_buckets
           SET count_val = count_val + 1
           WHERE bucket_key = ? AND reset_at > ? AND count_val < ?`,
          [bucketKey, now, maxSearches]
        )) as any;

        if (incResult && incResult.affectedRows > 0) {
          const [rows] = (await connection.execute(
            `SELECT count_val FROM rate_limit_buckets WHERE bucket_key = ? LIMIT 1`,
            [bucketKey]
          )) as any;
          const used = Number(rows?.[0]?.count_val || 1);
          return {
            allowed: true,
            used,
            limit: maxSearches,
            remaining: Math.max(0, maxSearches - used),
          };
        }

        // 2. Check whether bucket is missing/expired or already exhausted
        const [rows] = (await connection.execute(
          `SELECT count_val, reset_at FROM rate_limit_buckets WHERE bucket_key = ? LIMIT 1`,
          [bucketKey]
        )) as any;

        const existing = rows?.[0];
        if (!existing || Number(existing.reset_at) <= now) {
          const nextReset = now + windowMs;
          await connection.execute(
            `INSERT INTO rate_limit_buckets (bucket_key, count_val, reset_at)
             VALUES (?, 1, ?)
             ON DUPLICATE KEY UPDATE
               count_val = IF(reset_at <= ?, 1, count_val + 1),
               reset_at = IF(reset_at <= ?, VALUES(reset_at), reset_at)`,
            [bucketKey, nextReset, now, now]
          );
          const [afterRows] = (await connection.execute(
            `SELECT count_val FROM rate_limit_buckets WHERE bucket_key = ? LIMIT 1`,
            [bucketKey]
          )) as any;
          const used = Number(afterRows?.[0]?.count_val || 1);
          return {
            allowed: used <= maxSearches,
            used,
            limit: maxSearches,
            remaining: Math.max(0, maxSearches - used),
          };
        }

        const currentCount = Number(existing.count_val || maxSearches);
        return {
          allowed: false,
          used: currentCount,
          limit: maxSearches,
          remaining: 0,
        };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed reserveDistributedGuestSerpQuota:', error);
    }
  }

  const mem = memoryGuestSerpQuota.get(bucketKey);
  if (!mem || mem.resetAt <= now) {
    memoryGuestSerpQuota.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, used: 1, limit: maxSearches, remaining: Math.max(0, maxSearches - 1) };
  }
  if (mem.count >= maxSearches) {
    return { allowed: false, used: mem.count, limit: maxSearches, remaining: 0 };
  }
  mem.count += 1;
  return { allowed: true, used: mem.count, limit: maxSearches, remaining: Math.max(0, maxSearches - mem.count) };
}

export async function refundDistributedGuestSerpQuota(ip: string): Promise<void> {
  const bucketKey = `serp_guest:${ip}`;
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `UPDATE rate_limit_buckets SET count_val = GREATEST(0, count_val - 1) WHERE bucket_key = ?`,
          [bucketKey]
        );
      } finally {
        connection.release();
      }
    } catch {
      // Ignore refund failure
    }
  }
  const mem = memoryGuestSerpQuota.get(bucketKey);
  if (mem) {
    mem.count = Math.max(0, mem.count - 1);
  }
}

/**
 * Fetches all registered users for the Admin Console
 */
export async function getAllUsers(): Promise<DbUser[]> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(
          `SELECT id, name, email, image, provider, provider_id, daily_ai_credits_used, daily_ai_credits_limit, daily_audit_credits_used, daily_audit_credits_limit, daily_serp_credits_used, daily_serp_credits_limit, role, status, last_credit_reset, last_audit_reset, last_serp_reset, created_at FROM users ORDER BY created_at DESC`
        );
        return rows as DbUser[];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch all users from MySQL:', error);
    }
  }

  // Fallback to in-memory store
  return Array.from(memoryUserStore.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

/**
 * Admin action to adjust user credits, role, or status
 */
export async function adminUpdateUser(
  email: string,
  updates: {
    daily_ai_credits_limit?: number;
    daily_ai_credits_used?: number;
    daily_audit_credits_limit?: number;
    daily_audit_credits_used?: number;
    daily_serp_credits_limit?: number;
    daily_serp_credits_used?: number;
    role?: 'user' | 'pro' | 'admin';
    status?: 'active' | 'suspended';
  }
): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const setClauses: string[] = [];
        const values: any[] = [];

        if (updates.daily_ai_credits_limit !== undefined) {
          setClauses.push('daily_ai_credits_limit = ?');
          values.push(updates.daily_ai_credits_limit);
        }
        if (updates.daily_ai_credits_used !== undefined) {
          setClauses.push('daily_ai_credits_used = ?');
          values.push(updates.daily_ai_credits_used);
        }
        if (updates.daily_audit_credits_limit !== undefined) {
          setClauses.push('daily_audit_credits_limit = ?');
          values.push(updates.daily_audit_credits_limit);
        }
        if (updates.daily_audit_credits_used !== undefined) {
          setClauses.push('daily_audit_credits_used = ?');
          values.push(updates.daily_audit_credits_used);
        }
        if (updates.daily_serp_credits_limit !== undefined) {
          setClauses.push('daily_serp_credits_limit = ?');
          values.push(updates.daily_serp_credits_limit);
        }
        if (updates.daily_serp_credits_used !== undefined) {
          setClauses.push('daily_serp_credits_used = ?');
          values.push(updates.daily_serp_credits_used);
        }
        if (updates.role !== undefined) {
          setClauses.push('role = ?');
          values.push(updates.role);
        }
        if (updates.status !== undefined) {
          setClauses.push('status = ?');
          values.push(updates.status);
        }

        if (setClauses.length > 0) {
          values.push(email);
          await connection.execute(
            `UPDATE users SET ${setClauses.join(', ')} WHERE email = ?`,
            values
          );
        }
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to adminUpdateUser in MySQL:', error);
    }
  }

  // In-memory fallback
  const user = memoryUserStore.get(email);
  if (user) {
    if (updates.daily_ai_credits_limit !== undefined) user.daily_ai_credits_limit = updates.daily_ai_credits_limit;
    if (updates.daily_ai_credits_used !== undefined) user.daily_ai_credits_used = updates.daily_ai_credits_used;
    if (updates.daily_audit_credits_limit !== undefined) user.daily_audit_credits_limit = updates.daily_audit_credits_limit;
    if (updates.daily_audit_credits_used !== undefined) user.daily_audit_credits_used = updates.daily_audit_credits_used;
    if (updates.daily_serp_credits_limit !== undefined) user.daily_serp_credits_limit = updates.daily_serp_credits_limit;
    if (updates.daily_serp_credits_used !== undefined) user.daily_serp_credits_used = updates.daily_serp_credits_used;
    if (updates.role !== undefined) user.role = updates.role;
    if (updates.status !== undefined) user.status = updates.status;
    return true;
  }

  return false;
}

/**
 * Saves completed audit to user audit history
 */
export async function saveUserAudit(data: {
  user_email: string;
  url: string;
  title?: string | null;
  score?: number | null;
  word_count?: number | null;
  status?: string;
  competitor_urls?: string | null;
  competitor_count?: number | null;
  target_keyword?: string | null;
  session_id?: string | null;
}): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO user_audit_history (user_email, url, title, score, word_count, status, competitor_urls, competitor_count, target_keyword, session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            data.user_email,
            data.url,
            data.title || null,
            data.score ?? null,
            data.word_count ?? null,
            data.status || 'success',
            data.competitor_urls || null,
            data.competitor_count ?? 0,
            data.target_keyword || null,
            data.session_id || null,
          ]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to save user audit to MySQL:', error);
    }
  }

  // In-memory fallback
  memoryAuditHistory.unshift({
    id: localAuditIdCounter++,
    user_email: data.user_email,
    url: data.url,
    title: data.title || null,
    score: data.score ?? null,
    word_count: data.word_count ?? null,
    status: data.status || 'success',
    competitor_urls: data.competitor_urls || null,
    competitor_count: data.competitor_count ?? 0,
    target_keyword: data.target_keyword || null,
    session_id: data.session_id || null,
    created_at: new Date().toISOString(),
  });
  return true;
}

/**
 * Retrieves audit history for a specific user
 */
export async function getUserAudits(
  email: string,
  limit: number = 50
): Promise<DbUserAudit[]> {
  const db = getPool();

  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(
          `SELECT * FROM user_audit_history WHERE user_email = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
          [email]
        );
        return rows as DbUserAudit[];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch user audits from MySQL:', error);
    }
  }

  return memoryAuditHistory
    .filter((a) => a.user_email.toLowerCase() === email.toLowerCase())
    .slice(0, safeLimit);
}

/**
 * Deletes an audit entry by ID for an authenticated user
 */
export async function deleteUserAudit(
  email: string,
  auditId: number
): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [result] = (await connection.execute(
          `DELETE FROM user_audit_history WHERE id = ? AND user_email = ?`,
          [auditId, email]
        )) as any;
        return Boolean(result && result.affectedRows > 0);
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to delete user audit from MySQL:', error);
    }
  }

  const idx = memoryAuditHistory.findIndex(
    (a) => a.id === auditId && a.user_email.toLowerCase() === email.toLowerCase()
  );
  if (idx !== -1) {
    memoryAuditHistory.splice(idx, 1);
    return true;
  }
  return false;
}

/**
 * Saves user AI generation activity
 */
export async function saveUserAiActivity(data: {
  user_email: string;
  action_type: string;
  target_summary: string;
  result_summary: string;
}): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO user_ai_history (user_email, action_type, target_summary, result_summary) VALUES (?, ?, ?, ?)`,
          [
            data.user_email,
            data.action_type,
            data.target_summary,
            data.result_summary.slice(0, 1000),
          ]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to save user AI activity to MySQL:', error);
    }
  }

  memoryAiHistory.unshift({
    id: localAiIdCounter++,
    user_email: data.user_email,
    action_type: data.action_type,
    target_summary: data.target_summary,
    result_summary: data.result_summary.slice(0, 1000),
    created_at: new Date().toISOString(),
  });
  return true;
}

/**
 * Retrieves AI generation history for a specific user
 */
export async function getUserAiActivities(
  email: string,
  limit: number = 50
): Promise<DbUserAiActivity[]> {
  const db = getPool();

  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(
          `SELECT * FROM user_ai_history WHERE user_email = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
          [email]
        );
        return rows as DbUserAiActivity[];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch user AI history from MySQL:', error);
    }
  }

  return memoryAiHistory
    .filter((a) => a.user_email.toLowerCase() === email.toLowerCase())
    .slice(0, safeLimit);
}

/**
 * Records a Gemini API request & token consumption record for Admin visibility & quota telemetry.
 */
export async function logAiTokenUsage(entry: {
  user_email: string;
  source: string;
  action_type: string;
  model_id: string;
  prompt_tokens: number;
  output_tokens: number;
  total_tokens: number;
  status: string;
  error_code?: number | null;
  error_message?: string | null;
  latency_ms: number;
}): Promise<void> {
  const safeEmail = (entry.user_email || 'system').slice(0, 255);
  const safeSource = (entry.source || 'system').slice(0, 64);
  const safeAction = (entry.action_type || 'unknown').slice(0, 64);
  const safeModel = (entry.model_id || 'unknown').slice(0, 100);
  const promptTokens = Math.max(0, Math.floor(Number(entry.prompt_tokens) || 0));
  const outputTokens = Math.max(0, Math.floor(Number(entry.output_tokens) || 0));
  const totalTokens = Math.max(promptTokens + outputTokens, Math.floor(Number(entry.total_tokens) || 0));
  const safeStatus = (entry.status || 'success').slice(0, 32);
  const errCode = entry.error_code != null ? Math.floor(Number(entry.error_code)) : null;
  const errMsg = entry.error_message ? String(entry.error_message).slice(0, 500) : null;
  const latencyMs = Math.max(0, Math.floor(Number(entry.latency_ms) || 0));

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO ai_token_usage_logs (user_email, source, action_type, model_id, prompt_tokens, output_tokens, total_tokens, status, error_code, error_message, latency_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [safeEmail, safeSource, safeAction, safeModel, promptTokens, outputTokens, totalTokens, safeStatus, errCode, errMsg, latencyMs]
        );
        dailyGlobalAiUsageCache = null;
        return;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to write ai_token_usage_logs:', err);
    }
  }

  memoryAiTokenLogs.unshift({
    id: localTokenLogIdCounter++,
    user_email: safeEmail,
    source: safeSource,
    action_type: safeAction,
    model_id: safeModel,
    prompt_tokens: promptTokens,
    output_tokens: outputTokens,
    total_tokens: totalTokens,
    status: safeStatus,
    error_code: errCode,
    error_message: errMsg,
    latency_ms: latencyMs,
    created_at: new Date().toISOString(),
  });
  if (memoryAiTokenLogs.length > 500) {
    memoryAiTokenLogs.length = 500;
  }
  dailyGlobalAiUsageCache = null;
}

export interface DailyGlobalAiUsageStats {
  todayRequests: number;
  todayTokens: number;
}

const DAILY_AI_USAGE_CACHE_TTL_MS = 10 * 1000;
let dailyGlobalAiUsageCache: { stats: DailyGlobalAiUsageStats; fetchedAt: number } | null = null;

/**
 * Returns today's total Gemini API requests and tokens across the whole platform.
 */
export async function getDailyGlobalAiUsageToday(): Promise<DailyGlobalAiUsageStats> {
  if (
    dailyGlobalAiUsageCache &&
    Date.now() - dailyGlobalAiUsageCache.fetchedAt < DAILY_AI_USAGE_CACHE_TTL_MS
  ) {
    return dailyGlobalAiUsageCache.stats;
  }

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS totalTokens
           FROM ai_token_usage_logs
           WHERE created_at >= CURDATE()`
        )) as any;
        const stats: DailyGlobalAiUsageStats = {
          todayRequests: Number(rows?.[0]?.requests || 0),
          todayTokens: Number(rows?.[0]?.totalTokens || 0),
        };
        dailyGlobalAiUsageCache = { stats, fetchedAt: Date.now() };
        return stats;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to fetch daily global AI usage:', err);
    }
  }

  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);
  const cutoffMs = todayMidnight.getTime();
  let todayRequests = 0;
  let todayTokens = 0;
  for (const log of memoryAiTokenLogs) {
    if (new Date(log.created_at).getTime() >= cutoffMs) {
      todayRequests += 1;
      todayTokens += Number(log.total_tokens) || 0;
    }
  }
  const stats = { todayRequests, todayTokens };
  dailyGlobalAiUsageCache = { stats, fetchedAt: Date.now() };
  return stats;
}

/**
 * Aggregates AI token usage across all users, admin studio tools, actions, and Gemini models.
 */
export async function getAdminAiTokenUsageSummary(): Promise<AdminAiTokenUsageSummary> {
  let logs: DbAiTokenUsageLog[] = [];
  let historicalAiActionsCount = memoryAiHistory.length;
  const usersList = await getAllUsers();
  const userCreditMap = new Map<string, { used: number; limit: number }>();
  for (const u of usersList) {
    userCreditMap.set(u.email.toLowerCase(), {
      used: Number(u.daily_ai_credits_used) || 0,
      limit: Number(u.daily_ai_credits_limit) || 5,
    });
  }

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT * FROM ai_token_usage_logs ORDER BY created_at DESC LIMIT 500`
        )) as any;
        logs = (Array.isArray(rows) ? rows : []) as DbAiTokenUsageLog[];

        const [histCnt] = (await connection.execute(
          `SELECT COUNT(*) AS cnt FROM user_ai_history`
        )) as any;
        historicalAiActionsCount = Number(histCnt?.[0]?.cnt || 0);
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to fetch admin AI token usage summary:', err);
      logs = [...memoryAiTokenLogs];
    }
  } else {
    logs = [...memoryAiTokenLogs];
  }

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const totals = {
    totalRequests: 0,
    successRequests: 0,
    failedRequests: 0,
    rateLimitedRequests: 0,
    totalPromptTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    last24hRequests: 0,
    last24hTokens: 0,
  };

  const byUserMap = new Map<string, AdminAiUserTokenSummary>();
  const byActionMap = new Map<string, { action_type: string; source: string; requests: number; promptTokens: number; outputTokens: number; totalTokens: number }>();
  const byModelMap = new Map<string, { model_id: string; requests: number; successCount: number; errorCount: number; totalTokens: number }>();

  for (const log of logs) {
    const pTok = Number(log.prompt_tokens) || 0;
    const oTok = Number(log.output_tokens) || 0;
    const tTok = Number(log.total_tokens) || pTok + oTok;
    const isSuccess = log.status === 'success';
    const isRateLimited = log.status === 'rate_limited' || log.error_code === 429;
    const createdMs = new Date(log.created_at).getTime();

    totals.totalRequests += 1;
    if (isSuccess) totals.successRequests += 1;
    else totals.failedRequests += 1;
    if (isRateLimited) totals.rateLimitedRequests += 1;
    totals.totalPromptTokens += pTok;
    totals.totalOutputTokens += oTok;
    totals.totalTokens += tTok;
    if (createdMs > oneDayAgo) {
      totals.last24hRequests += 1;
      totals.last24hTokens += tTok;
    }

    const emailKey = (log.user_email || 'system').toLowerCase();
    const creditInfo = userCreditMap.get(emailKey);
    const existingUser = byUserMap.get(emailKey);
    if (!existingUser) {
      byUserMap.set(emailKey, {
        user_email: log.user_email || 'system',
        requests: 1,
        successCount: isSuccess ? 1 : 0,
        errorCount: isSuccess ? 0 : 1,
        promptTokens: pTok,
        outputTokens: oTok,
        totalTokens: tTok,
        creditsUsedToday: creditInfo?.used ?? 0,
        dailyLimit: creditInfo?.limit ?? 0,
        lastModel: log.model_id,
        lastAction: log.action_type,
        lastUsedAt: new Date(log.created_at).toISOString(),
      });
    } else {
      existingUser.requests += 1;
      if (isSuccess) existingUser.successCount += 1;
      else existingUser.errorCount += 1;
      existingUser.promptTokens += pTok;
      existingUser.outputTokens += oTok;
      existingUser.totalTokens += tTok;
    }

    const actionKey = `${log.source}::${log.action_type}`;
    const existingAction = byActionMap.get(actionKey);
    if (!existingAction) {
      byActionMap.set(actionKey, {
        action_type: log.action_type,
        source: log.source,
        requests: 1,
        promptTokens: pTok,
        outputTokens: oTok,
        totalTokens: tTok,
      });
    } else {
      existingAction.requests += 1;
      existingAction.promptTokens += pTok;
      existingAction.outputTokens += oTok;
      existingAction.totalTokens += tTok;
    }

    const modelKey = log.model_id || 'unknown';
    const existingModel = byModelMap.get(modelKey);
    if (!existingModel) {
      byModelMap.set(modelKey, {
        model_id: modelKey,
        requests: 1,
        successCount: isSuccess ? 1 : 0,
        errorCount: isSuccess ? 0 : 1,
        totalTokens: tTok,
      });
    } else {
      existingModel.requests += 1;
      if (isSuccess) existingModel.successCount += 1;
      else existingModel.errorCount += 1;
      existingModel.totalTokens += tTok;
    }
  }

  return {
    totals,
    byUser: Array.from(byUserMap.values()).sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests),
    byAction: Array.from(byActionMap.values()).sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests),
    byModel: Array.from(byModelMap.values()).sort((a, b) => b.requests - a.requests),
    recentLogs: logs.slice(0, 60),
    historicalAiActionsCount,
  };
}

/**
 * Aggregates dashboard statistics for a user
 */
export async function getUserDashboardStats(email: string): Promise<{
  totalAudits: number;
  totalAiGenerations: number;
  avgScore: number;
}> {
  const audits = await getUserAudits(email, 200);
  const aiActivities = await getUserAiActivities(email, 200);

  const scoredAudits = audits.filter((a) => typeof a.score === 'number' && a.score > 0);
  const avgScore = scoredAudits.length > 0
    ? Math.round(scoredAudits.reduce((acc, curr) => acc + (curr.score || 0), 0) / scoredAudits.length)
    : 0;

  return {
    totalAudits: audits.length,
    totalAiGenerations: aiActivities.length,
    avgScore,
  };
}

/**
 * Saves an audit snapshot to MySQL or in-memory fallback
 */
export async function saveUserAuditSnapshot(data: {
  user_email: string;
  url: string;
  label: string;
  score: number;
  target_keyword?: string | null;
  snapshot_json: string;
}): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO user_audit_snapshots (user_email, url, label, score, target_keyword, snapshot_json) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            data.user_email,
            data.url,
            data.label,
            data.score,
            data.target_keyword ?? null,
            data.snapshot_json,
          ]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to save user audit snapshot to MySQL:', error);
    }
  }

  // In-memory fallback
  memorySnapshotHistory.unshift({
    id: localSnapshotIdCounter++,
    user_email: data.user_email,
    url: data.url,
    label: data.label,
    score: data.score,
    target_keyword: data.target_keyword ?? null,
    snapshot_json: data.snapshot_json,
    created_at: new Date().toISOString(),
  });
  return true;
}

/**
 * Retrieves audit snapshots for a specific user, optionally filtered by URL
 */
export async function getUserAuditSnapshots(
  email: string,
  url?: string,
  limit: number = 20
): Promise<DbUserAuditSnapshot[]> {
  const db = getPool();

  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 20)));
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        if (url) {
          const [rows] = await connection.execute(
            `SELECT * FROM user_audit_snapshots WHERE user_email = ? AND url = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
            [email, url]
          );
          return rows as DbUserAuditSnapshot[];
        } else {
          const [rows] = await connection.execute(
            `SELECT * FROM user_audit_snapshots WHERE user_email = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
            [email]
          );
          return rows as DbUserAuditSnapshot[];
        }
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch user audit snapshots from MySQL:', error);
    }
  }

  return memorySnapshotHistory
    .filter(
      (s) =>
        s.user_email.toLowerCase() === email.toLowerCase() &&
        (!url || s.url.toLowerCase() === url.toLowerCase())
    )
    .slice(0, limit);
}

/**
 * Retrieves a single audit snapshot by ID for an authenticated user
 */
export async function getUserAuditSnapshotById(
  email: string,
  snapshotId: number
): Promise<DbUserAuditSnapshot | null> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = await connection.execute(
          `SELECT * FROM user_audit_snapshots WHERE id = ? AND user_email = ? LIMIT 1`,
          [snapshotId, email]
        );
        const snapshots = rows as DbUserAuditSnapshot[];
        if (snapshots.length > 0) {
          return snapshots[0];
        }
        return null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch user audit snapshot by ID from MySQL:', error);
    }
  }

  return (
    memorySnapshotHistory.find(
      (s) => s.id === snapshotId && s.user_email.toLowerCase() === email.toLowerCase()
    ) || null
  );
}

/**
 * Deletes a snapshot by ID for an authenticated user
 */
export async function deleteUserAuditSnapshot(
  email: string,
  snapshotId: number
): Promise<boolean> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [result] = (await connection.execute(
          `DELETE FROM user_audit_snapshots WHERE id = ? AND user_email = ?`,
          [snapshotId, email]
        )) as any;
        return Boolean(result && result.affectedRows > 0);
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to delete user audit snapshot from MySQL:', error);
    }
  }

  const idx = memorySnapshotHistory.findIndex(
    (s) => s.id === snapshotId && s.user_email.toLowerCase() === email.toLowerCase()
  );
  if (idx !== -1) {
    memorySnapshotHistory.splice(idx, 1);
    return true;
  }
  return false;
}

export interface MarketIntelligenceData {
  topDomains: { domain: string; count: number; percentage: number; lastAuditedAt: string }[];
  topKeywords: { keyword: string; count: number; avgScore: number; lastUsedAt: string }[];
  scoreDistribution: { range: string; label: string; count: number; percentage: number; color: string }[];
  recentSnapshots: Omit<DbUserAuditSnapshot, 'snapshot_json'>[];
  uniqueDomainsCount: number;
  uniqueKeywordsCount: number;
  platformAvgScore: number;
}

function extractDomainHelper(rawUrl: string): string {
  try {
    let normalized = rawUrl.trim();
    if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
      normalized = 'https://' + normalized;
    }
    const parsed = new URL(normalized);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return rawUrl.split('/')[0].replace(/^www\./, '').toLowerCase();
  }
}

/**
 * Aggregates competitor domains, focus keywords, score brackets, and recent snapshots
 */
export async function getCompetitorMarketIntelligence(): Promise<MarketIntelligenceData> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [activityUrlRows] = (await connection.execute(
          `SELECT target_url, used_at FROM user_activity_logs WHERE target_url IS NOT NULL AND target_url != '' ORDER BY used_at DESC LIMIT 500`
        )) as any;

        const [snapshotRows] = (await connection.execute(
          `SELECT id, user_email, url, label, score, target_keyword, created_at FROM user_audit_snapshots ORDER BY created_at DESC LIMIT 200`
        )) as any;

        // Process Domains
        const domainMap: Record<string, { count: number; lastAuditedAt: string }> = {};
        const allUrls: { url: string; date: string }[] = [];

        (activityUrlRows || []).forEach((row: any) => {
          if (row.target_url) allUrls.push({ url: row.target_url, date: row.used_at });
        });

        (snapshotRows || []).forEach((row: any) => {
          if (row.url) allUrls.push({ url: row.url, date: row.created_at });
        });

        allUrls.forEach(({ url, date }) => {
          const domain = extractDomainHelper(url);
          if (!domain || domain === 'localhost' || domain.length < 3) return;
          if (!domainMap[domain]) {
            domainMap[domain] = { count: 0, lastAuditedAt: date };
          }
          domainMap[domain].count += 1;
          if (new Date(date) > new Date(domainMap[domain].lastAuditedAt)) {
            domainMap[domain].lastAuditedAt = date;
          }
        });

        const totalDomainAudits = Math.max(1, Object.values(domainMap).reduce((sum, d) => sum + d.count, 0));
        const topDomains = Object.entries(domainMap)
          .map(([domain, data]) => ({
            domain,
            count: data.count,
            percentage: Math.round((data.count / totalDomainAudits) * 100),
            lastAuditedAt: data.lastAuditedAt,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10);

        // Process Keywords
        const keywordMap: Record<string, { count: number; totalScore: number; lastUsedAt: string }> = {};
        (snapshotRows || []).forEach((row: any) => {
          if (row.target_keyword && row.target_keyword.trim()) {
            const kw = row.target_keyword.trim().toLowerCase();
            if (!keywordMap[kw]) {
              keywordMap[kw] = { count: 0, totalScore: 0, lastUsedAt: row.created_at };
            }
            keywordMap[kw].count += 1;
            keywordMap[kw].totalScore += row.score || 0;
            if (new Date(row.created_at) > new Date(keywordMap[kw].lastUsedAt)) {
              keywordMap[kw].lastUsedAt = row.created_at;
            }
          }
        });

        const topKeywords = Object.entries(keywordMap)
          .map(([keyword, data]) => ({
            keyword,
            count: data.count,
            avgScore: Math.round(data.totalScore / data.count),
            lastUsedAt: data.lastUsedAt,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10);

        // Process Score Distribution
        const scoreBrackets = {
          critical: 0,
          needsWork: 0,
          good: 0,
          elite: 0,
        };
        let totalScoreSum = 0;
        let scoredItemsCount = 0;

        (snapshotRows || []).forEach((row: any) => {
          const s = row.score;
          if (typeof s === 'number') {
            totalScoreSum += s;
            scoredItemsCount += 1;
            if (s < 50) scoreBrackets.critical += 1;
            else if (s < 70) scoreBrackets.needsWork += 1;
            else if (s < 85) scoreBrackets.good += 1;
            else scoreBrackets.elite += 1;
          }
        });

        const totalScored = Math.max(1, scoredItemsCount);
        const scoreDistribution = [
          { range: '< 50', label: 'Critical', count: scoreBrackets.critical, percentage: Math.round((scoreBrackets.critical / totalScored) * 100), color: '#f43f5e' },
          { range: '50 - 69', label: 'Needs Work', count: scoreBrackets.needsWork, percentage: Math.round((scoreBrackets.needsWork / totalScored) * 100), color: '#f59e0b' },
          { range: '70 - 84', label: 'Good Parity', count: scoreBrackets.good, percentage: Math.round((scoreBrackets.good / totalScored) * 100), color: '#06b6d4' },
          { range: '85 - 100', label: 'Elite Benchmarks', count: scoreBrackets.elite, percentage: Math.round((scoreBrackets.elite / totalScored) * 100), color: '#10b981' },
        ];

        const platformAvgScore = scoredItemsCount > 0 ? Math.round(totalScoreSum / scoredItemsCount) : 74;

        const recentSnapshots = (snapshotRows || []).slice(0, 25);

        return {
          topDomains,
          topKeywords,
          scoreDistribution,
          recentSnapshots,
          uniqueDomainsCount: Object.keys(domainMap).length,
          uniqueKeywordsCount: Object.keys(keywordMap).length,
          platformAvgScore,
        };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to aggregate market intelligence in MySQL:', error);
    }
  }

  // In-Memory Fallback
  const domainMap: Record<string, { count: number; lastAuditedAt: string }> = {};
  memoryActivityStore.forEach((log) => {
    if (log.target_url) {
      const d = extractDomainHelper(log.target_url);
      if (!domainMap[d]) domainMap[d] = { count: 0, lastAuditedAt: log.used_at };
      domainMap[d].count += 1;
    }
  });
  memorySnapshotHistory.forEach((snap) => {
    if (snap.url) {
      const d = extractDomainHelper(snap.url);
      if (!domainMap[d]) domainMap[d] = { count: 0, lastAuditedAt: String(snap.created_at) };
      domainMap[d].count += 1;
    }
  });

  const totalDomainAudits = Math.max(1, Object.values(domainMap).reduce((sum, d) => sum + d.count, 0));
  const topDomains = Object.entries(domainMap)
    .map(([domain, data]) => ({
      domain,
      count: data.count,
      percentage: Math.round((data.count / totalDomainAudits) * 100),
      lastAuditedAt: data.lastAuditedAt,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const keywordMap: Record<string, { count: number; totalScore: number; lastUsedAt: string }> = {};
  memorySnapshotHistory.forEach((snap) => {
    if (snap.target_keyword) {
      const kw = snap.target_keyword.trim().toLowerCase();
      if (!keywordMap[kw]) keywordMap[kw] = { count: 0, totalScore: 0, lastUsedAt: String(snap.created_at) };
      keywordMap[kw].count += 1;
      keywordMap[kw].totalScore += snap.score;
    }
  });

  const topKeywords = Object.entries(keywordMap)
    .map(([keyword, data]) => ({
      keyword,
      count: data.count,
      avgScore: Math.round(data.totalScore / data.count),
      lastUsedAt: data.lastUsedAt,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const recentSnapshots = memorySnapshotHistory.slice(0, 25).map((s) => ({
    id: s.id,
    user_email: s.user_email,
    url: s.url,
    label: s.label,
    score: s.score,
    target_keyword: s.target_keyword,
    created_at: s.created_at,
  }));

  return {
    topDomains,
    topKeywords,
    scoreDistribution: [
      { range: '< 50', label: 'Critical', count: 0, percentage: 0, color: '#f43f5e' },
      { range: '50 - 69', label: 'Needs Work', count: 1, percentage: 25, color: '#f59e0b' },
      { range: '70 - 84', label: 'Good Parity', count: 2, percentage: 50, color: '#06b6d4' },
      { range: '85 - 100', label: 'Elite Benchmarks', count: 1, percentage: 25, color: '#10b981' },
    ],
    recentSnapshots: recentSnapshots as any,
    uniqueDomainsCount: Object.keys(domainMap).length,
    uniqueKeywordsCount: Object.keys(keywordMap).length,
    platformAvgScore: 78,
  };
}

export interface DbSecurityIncident {
  id: number;
  incident_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  ip_address: string;
  target_endpoint: string | null;
  details: string | null;
  created_at: string | Date;
}

export interface DbBannedIp {
  id: number;
  ip_address: string;
  reason: string;
  banned_by: string;
  created_at: string | Date;
}

export interface SystemHealthData {
  status: 'healthy' | 'degraded';
  dbConnected: boolean;
  dbPingMs: number;
  uptimeSeconds: number;
  memory: {
    heapUsedMB: number;
    heapTotalMB: number;
    rssMB: number;
  };
  services: {
    geminiConfigured: boolean;
    geminiLive?: boolean;
    geminiPingMs?: number;
    geminiModel?: string;
    pagespeedConfigured: boolean;
    pagespeedLive?: boolean;
    pagespeedPingMs?: number;
    authConfigured: boolean;
    adminKeyConfigured: boolean;
  };
  bannedIpsCount: number;
  incidents24hCount: number;
  healthCheckedAt?: string;
  healthCacheHit?: boolean;
}

export interface ApiErrorSpikeStats {
  last1hTotal: number;
  last1hErrors: number;
  last1hRateLimited: number;
  last1hServiceErrors: number;
  last1hNotFoundErrors: number;
  errorRate1hPct: number;
  spikeDetected: boolean;
  latestError: {
    action_type: string;
    model_id: string;
    error_code: number | null;
    error_message: string | null;
    created_at: string;
  } | null;
}

export interface AdminGscOverview {
  oauthConfigured: boolean;
  featureEnabled: boolean;
  connectedUsersCount: number;
  activeTokensCount: number;
  recentConnections: {
    user_email: string;
    updated_at: string;
    tokenActive: boolean;
  }[];
}

const memoryIncidentLogs: DbSecurityIncident[] = [];
let localIncidentIdCounter = 1;

const memoryBannedIps: DbBannedIp[] = [];
let localBannedIpIdCounter = 1;

// Fast in-memory Set cache for instant O(1) sync check
const bannedIpsFastSet = new Set<string>();

export function isIpBannedFast(ip: string): boolean {
  if (!ip) return false;
  return bannedIpsFastSet.has(ip.trim());
}

export async function isIpBanned(ip: string): Promise<boolean> {
  if (!ip) return false;
  const cleanIp = ip.trim();
  if (bannedIpsFastSet.has(cleanIp)) return true;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT id FROM ip_blacklist WHERE ip_address = ? LIMIT 1`,
          [cleanIp]
        )) as any;
        if (rows && rows.length > 0) {
          bannedIpsFastSet.add(cleanIp);
          return true;
        }
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to check ip_blacklist:', err);
    }
  }

  return memoryBannedIps.some((b) => b.ip_address === cleanIp);
}

export async function banIp(
  ip: string,
  reason: string,
  bannedBy: string = 'admin'
): Promise<boolean> {
  if (!ip || !ip.trim()) return false;
  const cleanIp = ip.trim();
  bannedIpsFastSet.add(cleanIp);

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO ip_blacklist (ip_address, reason, banned_by) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE reason = VALUES(reason), banned_by = VALUES(banned_by)`,
          [cleanIp, reason || 'Manual Admin Ban', bannedBy]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to insert into ip_blacklist:', err);
    }
  }

  const existingIdx = memoryBannedIps.findIndex((b) => b.ip_address === cleanIp);
  if (existingIdx >= 0) {
    memoryBannedIps[existingIdx].reason = reason;
  } else {
    memoryBannedIps.unshift({
      id: localBannedIpIdCounter++,
      ip_address: cleanIp,
      reason: reason || 'Manual Admin Ban',
      banned_by: bannedBy,
      created_at: new Date().toISOString(),
    });
  }
  return true;
}

export async function unbanIp(ip: string): Promise<boolean> {
  if (!ip || !ip.trim()) return false;
  const cleanIp = ip.trim();
  bannedIpsFastSet.delete(cleanIp);

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(`DELETE FROM ip_blacklist WHERE ip_address = ?`, [cleanIp]);
        return true;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to delete from ip_blacklist:', err);
    }
  }

  const idx = memoryBannedIps.findIndex((b) => b.ip_address === cleanIp);
  if (idx >= 0) {
    memoryBannedIps.splice(idx, 1);
  }
  return true;
}

export async function getBannedIps(): Promise<DbBannedIp[]> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT * FROM ip_blacklist ORDER BY created_at DESC LIMIT 100`
        )) as any;
        const list = rows as DbBannedIp[];
        list.forEach((b) => bannedIpsFastSet.add(b.ip_address));
        return list;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to fetch banned IPs:', err);
    }
  }

  return memoryBannedIps;
}

export async function logSecurityIncident(incident: {
  incident_type: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  ip_address: string;
  target_endpoint?: string | null;
  details?: string | null;
}): Promise<boolean> {
  const severity = incident.severity || 'medium';
  const cleanIp = (incident.ip_address || '127.0.0.1').trim();
  const endpoint = incident.target_endpoint || null;
  const details = incident.details || null;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO security_incident_logs (incident_type, severity, ip_address, target_endpoint, details) VALUES (?, ?, ?, ?, ?)`,
          [incident.incident_type, severity, cleanIp, endpoint, details]
        );
        return true;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to log security incident to MySQL:', err);
    }
  }

  memoryIncidentLogs.unshift({
    id: localIncidentIdCounter++,
    incident_type: incident.incident_type,
    severity,
    ip_address: cleanIp,
    target_endpoint: endpoint,
    details,
    created_at: new Date().toISOString(),
  });
  if (memoryIncidentLogs.length > 200) {
    memoryIncidentLogs.pop();
  }
  return true;
}

export async function getSecurityIncidents(limit: number = 50): Promise<DbSecurityIncident[]> {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT * FROM security_incident_logs ORDER BY created_at DESC LIMIT ${safeLimit}`
        )) as any;
        return rows as DbSecurityIncident[];
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to fetch security incidents from MySQL:', err);
    }
  }

  return memoryIncidentLogs.slice(0, safeLimit);
}

// Global 10-minute health cache to prevent admin auto-polling from burning Gemini RPD/RPM quota
const globalForHealth = globalThis as unknown as {
  analyzeSerpCachedHealth?: {
    timestamp: number;
    gemini: { live: boolean; pingMs: number; modelId?: string };
    pagespeed: { live: boolean; pingMs: number };
  };
};
const HEALTH_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

async function checkLiveGeminiHealth(apiKey: string): Promise<{ live: boolean; pingMs: number; modelId: string }> {
  try {
    const start = Date.now();
    const modelId = await getLatestAvailableGeminiModel(apiKey);
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}?key=${apiKey}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    const pingMs = Math.round(Date.now() - start);
    return {
      live: res.ok,
      pingMs: res.ok ? pingMs : -1,
      modelId,
    };
  } catch {
    return { live: false, pingMs: -1, modelId: '' };
  }
}

async function checkLivePageSpeedHealth(apiKey: string): Promise<{ live: boolean; pingMs: number }> {
  try {
    const start = Date.now();
    const url = apiKey
      ? `https://www.googleapis.com/discovery/v1/apis/pagespeedonline/v5/rest?key=${apiKey}`
      : `https://www.googleapis.com/discovery/v1/apis/pagespeedonline/v5/rest`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    const pingMs = Math.round(Date.now() - start);
    return {
      live: res.ok,
      pingMs: res.ok ? pingMs : -1,
    };
  } catch {
    return { live: false, pingMs: -1 };
  }
}

export async function getSystemHealthTelemetry(options?: {
  forceRefresh?: boolean;
}): Promise<SystemHealthData> {
  const forceRefresh = Boolean(options?.forceRefresh);
  let dbConnected = false;
  let dbPingMs = 0;

  const db = getPool();
  if (db) {
    try {
      const start = Date.now();
      const conn = await db.getConnection();
      try {
        await conn.query('SELECT 1');
        dbPingMs = Date.now() - start;
        dbConnected = true;
      } finally {
        conn.release();
      }
    } catch {
      dbConnected = false;
      dbPingMs = -1;
    }
  }

  const mem = process.memoryUsage();
  const uptimeSeconds = Math.floor(process.uptime());

  const bannedIps = await getBannedIps();
  const incidents = await getSecurityIncidents(100);

  // Count incidents in last 24h
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const incidents24hCount = incidents.filter(
    (inc) => new Date(inc.created_at).getTime() > oneDayAgo
  ).length;

  const geminiKey = process.env.GEMINI_API_KEY;
  const pagespeedKey = process.env.PAGESPEED_API_KEY;

  const now = Date.now();
  let geminiHealth: { live: boolean; pingMs: number; modelId?: string } = { live: false, pingMs: -1 };
  let pagespeedHealth = { live: false, pingMs: -1 };
  let probeTimestamp = now;
  let healthCacheHit = false;

  const cachedHealth = globalForHealth.analyzeSerpCachedHealth;
  if (!forceRefresh && cachedHealth && now - cachedHealth.timestamp < HEALTH_CACHE_TTL_MS) {
    geminiHealth = cachedHealth.gemini;
    pagespeedHealth = cachedHealth.pagespeed;
    probeTimestamp = cachedHealth.timestamp;
    healthCacheHit = true;
  } else {
    const checks: [Promise<{ live: boolean; pingMs: number; modelId?: string }>, Promise<{ live: boolean; pingMs: number }>] = [
      geminiKey ? checkLiveGeminiHealth(geminiKey) : Promise.resolve({ live: false, pingMs: -1 }),
      pagespeedKey ? checkLivePageSpeedHealth(pagespeedKey) : Promise.resolve({ live: false, pingMs: -1 }),
    ];

    const [geminiRes, pagespeedRes] = await Promise.allSettled(checks);

    geminiHealth = geminiRes.status === 'fulfilled' ? geminiRes.value : { live: false, pingMs: -1 };
    pagespeedHealth = pagespeedRes.status === 'fulfilled' ? pagespeedRes.value : { live: false, pingMs: -1 };

    globalForHealth.analyzeSerpCachedHealth = {
      timestamp: now,
      gemini: geminiHealth,
      pagespeed: pagespeedHealth,
    };
  }

  const services = {
    geminiConfigured: Boolean(geminiKey),
    geminiLive: geminiHealth.live,
    geminiPingMs: geminiHealth.pingMs,
    geminiModel: geminiHealth.modelId || undefined,
    pagespeedConfigured: Boolean(pagespeedKey),
    pagespeedLive: pagespeedHealth.live,
    pagespeedPingMs: pagespeedHealth.pingMs,
    authConfigured: Boolean(process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET),
    adminKeyConfigured: Boolean(process.env.ADMIN_SECRET_KEY),
  };

  const isGeminiHealthy = services.geminiConfigured ? services.geminiLive : true;
  const status: 'healthy' | 'degraded' =
    dbConnected && services.geminiConfigured && isGeminiHealthy && services.adminKeyConfigured
      ? 'healthy'
      : 'degraded';

  return {
    status,
    dbConnected,
    dbPingMs,
    uptimeSeconds,
    memory: {
      heapUsedMB: Math.round(mem.heapUsed / (1024 * 1024)),
      heapTotalMB: Math.round(mem.heapTotal / (1024 * 1024)),
      rssMB: Math.round(mem.rss / (1024 * 1024)),
    },
    services,
    bannedIpsCount: bannedIps.length,
    incidents24hCount,
    healthCheckedAt: new Date(probeTimestamp).toISOString(),
    healthCacheHit,
  };
}

/**
 * Computes Gemini API error spike metrics over the trailing 1-hour window.
 */
export async function getApiErrorSpikeStats(): Promise<ApiErrorSpikeStats> {
  const oneHourAgoMs = Date.now() - 60 * 60 * 1000;
  let recentLogs: DbAiTokenUsageLog[] = [];

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT * FROM ai_token_usage_logs WHERE created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR) ORDER BY created_at DESC LIMIT 300`
        )) as any;
        recentLogs = (Array.isArray(rows) ? rows : []) as DbAiTokenUsageLog[];
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to query API error spike stats:', err);
      recentLogs = memoryAiTokenLogs.filter((l) => new Date(l.created_at).getTime() >= oneHourAgoMs);
    }
  } else {
    recentLogs = memoryAiTokenLogs.filter((l) => new Date(l.created_at).getTime() >= oneHourAgoMs);
  }

  let last1hTotal = 0;
  let last1hErrors = 0;
  let last1hRateLimited = 0;
  let last1hServiceErrors = 0;
  let last1hNotFoundErrors = 0;
  let latestError: ApiErrorSpikeStats['latestError'] = null;

  for (const log of recentLogs) {
    last1hTotal += 1;
    if (log.status !== 'success') {
      last1hErrors += 1;
      const code = log.error_code != null ? Number(log.error_code) : null;
      if (log.status === 'rate_limited' || code === 429) {
        last1hRateLimited += 1;
      } else if (code === 404) {
        last1hNotFoundErrors += 1;
      } else if (code !== null && code >= 500) {
        last1hServiceErrors += 1;
      }
      if (!latestError) {
        latestError = {
          action_type: log.action_type,
          model_id: log.model_id,
          error_code: code,
          error_message: log.error_message || null,
          created_at: new Date(log.created_at).toISOString(),
        };
      }
    }
  }

  const errorRate1hPct = last1hTotal > 0 ? Math.round((last1hErrors / last1hTotal) * 100) : 0;
  const spikeDetected =
    last1hRateLimited >= 2 ||
    last1hErrors >= 3 ||
    (last1hTotal >= 5 && errorRate1hPct >= 25);

  return {
    last1hTotal,
    last1hErrors,
    last1hRateLimited,
    last1hServiceErrors,
    last1hNotFoundErrors,
    errorRate1hPct,
    spikeDetected,
    latestError,
  };
}

/**
 * Summarizes Google Search Console OAuth readiness and connected user properties for Admin Overview.
 */
export async function getAdminGscOverview(featureEnabled: boolean = true): Promise<AdminGscOverview> {
  const oauthConfigured = Boolean(
    (process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID) &&
    (process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET)
  );
  const nowMs = Date.now();
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [countRows] = (await connection.execute(
          `SELECT COUNT(*) AS total, SUM(CASE WHEN expires_at > ? THEN 1 ELSE 0 END) AS activeCnt FROM user_gsc_tokens`,
          [nowMs]
        )) as any;
        const [recentRows] = (await connection.execute(
          `SELECT user_email, expires_at, updated_at FROM user_gsc_tokens ORDER BY updated_at DESC LIMIT 8`
        )) as any;

        return {
          oauthConfigured,
          featureEnabled,
          connectedUsersCount: Number(countRows?.[0]?.total || 0),
          activeTokensCount: Number(countRows?.[0]?.activeCnt || 0),
          recentConnections: (Array.isArray(recentRows) ? recentRows : []).map((r: any) => ({
            user_email: String(r.user_email),
            updated_at: new Date(r.updated_at).toISOString(),
            tokenActive: Number(r.expires_at || 0) > nowMs,
          })),
        };
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to fetch GSC overview:', err);
    }
  }

  return {
    oauthConfigured,
    featureEnabled,
    connectedUsersCount: 0,
    activeTokensCount: 0,
    recentConnections: [],
  };
}

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  level: 'banner_only' | 'strict_lock';
  expectedCompletion: string;
}

export interface AnnouncementBannerConfig {
  enabled: boolean;
  badge: string;
  text: string;
  linkText: string;
  linkUrl: string;
  variant: 'info' | 'promotion' | 'warning' | 'success';
  dismissable: boolean;
}

export interface CreditLimitsConfig {
  freeUserDailyCredits: number;
  proUserDailyCredits: number;
  freeUserDailySerpCredits?: number;
  proUserDailySerpCredits?: number;
}

export type AiFeatureKey =
  | 'metaRewrite'
  | 'fixRecommendation'
  | 'contentTools'
  | 'strategyRoadmaps'
  | 'indexingDiagnosis'
  | 'blogAiSeo';

export interface AiFeatureSwitches {
  metaRewrite: boolean;
  fixRecommendation: boolean;
  contentTools: boolean;
  strategyRoadmaps: boolean;
  indexingDiagnosis: boolean;
  blogAiSeo: boolean;
}

export interface AiControlsConfig {
  globalAiEnabled: boolean;
  dailyGlobalRequestCap: number;
  dailyGlobalTokenCap: number;
  disabledMessage: string;
  features: AiFeatureSwitches;
}

export interface FeatureFlagsConfig {
  gscIntegration: boolean;
  siteCrawler: boolean;
  pageSpeedAudit: boolean;
  pdfExport: boolean;
  bulkCompetitorAudit: boolean;
}

export interface BlogAnalyticsConfig {
  showPublicViewCount: boolean;
  publicViewThreshold: number;
}

export interface SiteConfigurations {
  maintenance: MaintenanceConfig;
  announcement: AnnouncementBannerConfig;
  credits: CreditLimitsConfig;
  aiControls: AiControlsConfig;
  featureFlags: FeatureFlagsConfig;
  blogAnalytics: BlogAnalyticsConfig;
}

export const DEFAULT_SITE_CONFIG: SiteConfigurations = {
  maintenance: {
    enabled: false,
    title: 'Scheduled Platform Maintenance',
    message: 'We are currently performing routine infrastructure optimization. All diagnostic tools remain available.',
    level: 'banner_only',
    expectedCompletion: '',
  },
  announcement: {
    enabled: true,
    badge: 'Public Beta',
    text: 'Analyze up to 5 competitors simultaneously with live lexical & SERP parity benchmarks.',
    linkText: 'Start Free Audit',
    linkUrl: '/audit',
    variant: 'info',
    dismissable: true,
  },
  credits: {
    freeUserDailyCredits: 5,
    proUserDailyCredits: 50,
    freeUserDailySerpCredits: 5,
    proUserDailySerpCredits: 50,
  },
  aiControls: {
    globalAiEnabled: true,
    dailyGlobalRequestCap: 0,
    dailyGlobalTokenCap: 0,
    disabledMessage: 'AI generation is temporarily paused by the administrator to preserve platform quota. Non-AI SEO audits remain active.',
    features: {
      metaRewrite: true,
      fixRecommendation: true,
      contentTools: true,
      strategyRoadmaps: true,
      indexingDiagnosis: true,
      blogAiSeo: true,
    },
  },
  featureFlags: {
    gscIntegration: true,
    siteCrawler: true,
    pageSpeedAudit: true,
    pdfExport: true,
    bulkCompetitorAudit: true,
  },
  blogAnalytics: {
    showPublicViewCount: true,
    publicViewThreshold: 50,
  },
};

function cloneDefaultSiteConfig(): SiteConfigurations {
  return {
    maintenance: { ...DEFAULT_SITE_CONFIG.maintenance },
    announcement: { ...DEFAULT_SITE_CONFIG.announcement },
    credits: { ...DEFAULT_SITE_CONFIG.credits },
    aiControls: {
      ...DEFAULT_SITE_CONFIG.aiControls,
      features: { ...DEFAULT_SITE_CONFIG.aiControls.features },
    },
    featureFlags: { ...DEFAULT_SITE_CONFIG.featureFlags },
    blogAnalytics: { ...DEFAULT_SITE_CONFIG.blogAnalytics },
  };
}

// Short 60s TTL cache so config updates sync cleanly across multi-worker instances
const SITE_CONFIG_CACHE_TTL_MS = 60 * 1000;
let cachedSiteConfig: SiteConfigurations = cloneDefaultSiteConfig();
let siteConfigFetchedAt = 0;

export async function getSiteConfigurations(): Promise<SiteConfigurations> {
  if (siteConfigFetchedAt > 0 && Date.now() - siteConfigFetchedAt < SITE_CONFIG_CACHE_TTL_MS) {
    return cachedSiteConfig;
  }

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT config_key, config_value FROM site_configurations`
        )) as any;

        const loadedConfig = cloneDefaultSiteConfig();

        if (rows && rows.length > 0) {
          rows.forEach((row: any) => {
            try {
              const parsed = JSON.parse(row.config_value);
              if (row.config_key === 'maintenance') {
                loadedConfig.maintenance = { ...loadedConfig.maintenance, ...parsed };
              } else if (row.config_key === 'announcement') {
                loadedConfig.announcement = { ...loadedConfig.announcement, ...parsed };
              } else if (row.config_key === 'credits') {
                loadedConfig.credits = { ...loadedConfig.credits, ...parsed };
              } else if (row.config_key === 'aiControls') {
                loadedConfig.aiControls = {
                  ...loadedConfig.aiControls,
                  ...parsed,
                  features: {
                    ...loadedConfig.aiControls.features,
                    ...(parsed?.features || {}),
                  },
                };
              } else if (row.config_key === 'featureFlags') {
                loadedConfig.featureFlags = { ...loadedConfig.featureFlags, ...parsed };
              } else if (row.config_key === 'blogAnalytics') {
                loadedConfig.blogAnalytics = { ...loadedConfig.blogAnalytics, ...parsed };
              }
            } catch (err) {
              console.error(`[DB Error] Failed to parse site_configurations key ${row.config_key}:`, err);
            }
          });
        }

        cachedSiteConfig = loadedConfig;
        siteConfigFetchedAt = Date.now();
        return cachedSiteConfig;
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to load site_configurations:', err);
      // Keep siteConfigFetchedAt unchanged on error so next request retries recovery
    }
  }

  return cachedSiteConfig;
}

export async function updateSiteConfigurations(
  updates: Partial<SiteConfigurations>,
  applyToExistingFreeUsers: boolean = false
): Promise<SiteConfigurations> {
  const current = await getSiteConfigurations();

  const mergedAiControls: AiControlsConfig = updates.aiControls
    ? {
        ...current.aiControls,
        ...updates.aiControls,
        dailyGlobalRequestCap: Math.max(
          0,
          Math.floor(Number(updates.aiControls.dailyGlobalRequestCap ?? current.aiControls.dailyGlobalRequestCap) || 0)
        ),
        dailyGlobalTokenCap: Math.max(
          0,
          Math.floor(Number(updates.aiControls.dailyGlobalTokenCap ?? current.aiControls.dailyGlobalTokenCap) || 0)
        ),
        disabledMessage: String(
          updates.aiControls.disabledMessage ?? current.aiControls.disabledMessage
        ).slice(0, 400),
        features: {
          ...current.aiControls.features,
          ...(updates.aiControls.features || {}),
        },
      }
    : current.aiControls;

  const mergedFeatureFlags: FeatureFlagsConfig = updates.featureFlags
    ? {
        ...current.featureFlags,
        ...updates.featureFlags,
      }
    : current.featureFlags;

  const mergedBlogAnalytics: BlogAnalyticsConfig = updates.blogAnalytics
    ? {
        showPublicViewCount:
          updates.blogAnalytics.showPublicViewCount ?? current.blogAnalytics.showPublicViewCount,
        publicViewThreshold: Math.max(
          0,
          Math.min(
            1000000,
            Math.floor(
              Number(
                updates.blogAnalytics.publicViewThreshold ?? current.blogAnalytics.publicViewThreshold
              ) || 0
            )
          )
        ),
      }
    : current.blogAnalytics;

  const newConfig: SiteConfigurations = {
    maintenance: updates.maintenance ? { ...current.maintenance, ...updates.maintenance } : current.maintenance,
    announcement: updates.announcement ? { ...current.announcement, ...updates.announcement } : current.announcement,
    credits: updates.credits ? { ...current.credits, ...updates.credits } : current.credits,
    aiControls: mergedAiControls,
    featureFlags: mergedFeatureFlags,
    blogAnalytics: mergedBlogAnalytics,
  };

  cachedSiteConfig = newConfig;
  siteConfigFetchedAt = Date.now();

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const queries: Promise<any>[] = [
          connection.execute(
            `INSERT INTO site_configurations (config_key, config_value) VALUES ('maintenance', ?)
             ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
            [JSON.stringify(newConfig.maintenance)]
          ),
          connection.execute(
            `INSERT INTO site_configurations (config_key, config_value) VALUES ('announcement', ?)
             ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
            [JSON.stringify(newConfig.announcement)]
          ),
          connection.execute(
            `INSERT INTO site_configurations (config_key, config_value) VALUES ('credits', ?)
             ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
            [JSON.stringify(newConfig.credits)]
          ),
          connection.execute(
            `INSERT INTO site_configurations (config_key, config_value) VALUES ('aiControls', ?)
             ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
            [JSON.stringify(newConfig.aiControls)]
          ),
          connection.execute(
            `INSERT INTO site_configurations (config_key, config_value) VALUES ('featureFlags', ?)
             ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
            [JSON.stringify(newConfig.featureFlags)]
          ),
          connection.execute(
            `INSERT INTO site_configurations (config_key, config_value) VALUES ('blogAnalytics', ?)
             ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)`,
            [JSON.stringify(newConfig.blogAnalytics)]
          ),
        ];

        if (applyToExistingFreeUsers && newConfig.credits?.freeUserDailyCredits) {
          queries.push(
            connection.execute(
              `UPDATE users SET daily_ai_credits_limit = ? WHERE role != 'pro'`,
              [newConfig.credits.freeUserDailyCredits]
            )
          );
        }

        if (applyToExistingFreeUsers && newConfig.credits?.freeUserDailySerpCredits !== undefined) {
          queries.push(
            connection.execute(
              `UPDATE users SET daily_serp_credits_limit = ? WHERE (role IS NULL OR role = 'user')`,
              [newConfig.credits.freeUserDailySerpCredits]
            )
          );
        }

        await Promise.all(queries);
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB Error] Failed to save site_configurations to MySQL:', err);
    }
  }

  if (applyToExistingFreeUsers && newConfig.credits?.freeUserDailyCredits) {
    for (const user of memoryUserStore.values()) {
      if (user.role !== 'pro') {
        user.daily_ai_credits_limit = newConfig.credits.freeUserDailyCredits;
      }
    }
  }

  if (applyToExistingFreeUsers && newConfig.credits?.freeUserDailySerpCredits !== undefined) {
    for (const user of memoryUserStore.values()) {
      if (!user.role || user.role === 'user') {
        user.daily_serp_credits_limit = newConfig.credits.freeUserDailySerpCredits;
      }
    }
  }

  return cachedSiteConfig;
}

export interface AiAllowanceCheckResult {
  allowed: boolean;
  status: number;
  code?: 'AI_GLOBALLY_DISABLED' | 'AI_FEATURE_DISABLED' | 'AI_GLOBAL_REQUEST_CAP' | 'AI_GLOBAL_TOKEN_CAP';
  reason?: string;
  usage: DailyGlobalAiUsageStats;
}

/**
 * Evaluates platform-wide AI kill-switches, per-feature toggles, and daily global request/token caps.
 */
export async function checkAiExecutionAllowance(featureKey: AiFeatureKey): Promise<AiAllowanceCheckResult> {
  const [config, usage] = await Promise.all([
    getSiteConfigurations(),
    getDailyGlobalAiUsageToday(),
  ]);

  const { aiControls } = config;
  const fallbackNotice =
    aiControls.disabledMessage?.trim() ||
    'AI generation is temporarily paused by the administrator.';

  if (!aiControls.globalAiEnabled) {
    return {
      allowed: false,
      status: 503,
      code: 'AI_GLOBALLY_DISABLED',
      reason: fallbackNotice,
      usage,
    };
  }

  if (aiControls.features[featureKey] === false) {
    return {
      allowed: false,
      status: 503,
      code: 'AI_FEATURE_DISABLED',
      reason: `This AI feature (${featureKey}) is temporarily paused by an administrator.`,
      usage,
    };
  }

  if (aiControls.dailyGlobalRequestCap > 0 && usage.todayRequests >= aiControls.dailyGlobalRequestCap) {
    return {
      allowed: false,
      status: 429,
      code: 'AI_GLOBAL_REQUEST_CAP',
      reason: `${fallbackNotice} (Daily global AI request cap reached: ${usage.todayRequests}/${aiControls.dailyGlobalRequestCap}).`,
      usage,
    };
  }

  if (aiControls.dailyGlobalTokenCap > 0 && usage.todayTokens >= aiControls.dailyGlobalTokenCap) {
    return {
      allowed: false,
      status: 429,
      code: 'AI_GLOBAL_TOKEN_CAP',
      reason: `${fallbackNotice} (Daily global AI token cap reached: ${usage.todayTokens.toLocaleString()}/${aiControls.dailyGlobalTokenCap.toLocaleString()}).`,
      usage,
    };
  }

  return { allowed: true, status: 200, usage };
}

export interface WaitlistEntry {
  id: number;
  email: string;
  source: string;
  status: 'pending' | 'pro_granted';
  created_at: string | Date;
}

const memoryWaitlistStore: WaitlistEntry[] = [];
let localWaitlistIdCounter = 1;

/**
 * Adds an email to the Pro waitlist (ignores duplicates via UNIQUE constraint)
 */
export async function addToWaitlist(
  email: string,
  source: string = 'unknown'
): Promise<{ success: boolean; alreadyJoined: boolean }> {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedSource = (source || 'unknown').trim().slice(0, 50) || 'unknown';
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [result] = await connection.execute(
          `INSERT IGNORE INTO waitlist (email, source, status) VALUES (?, ?, 'pending')`,
          [normalizedEmail, normalizedSource]
        );
        const affectedRows = (result as { affectedRows?: number }).affectedRows ?? 0;
        return { success: true, alreadyJoined: affectedRows === 0 };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to add email to waitlist:', error);
      return { success: false, alreadyJoined: false };
    }
  }

  // Fallback memory store when DB pool is not configured
  const exists = memoryWaitlistStore.some((item) => item.email === normalizedEmail);
  if (exists) {
    return { success: true, alreadyJoined: true };
  }
  memoryWaitlistStore.unshift({
    id: localWaitlistIdCounter++,
    email: normalizedEmail,
    source: normalizedSource,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
  return { success: true, alreadyJoined: false };
}

/**
 * Fetches waitlist entries for the Admin Panel
 */
export async function getWaitlistEntries(): Promise<WaitlistEntry[]> {
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT id, email, source, COALESCE(status, 'pending') AS status, created_at FROM waitlist ORDER BY created_at DESC LIMIT 500`
        )) as any;
        return (Array.isArray(rows) ? rows : []).map((r: any) => ({
          id: Number(r.id),
          email: String(r.email),
          source: String(r.source || 'unknown'),
          status: r.status === 'pro_granted' ? 'pro_granted' : 'pending',
          created_at: r.created_at,
        }));
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch waitlist entries:', error);
    }
  }

  return memoryWaitlistStore;
}

/**
 * Grants Pro access to a waitlist email:
 * - Marks the waitlist entry as 'pro_granted' (so future signups auto-receive Pro)
 * - Immediately upgrades any already-registered user matching that email
 */
export async function grantProToWaitlistEmail(rawEmail: string): Promise<{
  success: boolean;
  upgradedExistingUser: boolean;
  user: DbUser | null;
}> {
  const normalizedEmail = rawEmail.trim().toLowerCase();
  const siteConfig = await getSiteConfigurations();
  const proAiLimit = Math.max(50, siteConfig?.credits?.proUserDailyCredits || 50);
  const proAuditLimit = 200;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO waitlist (email, source, status)
           VALUES (?, 'admin-grant', 'pro_granted')
           ON DUPLICATE KEY UPDATE status = 'pro_granted'`,
          [normalizedEmail]
        );
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to mark waitlist email pro_granted:', error);
      return { success: false, upgradedExistingUser: false, user: null };
    }
  } else {
    const existingEntry = memoryWaitlistStore.find((w) => w.email.toLowerCase() === normalizedEmail);
    if (existingEntry) {
      existingEntry.status = 'pro_granted';
    } else {
      memoryWaitlistStore.unshift({
        id: localWaitlistIdCounter++,
        email: normalizedEmail,
        source: 'admin-grant',
        status: 'pro_granted',
        created_at: new Date().toISOString(),
      });
    }
  }

  const existingUser = await getUserByEmail(normalizedEmail);
  if (existingUser) {
    const nextAiLimit = Math.max(proAiLimit, existingUser.daily_ai_credits_limit || proAiLimit);
    const nextAuditLimit = Math.max(proAuditLimit, existingUser.daily_audit_credits_limit || proAuditLimit);
    const nextRole = existingUser.role === 'admin' ? 'admin' : 'pro';
    await adminUpdateUser(existingUser.email, {
      role: nextRole,
      daily_ai_credits_limit: nextAiLimit,
      daily_audit_credits_limit: nextAuditLimit,
    });
    const updatedUser = await getUserByEmail(existingUser.email);
    return { success: true, upgradedExistingUser: true, user: updatedUser };
  }

  return { success: true, upgradedExistingUser: false, user: null };
}

// ---------------------------------------------------------------------------
// Blog Posts & Centralized Media Library (Hybrid CMS + SEO Metadata)
// ---------------------------------------------------------------------------

export interface DbBlogPost {
  id: number;
  slug: string;
  title: string;
  seo_title: string | null;
  focus_keyword?: string | null;
  description: string;
  content_mdx: string;
  category: string;
  tags: string[];
  image: string;
  image_alt: string;
  author: string;
  author_role: string;
  status: 'draft' | 'published' | 'scheduled';
  featured: boolean;
  published_at: string | null;
  scheduled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbBlogMedia {
  id: number;
  filename: string;
  url: string;
  alt_text: string;
  caption: string;
  description: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

const memoryBlogPosts: DbBlogPost[] = [];
const memoryBlogMedia: DbBlogMedia[] = [];
let localBlogPostIdCounter = 1;
let localBlogMediaIdCounter = 1;

function parseBlogRow(row: any): DbBlogPost {
  let parsedTags: string[] = ['SEO'];
  if (Array.isArray(row.tags)) {
    parsedTags = row.tags;
  } else if (typeof row.tags === 'string' && row.tags.trim()) {
    try {
      const json = JSON.parse(row.tags);
      parsedTags = Array.isArray(json) ? json.map(String) : ['SEO'];
    } catch {
      parsedTags = row.tags
        .split(',')
        .map((t: string) => t.trim())
        .filter(Boolean);
    }
  }

  return {
    id: Number(row.id),
    slug: String(row.slug),
    title: String(row.title),
    seo_title: row.seo_title ? String(row.seo_title) : null,
    focus_keyword: row.focus_keyword ? String(row.focus_keyword) : null,
    description: String(row.description || ''),
    content_mdx: String(row.content_mdx || ''),
    category: String(row.category || 'General SEO'),
    tags: parsedTags.length > 0 ? parsedTags : ['SEO'],
    image: String(row.image || '/og-image.jpg'),
    image_alt: String(row.image_alt || ''),
    author: String(row.author || 'Sarfraj Yusuf'),
    author_role: String(row.author_role || 'Founder & Senior SEO Strategist'),
    status:
      row.status === 'published'
        ? 'published'
        : row.status === 'scheduled'
          ? 'scheduled'
          : 'draft',
    featured: Boolean(row.featured),
    published_at: row.published_at ? new Date(row.published_at).toISOString() : null,
    scheduled_at: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : null,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

function parseMediaRow(row: any): DbBlogMedia {
  return {
    id: Number(row.id),
    filename: String(row.filename),
    url: String(row.url),
    alt_text: String(row.alt_text || ''),
    caption: String(row.caption || ''),
    description: String(row.description || ''),
    mime_type: String(row.mime_type || 'image/webp'),
    size_bytes: Number(row.size_bytes || 0),
    created_at: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

function isBlogPostLive(post: DbBlogPost): boolean {
  if (post.status === 'published') return true;
  if (post.status === 'scheduled' && post.scheduled_at) {
    return new Date(post.scheduled_at).getTime() <= Date.now();
  }
  return false;
}

export async function getDbBlogPosts(includeDrafts: boolean = false): Promise<DbBlogPost[]> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        if (includeDrafts) {
          const [rows] = (await connection.query(
            `SELECT * FROM blog_posts ORDER BY updated_at DESC`
          )) as any;
          return Array.isArray(rows) ? rows.map(parseBlogRow) : [];
        }
        const now = new Date();
        const [rows] = (await connection.query(
          `SELECT * FROM blog_posts
           WHERE status = 'published' OR (status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?)
           ORDER BY COALESCE(published_at, scheduled_at, created_at) DESC`,
          [now]
        )) as any;
        return Array.isArray(rows) ? rows.map(parseBlogRow) : [];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog posts:', error);
    }
  }

  return includeDrafts
    ? [...memoryBlogPosts]
    : memoryBlogPosts.filter(isBlogPostLive);
}

export async function getDbBlogPostBySlug(
  slug: string,
  includeDrafts: boolean = false
): Promise<DbBlogPost | null> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = includeDrafts
          ? ((await connection.query(
              `SELECT * FROM blog_posts WHERE slug = ? LIMIT 1`,
              [slug]
            )) as any)
          : ((await connection.query(
              `SELECT * FROM blog_posts
               WHERE slug = ? AND (status = 'published' OR (status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?))
               LIMIT 1`,
              [slug, new Date()]
            )) as any);
        if (Array.isArray(rows) && rows.length > 0) {
          return parseBlogRow(rows[0]);
        }
        return null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog post by slug:', error);
    }
  }

  const found = memoryBlogPosts.find(
    (p) => p.slug === slug && (includeDrafts || isBlogPostLive(p))
  );
  return found || null;
}

export async function getDbBlogPostById(id: number): Promise<DbBlogPost | null> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(`SELECT * FROM blog_posts WHERE id = ? LIMIT 1`, [id])) as any;
        return Array.isArray(rows) && rows.length > 0 ? parseBlogRow(rows[0]) : null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog post by id:', error);
    }
  }
  return memoryBlogPosts.find((p) => p.id === id) || null;
}

export async function createDbBlogPost(input: {
  slug: string;
  title: string;
  seo_title?: string | null;
  focus_keyword?: string | null;
  description: string;
  content_mdx: string;
  category: string;
  tags: string[];
  image: string;
  image_alt: string;
  author: string;
  author_role: string;
  status: 'draft' | 'published' | 'scheduled';
  featured: boolean;
  scheduled_at?: string | null;
}): Promise<DbBlogPost> {
  const publishedAt = input.status === 'published' ? new Date() : null;
  const scheduledAt =
    input.status === 'scheduled' && input.scheduled_at ? new Date(input.scheduled_at) : null;
  const serializedTags = JSON.stringify(input.tags);
  const db = getPool();

  if (db) {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const [result] = (await connection.query(
        `INSERT INTO blog_posts
          (slug, title, seo_title, focus_keyword, description, content_mdx, category, tags, image, image_alt, author, author_role, status, featured, published_at, scheduled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.slug,
          input.title,
          input.seo_title || null,
          input.focus_keyword || null,
          input.description,
          input.content_mdx,
          input.category,
          serializedTags,
          input.image,
          input.image_alt,
          input.author,
          input.author_role,
          input.status,
          input.featured ? 1 : 0,
          publishedAt,
          scheduledAt,
        ]
      )) as any;

      const inserted = await getDbBlogPostById(Number(result.insertId));
      if (inserted) return inserted;
    } finally {
      connection.release();
    }
  }

  const now = new Date().toISOString();
  const created: DbBlogPost = {
    id: localBlogPostIdCounter++,
    slug: input.slug,
    title: input.title,
    seo_title: input.seo_title || null,
    focus_keyword: input.focus_keyword || null,
    description: input.description,
    content_mdx: input.content_mdx,
    category: input.category,
    tags: input.tags,
    image: input.image,
    image_alt: input.image_alt,
    author: input.author,
    author_role: input.author_role,
    status: input.status,
    featured: input.featured,
    published_at: publishedAt ? publishedAt.toISOString() : null,
    scheduled_at: scheduledAt ? scheduledAt.toISOString() : null,
    created_at: now,
    updated_at: now,
  };
  memoryBlogPosts.unshift(created);
  return created;
}

export async function updateDbBlogPost(
  id: number,
  input: Partial<{
    slug: string;
    title: string;
    seo_title: string | null;
    focus_keyword: string | null;
    description: string;
    content_mdx: string;
    category: string;
    tags: string[];
    image: string;
    image_alt: string;
    author: string;
    author_role: string;
    status: 'draft' | 'published' | 'scheduled';
    featured: boolean;
    scheduled_at: string | null;
  }>
): Promise<DbBlogPost | null> {
  const existing = await getDbBlogPostById(id);
  if (!existing) return null;

  const nextStatus = input.status ?? existing.status;
  const nextPublishedAt =
    nextStatus === 'published'
      ? existing.published_at
        ? new Date(existing.published_at)
        : new Date()
      : null;
  const nextScheduledAt =
    nextStatus === 'scheduled'
      ? input.scheduled_at !== undefined
        ? input.scheduled_at
          ? new Date(input.scheduled_at)
          : null
        : existing.scheduled_at
          ? new Date(existing.scheduled_at)
          : null
      : null;

  const merged = {
    slug: input.slug ?? existing.slug,
    title: input.title ?? existing.title,
    seo_title: input.seo_title !== undefined ? input.seo_title : existing.seo_title,
    focus_keyword: input.focus_keyword !== undefined ? input.focus_keyword : (existing.focus_keyword ?? null),
    description: input.description ?? existing.description,
    content_mdx: input.content_mdx ?? existing.content_mdx,
    category: input.category ?? existing.category,
    tags: input.tags ?? existing.tags,
    image: input.image ?? existing.image,
    image_alt: input.image_alt ?? existing.image_alt,
    author: input.author ?? existing.author,
    author_role: input.author_role ?? existing.author_role,
    status: nextStatus,
    featured: input.featured ?? existing.featured,
  };

  const db = getPool();
  if (db) {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.query(
        `UPDATE blog_posts
         SET slug = ?, title = ?, seo_title = ?, focus_keyword = ?, description = ?, content_mdx = ?,
             category = ?, tags = ?, image = ?, image_alt = ?, author = ?,
             author_role = ?, status = ?, featured = ?, published_at = ?, scheduled_at = ?
         WHERE id = ?`,
        [
          merged.slug,
          merged.title,
          merged.seo_title || null,
          merged.focus_keyword || null,
          merged.description,
          merged.content_mdx,
          merged.category,
          JSON.stringify(merged.tags),
          merged.image,
          merged.image_alt,
          merged.author,
          merged.author_role,
          merged.status,
          merged.featured ? 1 : 0,
          nextPublishedAt,
          nextScheduledAt,
          id,
        ]
      );
      return await getDbBlogPostById(id);
    } finally {
      connection.release();
    }
  }

  const idx = memoryBlogPosts.findIndex((p) => p.id === id);
  if (idx !== -1) {
    memoryBlogPosts[idx] = {
      ...existing,
      ...merged,
      published_at: nextPublishedAt ? nextPublishedAt.toISOString() : null,
      scheduled_at: nextScheduledAt ? nextScheduledAt.toISOString() : null,
      updated_at: new Date().toISOString(),
    };
    return memoryBlogPosts[idx];
  }
  return null;
}

export async function deleteDbBlogPost(id: number): Promise<boolean> {
  const db = getPool();
  if (db) {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const [result] = (await connection.query(`DELETE FROM blog_posts WHERE id = ?`, [id])) as any;
      return Number(result.affectedRows || 0) > 0;
    } finally {
      connection.release();
    }
  }

  const idx = memoryBlogPosts.findIndex((p) => p.id === id);
  if (idx !== -1) {
    memoryBlogPosts.splice(idx, 1);
    return true;
  }
  return false;
}

const memoryBlogMediaBinaries = new Map<string, { data: Buffer; mime_type: string }>();

export async function getDbBlogMediaList(): Promise<DbBlogMedia[]> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT id, filename, url, alt_text, caption, description, mime_type, size_bytes, created_at, updated_at
           FROM blog_media ORDER BY created_at DESC LIMIT 300`
        )) as any;
        return Array.isArray(rows) ? rows.map(parseMediaRow) : [];
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog media:', error);
    }
  }
  return [...memoryBlogMedia];
}

export async function getDbBlogMediaById(id: number): Promise<DbBlogMedia | null> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT id, filename, url, alt_text, caption, description, mime_type, size_bytes, created_at, updated_at
           FROM blog_media WHERE id = ? LIMIT 1`,
          [id]
        )) as any;
        return Array.isArray(rows) && rows.length > 0 ? parseMediaRow(rows[0]) : null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog media by id:', error);
    }
  }
  return memoryBlogMedia.find((m) => m.id === id) || null;
}

export async function getDbBlogMediaBinaryByFilename(
  filename: string
): Promise<{ data: Buffer; mime_type: string } | null> {
  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT data, mime_type FROM blog_media WHERE filename = ? AND data IS NOT NULL LIMIT 1`,
          [filename]
        )) as any;
        if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
          return {
            data: Buffer.isBuffer(rows[0].data) ? rows[0].data : Buffer.from(rows[0].data),
            mime_type: String(rows[0].mime_type || 'image/webp'),
          };
        }
        return null;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog media binary:', error);
    }
  }
  return memoryBlogMediaBinaries.get(filename) || null;
}

export async function createDbBlogMedia(input: {
  filename: string;
  url: string;
  alt_text: string;
  caption: string;
  description: string;
  mime_type: string;
  size_bytes: number;
  data?: Buffer;
}): Promise<DbBlogMedia> {
  const db = getPool();
  if (db) {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const [result] = (await connection.query(
        `INSERT INTO blog_media (filename, url, alt_text, caption, description, mime_type, size_bytes, data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.filename,
          input.url,
          input.alt_text,
          input.caption,
          input.description,
          input.mime_type,
          input.size_bytes,
          input.data || null,
        ]
      )) as any;
      const inserted = await getDbBlogMediaById(Number(result.insertId));
      if (inserted) return inserted;
    } finally {
      connection.release();
    }
  }

  const now = new Date().toISOString();
  const created: DbBlogMedia = {
    id: localBlogMediaIdCounter++,
    filename: input.filename,
    url: input.url,
    alt_text: input.alt_text,
    caption: input.caption,
    description: input.description,
    mime_type: input.mime_type,
    size_bytes: input.size_bytes,
    created_at: now,
    updated_at: now,
  };
  if (input.data) {
    memoryBlogMediaBinaries.set(input.filename, {
      data: input.data,
      mime_type: input.mime_type,
    });
  }
  memoryBlogMedia.unshift(created);
  return created;
}

export async function updateDbBlogMedia(
  id: number,
  input: {
    alt_text?: string;
    caption?: string;
    description?: string;
  }
): Promise<DbBlogMedia | null> {
  const existing = await getDbBlogMediaById(id);
  if (!existing) return null;

  const altText = input.alt_text !== undefined ? input.alt_text : existing.alt_text;
  const caption = input.caption !== undefined ? input.caption : existing.caption;
  const description = input.description !== undefined ? input.description : existing.description;

  const db = getPool();
  if (db) {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.query(
        `UPDATE blog_media SET alt_text = ?, caption = ?, description = ? WHERE id = ?`,
        [altText, caption, description, id]
      );
      return await getDbBlogMediaById(id);
    } finally {
      connection.release();
    }
  }

  const idx = memoryBlogMedia.findIndex((m) => m.id === id);
  if (idx !== -1) {
    memoryBlogMedia[idx] = {
      ...existing,
      alt_text: altText,
      caption,
      description,
      updated_at: new Date().toISOString(),
    };
    return memoryBlogMedia[idx];
  }
  return null;
}

export async function deleteDbBlogMedia(id: number): Promise<DbBlogMedia | null> {
  const existing = await getDbBlogMediaById(id);
  if (!existing) return null;

  const db = getPool();
  if (db) {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.query(`DELETE FROM blog_media WHERE id = ?`, [id]);
      return existing;
    } finally {
      connection.release();
    }
  }

  const idx = memoryBlogMedia.findIndex((m) => m.id === id);
  if (idx !== -1) {
    memoryBlogMedia.splice(idx, 1);
  }
  return existing;
}

// ==============================================================================
// DISTRIBUTED STATE HELPERS (MySQL-backed Rate Limits, Persistent Cache, Crawls & GSC)
// ==============================================================================

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function consumeDistributedRateLimitBucket(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  cost: number = 1
): Promise<{ success: boolean; limit: number; remaining: number; resetMs: number } | null> {
  const db = getPool();
  if (!db) return null;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    const now = Date.now();
    try {
      await connection.beginTransaction();
      const [rows] = (await connection.execute(
        `SELECT hits, window_reset_at FROM rate_limit_buckets WHERE bucket_key = ? FOR UPDATE`,
        [bucketKey.slice(0, 190)]
      )) as any;

      let hits = 0;
      let windowResetAt = now + windowMs;

      if (rows && rows.length > 0) {
        const rowReset = Number(rows[0].window_reset_at) || 0;
        if (rowReset > now) {
          hits = Number(rows[0].hits) || 0;
          windowResetAt = rowReset;
        }
      }

      if (hits + cost > maxRequests) {
        await connection.commit();
        return {
          success: false,
          limit: maxRequests,
          remaining: Math.max(0, maxRequests - hits),
          resetMs: Math.max(1000, windowResetAt - now),
        };
      }

      const newHits = hits + cost;
      await connection.execute(
        `INSERT INTO rate_limit_buckets (bucket_key, hits, window_reset_at, cooldown_until)
         VALUES (?, ?, ?, 0)
         ON DUPLICATE KEY UPDATE hits = VALUES(hits), window_reset_at = VALUES(window_reset_at)`,
        [bucketKey.slice(0, 190), newHits, windowResetAt]
      );
      await connection.commit();

      return {
        success: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - newHits),
        resetMs: Math.max(1000, windowResetAt - now),
      };
    } catch (txErr) {
      await connection.rollback().catch(() => {});
      throw txErr;
    } finally {
      connection.release();
    }
  } catch (err) {
    console.error('[DB Distributed Rate Limit Fallback]:', err);
    return null;
  }
}

export async function reserveDistributedGuestQuota(
  ip: string,
  count: number,
  maxBatchAudits: number,
  cooldownDurationMs: number
): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  cooldownSeconds: number;
} | null> {
  const db = getPool();
  if (!db) return null;

  const bucketKey = `guest_quota:${ip.slice(0, 170)}`;
  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    const now = Date.now();
    try {
      await connection.beginTransaction();
      const [rows] = (await connection.execute(
        `SELECT hits, window_reset_at, cooldown_until FROM rate_limit_buckets WHERE bucket_key = ? FOR UPDATE`,
        [bucketKey]
      )) as any;

      let usedCount = 0;
      let cooldownUntil = 0;

      if (rows && rows.length > 0) {
        usedCount = Number(rows[0].hits) || 0;
        cooldownUntil = Number(rows[0].cooldown_until) || 0;
        if (cooldownUntil > 0 && now >= cooldownUntil) {
          usedCount = 0;
          cooldownUntil = 0;
        }
      }

      if (cooldownUntil > 0 && now < cooldownUntil) {
        await connection.commit();
        return {
          allowed: false,
          used: usedCount,
          limit: maxBatchAudits,
          remaining: 0,
          cooldownSeconds: Math.ceil((cooldownUntil - now) / 1000),
        };
      }

      if (count <= 0) {
        await connection.commit();
        return {
          allowed: true,
          used: usedCount,
          limit: maxBatchAudits,
          remaining: Math.max(0, maxBatchAudits - usedCount),
          cooldownSeconds: 0,
        };
      }

      if (usedCount + count > maxBatchAudits) {
        await connection.commit();
        return {
          allowed: false,
          used: usedCount,
          limit: maxBatchAudits,
          remaining: Math.max(0, maxBatchAudits - usedCount),
          cooldownSeconds: 0,
        };
      }

      const nextUsed = usedCount + count;
      const nextCooldown = nextUsed >= maxBatchAudits ? now + cooldownDurationMs : 0;

      await connection.execute(
        `INSERT INTO rate_limit_buckets (bucket_key, hits, window_reset_at, cooldown_until)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE hits = VALUES(hits), window_reset_at = VALUES(window_reset_at), cooldown_until = VALUES(cooldown_until)`,
        [bucketKey, nextUsed, now, nextCooldown]
      );
      await connection.commit();

      return {
        allowed: true,
        used: nextUsed,
        limit: maxBatchAudits,
        remaining: Math.max(0, maxBatchAudits - nextUsed),
        cooldownSeconds: nextCooldown > 0 ? Math.ceil(cooldownDurationMs / 1000) : 0,
      };
    } catch (txErr) {
      await connection.rollback().catch(() => {});
      throw txErr;
    } finally {
      connection.release();
    }
  } catch (err) {
    console.error('[DB Distributed Guest Quota Fallback]:', err);
    return null;
  }
}

export async function refundDistributedGuestQuota(ip: string, count: number): Promise<boolean> {
  if (count <= 0) return true;
  const db = getPool();
  if (!db) return false;

  const bucketKey = `guest_quota:${ip.slice(0, 170)}`;
  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = (await connection.execute(
        `SELECT hits FROM rate_limit_buckets WHERE bucket_key = ? FOR UPDATE`,
        [bucketKey]
      )) as any;
      if (rows && rows.length > 0) {
        const nextUsed = Math.max(0, (Number(rows[0].hits) || 0) - count);
        await connection.execute(
          `UPDATE rate_limit_buckets SET hits = ?, cooldown_until = 0, window_reset_at = ? WHERE bucket_key = ?`,
          [nextUsed, Date.now(), bucketKey]
        );
      }
      await connection.commit();
      return true;
    } catch (txErr) {
      await connection.rollback().catch(() => {});
      throw txErr;
    } finally {
      connection.release();
    }
  } catch {
    return false;
  }
}

export async function getPersistentCachedUrlAudit(
  normalizedUrl: string
): Promise<{ audit: any; bodyText: string | null } | null> {
  const db = getPool();
  if (!db) return null;

  const urlHash = sha256Hex(normalizedUrl);
  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const [rows] = (await connection.execute(
        `SELECT audit_json, body_text, expires_at FROM url_audit_cache WHERE url_hash = ? LIMIT 1`,
        [urlHash]
      )) as any;
      if (!rows || rows.length === 0) return null;
      const row = rows[0];
      if (Number(row.expires_at) < Date.now()) {
        await connection.execute(`DELETE FROM url_audit_cache WHERE url_hash = ?`, [urlHash]).catch(() => {});
        return null;
      }
      return {
        audit: JSON.parse(row.audit_json),
        bodyText: row.body_text || null,
      };
    } finally {
      connection.release();
    }
  } catch {
    return null;
  }
}

export async function setPersistentCachedUrlAudit(
  normalizedUrl: string,
  audit: unknown,
  bodyText: string,
  ttlMs: number = 6 * 60 * 60 * 1000
): Promise<void> {
  const db = getPool();
  if (!db) return;

  const urlHash = sha256Hex(normalizedUrl);
  const expiresAt = Date.now() + ttlMs;
  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.execute(
        `INSERT INTO url_audit_cache (url_hash, normalized_url, audit_json, body_text, expires_at)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           audit_json = VALUES(audit_json),
           body_text = VALUES(body_text),
           expires_at = VALUES(expires_at)`,
        [
          urlHash,
          normalizedUrl.slice(0, 760),
          JSON.stringify(audit),
          (bodyText || '').slice(0, 120000),
          expiresAt,
        ]
      );
    } finally {
      connection.release();
    }
  } catch (err) {
    console.error('[DB URL Audit Cache Error]:', err);
  }
}

export async function getPersistentCachedSerpResult(
  keyword: string,
  gl: string = 'us'
): Promise<any | null> {
  const normalizedQuery = keyword.trim().toLowerCase().replace(/\s+/g, ' ');
  const normalizedGl = (gl || 'us').trim().toLowerCase();
  const cacheKey = `${normalizedQuery}::${normalizedGl}`;
  const queryHash = sha256Hex(cacheKey);
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT result_json, expires_at FROM serp_query_cache WHERE query_hash = ? LIMIT 1`,
          [queryHash]
        )) as any;
        if (!rows || rows.length === 0) return null;
        const row = rows[0];
        if (Number(row.expires_at) < Date.now()) {
          await connection.execute(`DELETE FROM serp_query_cache WHERE query_hash = ?`, [queryHash]).catch(() => {});
          return null;
        }
        return JSON.parse(row.result_json);
      } finally {
        connection.release();
      }
    } catch {
      return null;
    }
  }

  const mem = memorySerpCache.get(queryHash);
  if (!mem) return null;
  if (mem.expiresAt < Date.now()) {
    memorySerpCache.delete(queryHash);
    return null;
  }
  return mem.payload;
}

export async function setPersistentCachedSerpResult(
  keyword: string,
  gl: string,
  provider: string,
  payload: unknown,
  ttlMs: number = 72 * 60 * 60 * 1000
): Promise<void> {
  const normalizedQuery = keyword.trim().toLowerCase().replace(/\s+/g, ' ');
  const normalizedGl = (gl || 'us').trim().toLowerCase();
  const cacheKey = `${normalizedQuery}::${normalizedGl}`;
  const queryHash = sha256Hex(cacheKey);
  const expiresAt = Date.now() + ttlMs;
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO serp_query_cache (query_hash, normalized_query, country_code, provider, result_json, expires_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             provider = VALUES(provider),
             result_json = VALUES(result_json),
             expires_at = VALUES(expires_at)`,
          [
            queryHash,
            normalizedQuery.slice(0, 250),
            normalizedGl.slice(0, 10),
            provider.slice(0, 32),
            JSON.stringify(payload),
            expiresAt,
          ]
        );
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error('[DB SERP Cache Error]:', err);
    }
    return;
  }

  memorySerpCache.set(queryHash, { payload, expiresAt });
}

export async function saveCrawlJobRecord(job: {
  id: string;
  user_email?: string | null;
  seed_url: string;
  status: string;
  pages_crawled: number;
  orphans_count: number;
  broken_count: number;
  duplicates_count: number;
  summary_json: string;
}): Promise<boolean> {
  const db = getPool();
  if (!db) return false;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.execute(
        `INSERT INTO crawl_jobs (id, user_email, seed_url, status, pages_crawled, orphans_count, broken_count, duplicates_count, summary_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          job.id.slice(0, 64),
          job.user_email ?? null,
          job.seed_url.slice(0, 760),
          job.status.slice(0, 20),
          job.pages_crawled,
          job.orphans_count,
          job.broken_count,
          job.duplicates_count,
          job.summary_json,
        ]
      );
      return true;
    } finally {
      connection.release();
    }
  } catch (err) {
    console.error('[DB Error] Failed to save crawl job:', err);
    return false;
  }
}

export async function saveUserGscToken(data: {
  user_email: string;
  encrypted_refresh_token: string;
  encrypted_access_token?: string | null;
  expires_at: number;
  scope?: string | null;
}): Promise<boolean> {
  const db = getPool();
  if (!db) return false;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.execute(
        `INSERT INTO user_gsc_tokens (user_email, encrypted_refresh_token, encrypted_access_token, expires_at, scope)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           encrypted_refresh_token = VALUES(encrypted_refresh_token),
           encrypted_access_token = VALUES(encrypted_access_token),
           expires_at = VALUES(expires_at),
           scope = VALUES(scope)`,
        [
          data.user_email,
          data.encrypted_refresh_token,
          data.encrypted_access_token ?? null,
          data.expires_at,
          data.scope ?? null,
        ]
      );
      return true;
    } finally {
      connection.release();
    }
  } catch (err) {
    console.error('[DB Error] Failed to save GSC tokens:', err);
    return false;
  }
}

export async function getUserGscToken(email: string): Promise<{
  user_email: string;
  encrypted_refresh_token: string;
  encrypted_access_token: string | null;
  expires_at: number;
  scope: string | null;
} | null> {
  const db = getPool();
  if (!db) return null;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const [rows] = (await connection.execute(
        `SELECT user_email, encrypted_refresh_token, encrypted_access_token, expires_at, scope FROM user_gsc_tokens WHERE user_email = ? LIMIT 1`,
        [email]
      )) as any;
      if (!rows || rows.length === 0) return null;
      return {
        user_email: rows[0].user_email,
        encrypted_refresh_token: rows[0].encrypted_refresh_token,
        encrypted_access_token: rows[0].encrypted_access_token,
        expires_at: Number(rows[0].expires_at) || 0,
        scope: rows[0].scope || null,
      };
    } finally {
      connection.release();
    }
  } catch {
    return null;
  }
}

export async function deleteUserGscToken(email: string): Promise<boolean> {
  const db = getPool();
  if (!db) return false;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      await connection.execute(`DELETE FROM user_gsc_tokens WHERE user_email = ?`, [email]);
      return true;
    } finally {
      connection.release();
    }
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Blog Analytics Engine (Views, Unique Visitors, Read Completion, Helpful Votes)
// ---------------------------------------------------------------------------

export type BlogAnalyticsEventType =
  | 'view'
  | 'read_complete'
  | 'helpful_yes'
  | 'helpful_no';

export interface BlogPostStatsItem {
  slug: string;
  views_count: number;
  unique_visitors: number;
  reads_completed: number;
  helpful_yes: number;
  helpful_no: number;
  last_viewed_at: string | null;
}

export interface BlogDailyTrendPoint {
  date: string;
  views: number;
  uniqueVisitors: number;
  readsCompleted: number;
}

export interface AdminBlogAnalyticsSummary {
  totals: {
    totalViews: number;
    totalUniqueVisitors: number;
    totalReadsCompleted: number;
    completionRatePct: number;
    totalHelpfulYes: number;
    totalHelpfulNo: number;
    helpfulRatePct: number;
  };
  bySlug: Record<string, BlogPostStatsItem>;
  dailyTrend: BlogDailyTrendPoint[];
}

const memoryBlogStats = new Map<string, BlogPostStatsItem>();
const memoryBlogDailyStats = new Map<string, { slug: string; stat_date: string; views_count: number; unique_visitors: number; reads_completed: number }>();

const globalForBlogDedup = globalThis as unknown as {
  analyzeSerpBlogVisitorDedup?: { date: string; keys: Set<string> };
};

function checkAndMarkDailyVisitor(slug: string, visitorHash: string): { isNewUnique: boolean; dateStr: string } {
  const todayStr = new Date().toISOString().slice(0, 10);
  if (
    !globalForBlogDedup.analyzeSerpBlogVisitorDedup ||
    globalForBlogDedup.analyzeSerpBlogVisitorDedup.date !== todayStr
  ) {
    globalForBlogDedup.analyzeSerpBlogVisitorDedup = {
      date: todayStr,
      keys: new Set<string>(),
    };
  }
  const bucket = globalForBlogDedup.analyzeSerpBlogVisitorDedup;
  const dedupKey = `${slug}::${visitorHash}`;
  if (bucket.keys.has(dedupKey)) {
    return { isNewUnique: false, dateStr: todayStr };
  }
  if (bucket.keys.size > 25000) {
    bucket.keys.clear();
  }
  bucket.keys.add(dedupKey);
  return { isNewUnique: true, dateStr: todayStr };
}

/**
 * Records a blog analytics event (`view`, `read_complete`, `helpful_yes`, `helpful_no`).
 */
export async function recordBlogAnalyticsEvent(params: {
  slug: string;
  eventType: BlogAnalyticsEventType;
  visitorHash: string;
}): Promise<boolean> {
  const safeSlug = params.slug.trim().toLowerCase().slice(0, 191);
  if (!safeSlug) return false;

  const isView = params.eventType === 'view';
  const isReadComplete = params.eventType === 'read_complete';
  const isHelpfulYes = params.eventType === 'helpful_yes';
  const isHelpfulNo = params.eventType === 'helpful_no';

  const { isNewUnique, dateStr } = isView
    ? checkAndMarkDailyVisitor(safeSlug, params.visitorHash)
    : { isNewUnique: false, dateStr: new Date().toISOString().slice(0, 10) };

  const viewDelta = isView ? 1 : 0;
  const uniqueDelta = isView && isNewUnique ? 1 : 0;
  const readDelta = isReadComplete ? 1 : 0;
  const yesDelta = isHelpfulYes ? 1 : 0;
  const noDelta = isHelpfulNo ? 1 : 0;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        await connection.execute(
          `INSERT INTO blog_post_stats
            (slug, views_count, unique_visitors, reads_completed, helpful_yes, helpful_no, last_viewed_at)
           VALUES (?, ?, ?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             views_count = views_count + VALUES(views_count),
             unique_visitors = unique_visitors + VALUES(unique_visitors),
             reads_completed = reads_completed + VALUES(reads_completed),
             helpful_yes = helpful_yes + VALUES(helpful_yes),
             helpful_no = helpful_no + VALUES(helpful_no),
             last_viewed_at = IF(VALUES(views_count) > 0, NOW(), last_viewed_at)`,
          [safeSlug, viewDelta, uniqueDelta, readDelta, yesDelta, noDelta]
        );

        if (viewDelta > 0 || readDelta > 0) {
          await connection.execute(
            `INSERT INTO blog_analytics_daily
              (slug, stat_date, views_count, unique_visitors, reads_completed)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               views_count = views_count + VALUES(views_count),
               unique_visitors = unique_visitors + VALUES(unique_visitors),
               reads_completed = reads_completed + VALUES(reads_completed)`,
            [safeSlug, dateStr, viewDelta, uniqueDelta, readDelta]
          );
        }
        return true;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to record blog analytics event:', error);
    }
  }

  // In-memory fallback
  const existing = memoryBlogStats.get(safeSlug) || {
    slug: safeSlug,
    views_count: 0,
    unique_visitors: 0,
    reads_completed: 0,
    helpful_yes: 0,
    helpful_no: 0,
    last_viewed_at: null,
  };
  existing.views_count += viewDelta;
  existing.unique_visitors += uniqueDelta;
  existing.reads_completed += readDelta;
  existing.helpful_yes += yesDelta;
  existing.helpful_no += noDelta;
  if (viewDelta > 0) existing.last_viewed_at = new Date().toISOString();
  memoryBlogStats.set(safeSlug, existing);

  if (viewDelta > 0 || readDelta > 0) {
    const dailyKey = `${safeSlug}::${dateStr}`;
    const dailyExisting = memoryBlogDailyStats.get(dailyKey) || {
      slug: safeSlug,
      stat_date: dateStr,
      views_count: 0,
      unique_visitors: 0,
      reads_completed: 0,
    };
    dailyExisting.views_count += viewDelta;
    dailyExisting.unique_visitors += uniqueDelta;
    dailyExisting.reads_completed += readDelta;
    memoryBlogDailyStats.set(dailyKey, dailyExisting);
  }

  return true;
}

/**
 * Fetches aggregate stats for a single post (used on public /blog/[slug]).
 */
export async function getBlogPostPublicStats(slug: string): Promise<BlogPostStatsItem> {
  const safeSlug = (slug || '').trim().toLowerCase();
  const empty: BlogPostStatsItem = {
    slug: safeSlug,
    views_count: 0,
    unique_visitors: 0,
    reads_completed: 0,
    helpful_yes: 0,
    helpful_no: 0,
    last_viewed_at: null,
  };
  if (!safeSlug) return empty;

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.execute(
          `SELECT slug, views_count, unique_visitors, reads_completed, helpful_yes, helpful_no, last_viewed_at
           FROM blog_post_stats WHERE slug = ? LIMIT 1`,
          [safeSlug]
        )) as any;
        const r = rows?.[0];
        if (!r) return empty;
        return {
          slug: String(r.slug),
          views_count: Number(r.views_count || 0),
          unique_visitors: Number(r.unique_visitors || 0),
          reads_completed: Number(r.reads_completed || 0),
          helpful_yes: Number(r.helpful_yes || 0),
          helpful_no: Number(r.helpful_no || 0),
          last_viewed_at: r.last_viewed_at ? new Date(r.last_viewed_at).toISOString() : null,
        };
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog post public stats:', error);
    }
  }

  return memoryBlogStats.get(safeSlug) || empty;
}

/**
 * Returns per-slug blog stats keyed by slug for fast lookup across /blog listing and Admin Studio.
 */
export async function getAllBlogStatsMap(): Promise<Record<string, BlogPostStatsItem>> {
  const map: Record<string, BlogPostStatsItem> = {};
  const db = getPool();

  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT slug, views_count, unique_visitors, reads_completed, helpful_yes, helpful_no, last_viewed_at
           FROM blog_post_stats`
        )) as any;
        for (const r of Array.isArray(rows) ? rows : []) {
          const item: BlogPostStatsItem = {
            slug: String(r.slug),
            views_count: Number(r.views_count || 0),
            unique_visitors: Number(r.unique_visitors || 0),
            reads_completed: Number(r.reads_completed || 0),
            helpful_yes: Number(r.helpful_yes || 0),
            helpful_no: Number(r.helpful_no || 0),
            last_viewed_at: r.last_viewed_at ? new Date(r.last_viewed_at).toISOString() : null,
          };
          map[item.slug] = item;
        }
        return map;
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch all blog stats:', error);
    }
  }

  for (const [k, v] of memoryBlogStats.entries()) {
    map[k] = v;
  }
  return map;
}

/**
 * Aggregates full Blog Analytics KPIs and 14-day trend for Admin Blog Studio.
 */
export async function getAdminBlogAnalyticsSummary(): Promise<AdminBlogAnalyticsSummary> {
  const bySlug = await getAllBlogStatsMap();

  let totalViews = 0;
  let totalUniqueVisitors = 0;
  let totalReadsCompleted = 0;
  let totalHelpfulYes = 0;
  let totalHelpfulNo = 0;

  for (const item of Object.values(bySlug)) {
    totalViews += item.views_count;
    totalUniqueVisitors += item.unique_visitors;
    totalReadsCompleted += item.reads_completed;
    totalHelpfulYes += item.helpful_yes;
    totalHelpfulNo += item.helpful_no;
  }

  const completionRatePct =
    totalViews > 0 ? Math.min(100, Math.round((totalReadsCompleted / totalViews) * 100)) : 0;
  const totalFeedback = totalHelpfulYes + totalHelpfulNo;
  const helpfulRatePct =
    totalFeedback > 0 ? Math.round((totalHelpfulYes / totalFeedback) * 100) : 0;

  const dailyMap = new Map<string, BlogDailyTrendPoint>();
  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, views: 0, uniqueVisitors: 0, readsCompleted: 0 });
  }

  const db = getPool();
  if (db) {
    try {
      await initDatabaseTables();
      const connection = await db.getConnection();
      try {
        const [rows] = (await connection.query(
          `SELECT DATE_FORMAT(stat_date, '%Y-%m-%d') AS dt,
                  SUM(views_count) AS views,
                  SUM(unique_visitors) AS uniq,
                  SUM(reads_completed) AS reads_cnt
           FROM blog_analytics_daily
           WHERE stat_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
           GROUP BY stat_date
           ORDER BY stat_date ASC`
        )) as any;
        for (const r of Array.isArray(rows) ? rows : []) {
          const dt = String(r.dt);
          if (dailyMap.has(dt)) {
            dailyMap.set(dt, {
              date: dt,
              views: Number(r.views || 0),
              uniqueVisitors: Number(r.uniq || 0),
              readsCompleted: Number(r.reads_cnt || 0),
            });
          }
        }
      } finally {
        connection.release();
      }
    } catch (error) {
      console.error('[DB Error] Failed to fetch blog daily analytics trend:', error);
    }
  } else {
    for (const d of memoryBlogDailyStats.values()) {
      const entry = dailyMap.get(d.stat_date);
      if (entry) {
        entry.views += d.views_count;
        entry.uniqueVisitors += d.unique_visitors;
        entry.readsCompleted += d.reads_completed;
      }
    }
  }

  return {
    totals: {
      totalViews,
      totalUniqueVisitors,
      totalReadsCompleted,
      completionRatePct,
      totalHelpfulYes,
      totalHelpfulNo,
      helpfulRatePct,
    },
    bySlug,
    dailyTrend: Array.from(dailyMap.values()),
  };
}

export async function getPersistentCachedDomainAuthorities(
  hosts: string[]
): Promise<Map<string, any>> {
  const map = new Map<string, any>();
  const cleanHosts = Array.from(
    new Set(hosts.map((h) => h.trim().toLowerCase()).filter(Boolean))
  ).slice(0, 100);
  if (cleanHosts.length === 0) return map;

  const db = getPool();
  if (!db) return map;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const placeholders = cleanHosts.map(() => '?').join(', ');
      const [rows] = (await connection.execute(
        `SELECT host_key, result_json, expires_at FROM domain_authority_cache WHERE host_key IN (${placeholders})`,
        cleanHosts
      )) as any;

      const now = Date.now();
      const expiredHosts: string[] = [];
      for (const row of Array.isArray(rows) ? rows : []) {
        const hostKey = String(row.host_key || '').toLowerCase();
        if (!hostKey) continue;
        if (Number(row.expires_at) < now) {
          expiredHosts.push(hostKey);
          continue;
        }
        try {
          map.set(hostKey, JSON.parse(row.result_json));
        } catch {
          // Ignore malformed JSON cache rows
        }
      }

      if (expiredHosts.length > 0) {
        const delPlaceholders = expiredHosts.map(() => '?').join(', ');
        await connection
          .execute(`DELETE FROM domain_authority_cache WHERE host_key IN (${delPlaceholders})`, expiredHosts)
          .catch(() => {});
      }
    } finally {
      connection.release();
    }
  } catch {
    // Fail open if MySQL is temporarily unavailable
  }

  return map;
}

export async function setPersistentCachedDomainAuthorities(
  entries: Array<{ host: string; info: unknown }>,
  ttlMs: number = 7 * 24 * 60 * 60 * 1000
): Promise<void> {
  if (entries.length === 0) return;
  const db = getPool();
  if (!db) return;

  const expiresAt = Date.now() + ttlMs;
  const deduped = new Map<string, string>();
  for (const entry of entries) {
    const hostKey = entry.host.trim().toLowerCase().slice(0, 250);
    if (!hostKey) continue;
    deduped.set(hostKey, JSON.stringify(entry.info));
  }
  if (deduped.size === 0) return;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const valueRows = Array.from(deduped.entries());
      const placeholders = valueRows.map(() => '(?, ?, ?)').join(', ');
      const params: Array<string | number> = [];
      for (const [hostKey, jsonStr] of valueRows) {
        params.push(hostKey, jsonStr, expiresAt);
      }
      await connection.execute(
        `INSERT INTO domain_authority_cache (host_key, result_json, expires_at)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE
           result_json = VALUES(result_json),
           expires_at = VALUES(expires_at)`,
        params
      );
    } finally {
      connection.release();
    }
  } catch (err) {
    console.error('[DB Domain Authority Cache Error]:', err);
  }
}

export async function peekDistributedRateLimitBucket(
  bucketKey: string,
  maxRequests: number
): Promise<{ used: number; remaining: number; limit: number } | null> {
  const db = getPool();
  if (!db) return null;

  try {
    await initDatabaseTables();
    const connection = await db.getConnection();
    try {
      const [rows] = (await connection.execute(
        `SELECT hits, window_reset_at FROM rate_limit_buckets WHERE bucket_key = ? LIMIT 1`,
        [bucketKey.slice(0, 190)]
      )) as any;
      if (!rows || rows.length === 0 || Number(rows[0].window_reset_at || 0) <= Date.now()) {
        return { used: 0, remaining: maxRequests, limit: maxRequests };
      }
      const hits = Math.max(0, Number(rows[0].hits) || 0);
      return {
        used: hits,
        remaining: Math.max(0, maxRequests - hits),
        limit: maxRequests,
      };
    } finally {
      connection.release();
    }
  } catch {
    return null;
  }
}




