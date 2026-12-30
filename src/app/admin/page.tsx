'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { Tooltip } from '@/components/Tooltip';
import {
  Lock,
  LogIn,
  Key,
  Users,
  Activity,
  Zap,
  Star,
  MessageSquare,
  Mail,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Filter,
  ShieldCheck,
  Crown,
  UserCheck,
  UserX,
  Plus,
  RotateCcw,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  Download,
  ExternalLink,
  Sparkles,
  Check,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  Globe,
  Target,
  Layers,
  ArrowUpRight,
  ShieldAlert,
  Server,
  Cpu,
  Ban,
  AlertTriangle,
  Radio,
  Clock,
  ToggleLeft,
  ToggleRight,
  Megaphone,
  Save,
  Eye,
  EyeOff,
  Settings2,
  Wrench,
  Bot,
  Flame,
  Menu,
  X,
  LogOut,
  FileText,
  Trash2,
} from 'lucide-react';
import { AdminBlogManager } from '@/components/AdminBlogManager';
import type {
  AdminAiTokenUsageSummary,
  SiteConfigurations,
  AiFeatureKey,
  FeatureFlagsConfig,
  DailyGlobalAiUsageStats,
  ApiErrorSpikeStats,
  AdminGscOverview,
  DbAdminAuditLog,
} from '@/lib/db';

interface DbUser {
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
  daily_serp_credits_used?: number;
  daily_serp_credits_limit?: number;
  role?: 'user' | 'pro' | 'admin';
  status?: 'active' | 'suspended';
  last_credit_reset: string | Date;
  created_at: string | Date;
}

interface UserUsageRow {
  ip: string;
  sessionId: string;
  totalUses: number;
  toolBreakdown: Record<string, number>;
  lastUsedAt: string;
  urls: string[];
}

interface FeedbackRow {
  id: number;
  user_type: string;
  rating: number;
  category: string;
  message: string;
  email: string | null;
  ip_address: string;
  triage_status?: 'new' | 'reviewed' | 'resolved' | 'spam';
  admin_note?: string | null;
  triaged_at?: string | null;
  created_at: string;
}

function parseContactMessage(rawMessage: string) {
  let senderName = 'Anonymous';
  let targetUrl: string | null = null;
  let cleanMessage = rawMessage;

  const nameMatch = rawMessage.match(/^Name:\s*([^\n]+)/i);
  if (nameMatch) {
    senderName = nameMatch[1].trim();
  }

  const urlMatch = rawMessage.match(/Target URL:\s*([^\n]+)/i);
  if (urlMatch) {
    targetUrl = urlMatch[1].trim();
  }

  const messageMatch = rawMessage.match(/Message:\s*([\s\S]+)$/i);
  if (messageMatch) {
    cleanMessage = messageMatch[1].trim();
  }

  return { senderName, targetUrl, cleanMessage };
}

interface ChartToolItem {
  tool: string;
  count: number;
  percentage: number;
}

interface ChartTierItem {
  name: string;
  count: number;
  percentage: number;
  color: string;
}

interface ChartTimelineItem {
  date: string;
  count: number;
}

export interface MarketIntelligenceData {
  topDomains: { domain: string; count: number; percentage: number; lastAuditedAt: string }[];
  topKeywords: { keyword: string; count: number; avgScore: number; lastUsedAt: string }[];
  scoreDistribution: { range: string; label: string; count: number; percentage: number; color: string }[];
  recentSnapshots: {
    id: number;
    user_email: string;
    url: string;
    label: string | null;
    score: number;
    target_keyword: string | null;
    created_at: string | Date;
  }[];
  uniqueDomainsCount: number;
  uniqueKeywordsCount: number;
  platformAvgScore: number;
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

function formatGeminiModelLabel(modelId?: string): string {
  if (!modelId) return 'Gemini Flash AI';
  return modelId
    .replace(/^gemini-/i, 'Gemini ')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getLatencyStatus(ms: number | undefined | null) {
  if (ms === undefined || ms === null || ms < 0) {
    return {
      label: 'Offline / Failed',
      color: 'text-rose-600 dark:text-rose-400',
      bg: 'bg-rose-500',
      border: 'border-rose-500/30',
      bgSoft: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20',
    };
  }
  if (ms <= 50) {
    return {
      label: 'Optimal (<50ms)',
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500',
      border: 'border-emerald-500/30',
      bgSoft: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
    };
  }
  if (ms <= 200) {
    return {
      label: 'Moderate (50-200ms)',
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-500',
      border: 'border-amber-500/30',
      bgSoft: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20',
    };
  }
  return {
    label: 'Degraded (>200ms)',
    color: 'text-rose-600 dark:text-rose-400',
    bg: 'bg-rose-500',
    border: 'border-rose-500/30',
    bgSoft: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20',
  };
}

interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  level: 'banner_only' | 'strict_lock';
  expectedCompletion: string;
}

interface AdminData {
  summary: {
    totalVisitors: number;
    totalAuditsRun: number;
    topTool: string;
    avgRating: number;
    totalReviews: number;
    toolUsageCounts: Record<string, number>;
    totalRegisteredUsers: number;
    proUsersCount: number;
    freeUsersCount: number;
    activeUsersCount: number;
    suspendedUsersCount: number;
    uniqueDomainsCount?: number;
    uniqueKeywordsCount?: number;
    platformAvgScore?: number;
    waitlistCount?: number;
  };
  charts: {
    toolBreakdownChart: ChartToolItem[];
    userTierChart: ChartTierItem[];
    userStatusChart: { name: string; count: number; percentage: number; color: string }[];
    recentActivityTimeline: ChartTimelineItem[];
  };
  marketIntelligence?: MarketIntelligenceData;
  systemHealth?: SystemHealthData;
  securityIncidents?: DbSecurityIncident[];
  bannedIps?: DbBannedIp[];
  usersList: DbUser[];
  userTable: UserUsageRow[];
  feedbackTable: FeedbackRow[];
  waitlistEntries?: { id: number; email: string; source: string; status?: 'pending' | 'pro_granted'; created_at: string }[];
  siteConfig?: SiteConfigurations;
  aiTokenUsage?: AdminAiTokenUsageSummary;
  dailyGlobalAiUsage?: DailyGlobalAiUsageStats;
  apiErrorSpike?: ApiErrorSpikeStats;
  gscOverview?: AdminGscOverview;
  adminAuditLogs?: DbAdminAuditLog[];
  openPageRankConfigured?: boolean;
  openPageRankUsage?: {
    tier: string;
    monthlyDomainLimit: number;
    domainsUsed: number;
    domainsRemaining: number;
    resetsAt: string;
    requestsPerMinute: number;
  } | null;
  suspiciousBots?: SuspiciousBotInfo[];
}

export interface SuspiciousBotInfo {
  ip: string;
  callsLastMinute: number;
  peakCount: number;
  severity: 'high' | 'critical';
  details: string;
  detectedAt: string | Date;
  lastSeenAt: string | Date;
  isBanned: boolean;
  status: 'active_flood' | 'quarantined' | 'banned';
}

export type AdminTab = 'overview' | 'users' | 'ai_usage' | 'market' | 'security' | 'controls' | 'blog' | 'usage' | 'feedback' | 'waitlist' | 'audit_log';

export default function AdminPage() {
  const { data: session, status: authStatus } = useSession();
  const [adminKey, setAdminKey] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [adminData, setAdminData] = useState<AdminData | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('analyze_admin_sidebar_collapsed');
      if (saved !== null) {
        setIsSidebarCollapsed(saved === 'true');
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('analyze_admin_sidebar_collapsed', String(next));
      } catch {
        // Ignore localStorage errors
      }
      return next;
    });
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'pro' | 'free' | 'suspended'>('all');
  const [selectedToolFilter, setSelectedToolFilter] = useState('All');
  const [feedbackSubTab, setFeedbackSubTab] = useState<'all' | 'contact' | 'feedback'>('all');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'all' | 'new' | 'reviewed' | 'resolved' | 'spam'>('all');
  const [triagingFeedbackId, setTriagingFeedbackId] = useState<number | null>(null);
  const [confirmDeleteFeedbackId, setConfirmDeleteFeedbackId] = useState<number | null>(null);
  const [noteModalFeedback, setNoteModalFeedback] = useState<FeedbackRow | null>(null);
  const [feedbackNoteInput, setFeedbackNoteInput] = useState('');
  const [auditLogActionFilter, setAuditLogActionFilter] = useState<string>('ALL');
  const [actionInProgressEmail, setActionInProgressEmail] = useState<string | null>(null);

  // User Management Role Menu, Bulk Selection & Custom Quota Modal State
  const [openRoleMenuEmail, setOpenRoleMenuEmail] = useState<string | null>(null);
  const [selectedUserEmails, setSelectedUserEmails] = useState<string[]>([]);
  const [isRunningBulkAction, setIsRunningBulkAction] = useState(false);
  const [grantingWaitlistEmail, setGrantingWaitlistEmail] = useState<string | null>(null);
  const [creditModalUser, setCreditModalUser] = useState<{
    email: string;
    currentAiLimit: number;
    currentAuditLimit: number;
    currentSerpLimit: number;
  } | null>(null);
  const [customLimitInput, setCustomLimitInput] = useState<number>(5);
  const [customAuditLimitInput, setCustomAuditLimitInput] = useState<number>(20);
  const [customSerpLimitInput, setCustomSerpLimitInput] = useState<number>(5);
  const [isSubmittingCreditModal, setIsSubmittingCreditModal] = useState(false);

  // Security & Blacklist Form State
  const [newBanIp, setNewBanIp] = useState('');
  const [newBanReason, setNewBanReason] = useState('');
  const [isBanningIp, setIsBanningIp] = useState(false);
  const [actionIpMap, setActionIpMap] = useState<Record<string, boolean>>({});
  const [confirmUnbanIp, setConfirmUnbanIp] = useState<string | null>(null);
  const [selectedSeverityFilter, setSelectedSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');

  // Live Site Controls State
  const [liveConfig, setLiveConfig] = useState<SiteConfigurations>({
    maintenance: { enabled: false, title: 'Scheduled Platform Maintenance', message: '', level: 'banner_only', expectedCompletion: '' },
    announcement: { enabled: true, badge: 'Public Beta', text: '', linkText: 'Start Free Audit', linkUrl: '/audit', variant: 'info', dismissable: true },
    credits: { freeUserDailyCredits: 5, proUserDailyCredits: 50, freeUserDailySerpCredits: 5, proUserDailySerpCredits: 50 },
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
  });
  const [applyToExistingFreeUsers, setApplyToExistingFreeUsers] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Track Unsaved Changes in Site Controls
  const isConfigDirty = useMemo(() => {
    if (!adminData?.siteConfig) return false;
    return JSON.stringify(liveConfig) !== JSON.stringify(adminData.siteConfig);
  }, [liveConfig, adminData?.siteConfig]);
  const isConfigDirtyRef = React.useRef(false);
  useEffect(() => {
    isConfigDirtyRef.current = isConfigDirty;
  }, [isConfigDirty]);

  // Auto-Sync Telemetry & Threats (15-second background poll)
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [isProbingHealth, setIsProbingHealth] = useState(false);
  const [, setLastSyncedTime] = useState<Date | null>(null);

  const handleForceHealthProbe = async () => {
    if (!adminKey || isProbingHealth) return;
    setIsProbingHealth(true);
    try {
      const res = await fetch('/api/admin/data?forceHealth=1', {
        headers: { 'x-admin-key': adminKey },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to probe live health.');
      setAdminData(data);
      setLastSyncedTime(new Date());
      showToast(
        `Live probe completed: Gemini ${data.systemHealth?.services?.geminiLive ? 'Online' : 'Offline'}, DB ${data.systemHealth?.dbPingMs ?? -1}ms.`
      );
    } catch (err: any) {
      showToast(err.message || 'Live health probe failed.', 'error');
    } finally {
      setIsProbingHealth(false);
    }
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const fetchAdminData = async (keyToUse: string) => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/admin/data', {
        headers: { 'x-admin-key': keyToUse },
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to authenticate admin key.');
      }

      setAdminData(data);
      if (data.siteConfig) {
        setLiveConfig(data.siteConfig);
      }
      setIsAuthenticated(true);
      setLastSyncedTime(new Date());
      sessionStorage.setItem('analyze_admin_key', keyToUse);
      try { localStorage.removeItem('analyze_admin_key'); } catch {}
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred while loading admin panel.');
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  // Silent background fetch for real-time telemetry & threats without triggering full-page loading state
  const fetchAdminDataSilently = async (keyToUse: string) => {
    if (!keyToUse) return;
    setIsAutoSyncing(true);
    try {
      const res = await fetch('/api/admin/data', {
        headers: { 'x-admin-key': keyToUse },
      });
      if (res.ok) {
        const data = await res.json();
        setAdminData(data);
        if (data.siteConfig && !isConfigDirtyRef.current) {
          setLiveConfig(data.siteConfig);
        }
        setLastSyncedTime(new Date());
      }
    } catch {
      // Silent error catching prevents admin form disruptions during typing/auditing
    } finally {
      setIsAutoSyncing(false);
    }
  };

  // Save Live Site Config
  const handleSaveSiteConfig = async () => {
    setIsSavingConfig(true);
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
        body: JSON.stringify({ action: 'UPDATE_SITE_CONFIG', siteConfig: liveConfig, applyToExistingFreeUsers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save site config.');
      showToast('Live site configuration saved successfully.');
      if (data.siteConfig) {
        setLiveConfig(data.siteConfig);
        setAdminData((prev) => prev ? { ...prev, siteConfig: data.siteConfig } : null);
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to save configuration.', 'error');
    } finally {
      setIsSavingConfig(false);
    }
  };

  useEffect(() => {
    if (authStatus === 'loading') return;
    if (!session?.user?.email) return;

    const savedKey = sessionStorage.getItem('analyze_admin_key') || localStorage.getItem('analyze_admin_key');
    if (savedKey) {
      setAdminKey(savedKey);
      fetchAdminData(savedKey);
      sessionStorage.setItem('analyze_admin_key', savedKey);
      try { localStorage.removeItem('analyze_admin_key'); } catch {}
    }
  }, [session, authStatus]);

  // 15-second background auto-refresh interval for telemetry & threat radar
  useEffect(() => {
    if (!isAuthenticated || !adminKey || !autoSyncEnabled) return;

    const interval = setInterval(() => {
      fetchAdminDataSilently(adminKey);
    }, 15000);

    return () => clearInterval(interval);
  }, [isAuthenticated, adminKey, autoSyncEnabled]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKey.trim()) return;
    fetchAdminData(adminKey.trim());
  };

  const handleLogout = () => {
    sessionStorage.removeItem('analyze_admin_key');
    try { localStorage.removeItem('analyze_admin_key'); } catch {}
    setIsAuthenticated(false);
    setAdminData(null);
    setAdminKey('');
  };

  // Perform Admin Mutation Action
  const executeUserAction = async (
    email: string,
    action:
      | 'ADJUST_CREDITS'
      | 'ADJUST_AUDIT_CREDITS'
      | 'ADJUST_SERP_CREDITS'
      | 'ADD_BONUS_CREDITS'
      | 'ADD_BONUS_SERP_CREDITS'
      | 'RESET_USAGE'
      | 'UPDATE_ROLE'
      | 'TOGGLE_ROLE'
      | 'TOGGLE_STATUS',
    value?: any
  ) => {
    setActionInProgressEmail(email);
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ email, action, value }),
      });

      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Failed to perform admin action.');
      }

      showToast(resData.message || 'Action executed successfully.');

      // Update state locally
      if (resData.user && adminData) {
        setAdminData((prev) => {
          if (!prev) return null;
          const updatedUsers = prev.usersList.map((u) => (u.email === email ? resData.user : u));
          return {
            ...prev,
            usersList: updatedUsers,
            summary: {
              ...prev.summary,
              proUsersCount: updatedUsers.filter((u) => u.role === 'pro').length,
              freeUsersCount: updatedUsers.filter((u) => u.role === 'user' || !u.role).length,
              suspendedUsersCount: updatedUsers.filter((u) => u.status === 'suspended').length,
              activeUsersCount: updatedUsers.filter((u) => u.status !== 'suspended').length,
            },
          };
        });
      }
    } catch (err: any) {
      showToast(err.message || 'Action failed.', 'error');
    } finally {
      setActionInProgressEmail(null);
    }
  };

  // Bulk User Action Handler
  const executeBulkUserAction = async (
    bulkAction: 'ADD_BONUS_CREDITS' | 'ADD_BONUS_SERP_CREDITS' | 'RESET_USAGE' | 'UPDATE_ROLE' | 'TOGGLE_STATUS',
    value?: any
  ) => {
    if (selectedUserEmails.length === 0) return;
    setIsRunningBulkAction(true);
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          action: 'BULK_USER_ACTION',
          emails: selectedUserEmails,
          bulkAction,
          value,
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Bulk action failed.');
      }

      const updatedMap = new Map<string, DbUser>();
      for (const u of resData.updatedUsers || []) {
        updatedMap.set(u.email, u);
      }
      setAdminData((prev) => {
        if (!prev) return null;
        const updatedUsers = prev.usersList.map((u) => updatedMap.get(u.email) || u);
        return {
          ...prev,
          usersList: updatedUsers,
          summary: {
            ...prev.summary,
            proUsersCount: updatedUsers.filter((u) => u.role === 'pro').length,
            freeUsersCount: updatedUsers.filter((u) => u.role === 'user' || !u.role).length,
            suspendedUsersCount: updatedUsers.filter((u) => u.status === 'suspended').length,
            activeUsersCount: updatedUsers.filter((u) => u.status !== 'suspended').length,
          },
        };
      });
      setSelectedUserEmails([]);
      showToast(resData.message || 'Bulk action completed.');
    } catch (err: any) {
      showToast(err.message || 'Bulk action failed.', 'error');
    } finally {
      setIsRunningBulkAction(false);
    }
  };

  // 1-Click Waitlist Grant Pro Handler
  const handleGrantWaitlistPro = async (email: string) => {
    setGrantingWaitlistEmail(email);
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          action: 'GRANT_WAITLIST_PRO',
          email,
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.error || 'Failed to grant Pro access.');
      }

      showToast(resData.message || `Pro granted to ${email}.`);
      setAdminData((prev) => {
        if (!prev) return null;
        const normalizedTarget = email.trim().toLowerCase();
        const updatedWaitlist = (prev.waitlistEntries || []).map((entry) =>
          entry.email.toLowerCase() === normalizedTarget
            ? { ...entry, status: 'pro_granted' as const }
            : entry
        );
        let updatedUsers = prev.usersList;
        if (resData.user) {
          const exists = prev.usersList.some((u) => u.email.toLowerCase() === normalizedTarget);
          updatedUsers = exists
            ? prev.usersList.map((u) => (u.email.toLowerCase() === normalizedTarget ? resData.user : u))
            : prev.usersList;
        }
        return {
          ...prev,
          waitlistEntries: updatedWaitlist,
          usersList: updatedUsers,
          summary: {
            ...prev.summary,
            proUsersCount: updatedUsers.filter((u) => u.role === 'pro').length,
            freeUsersCount: updatedUsers.filter((u) => u.role === 'user' || !u.role).length,
          },
        };
      });
    } catch (err: any) {
      showToast(err.message || 'Failed to grant Pro access.', 'error');
    } finally {
      setGrantingWaitlistEmail(null);
    }
  };

  // Feedback & Contact Triage Handlers
  const handleTriageFeedback = async (
    feedbackId: number,
    updates: { triageStatus?: 'new' | 'reviewed' | 'resolved' | 'spam'; adminNote?: string }
  ) => {
    setTriagingFeedbackId(feedbackId);
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          action: 'TRIAGE_FEEDBACK',
          feedbackId,
          triageStatus: updates.triageStatus,
          adminNote: updates.adminNote,
        }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to update triage status.');
      if (resData.feedback) {
        setAdminData((prev) =>
          prev
            ? {
                ...prev,
                feedbackTable: prev.feedbackTable.map((row) =>
                  row.id === feedbackId ? { ...row, ...resData.feedback } : row
                ),
              }
            : null
        );
      }
      showToast(resData.message || 'Feedback updated.');
    } catch (err: any) {
      showToast(err.message || 'Failed to update feedback.', 'error');
    } finally {
      setTriagingFeedbackId(null);
    }
  };

  const handleDeleteFeedback = async (feedbackId: number) => {
    setTriagingFeedbackId(feedbackId);
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          action: 'DELETE_FEEDBACK',
          feedbackId,
        }),
      });
      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || 'Failed to delete inquiry.');
      setAdminData((prev) =>
        prev
          ? {
              ...prev,
              feedbackTable: prev.feedbackTable.filter((row) => row.id !== feedbackId),
              summary: {
                ...prev.summary,
                totalReviews: Math.max(0, prev.summary.totalReviews - 1),
              },
            }
          : null
      );
      showToast(resData.message || 'Inquiry deleted.');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete inquiry.', 'error');
    } finally {
      setTriagingFeedbackId(null);
      setConfirmDeleteFeedbackId(null);
    }
  };

  // Filter Users
  const filteredUsers = useMemo(() => {
    if (!adminData?.usersList) return [];
    return adminData.usersList.filter((u) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        u.email.toLowerCase().includes(q) ||
        (u.name && u.name.toLowerCase().includes(q)) ||
        u.provider.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (userRoleFilter === 'pro') return u.role === 'pro';
      if (userRoleFilter === 'free') return u.role !== 'pro';
      if (userRoleFilter === 'suspended') return u.status === 'suspended';
      return true;
    });
  }, [adminData?.usersList, searchQuery, userRoleFilter]);

  // Filter Usage Logs
  const filteredUserTable = useMemo(() => {
    if (!adminData?.userTable) return [];
    return adminData.userTable.filter((user) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        user.ip.toLowerCase().includes(q) ||
        user.sessionId.toLowerCase().includes(q) ||
        user.urls.some((u) => u.toLowerCase().includes(q));

      const matchesTool =
        selectedToolFilter === 'All' || Boolean(user.toolBreakdown[selectedToolFilter]);

      return matchesSearch && matchesTool;
    });
  }, [adminData?.userTable, searchQuery, selectedToolFilter]);

  // Filter & Separate Contact Inquiries vs User Reviews
  const { contactInquiries, userFeedbackList } = useMemo(() => {
    if (!adminData?.feedbackTable) return { contactInquiries: [], userFeedbackList: [] };
    const q = searchQuery.toLowerCase();

    const contact: FeedbackRow[] = [];
    const feedback: FeedbackRow[] = [];

    adminData.feedbackTable.forEach((row) => {
      const isContact =
        row.user_type === 'Contact Inquiry' ||
        row.category.toLowerCase().startsWith('[contact]');

      const matchesSearch =
        !q ||
        row.message.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.user_type.toLowerCase().includes(q) ||
        (row.admin_note && row.admin_note.toLowerCase().includes(q)) ||
        (row.email && row.email.toLowerCase().includes(q));

      const currentStatus = row.triage_status || 'new';
      const matchesStatus = feedbackStatusFilter === 'all' || currentStatus === feedbackStatusFilter;

      if (matchesSearch && matchesStatus) {
        if (isContact) {
          contact.push(row);
        } else {
          feedback.push(row);
        }
      }
    });

    return { contactInquiries: contact, userFeedbackList: feedback };
  }, [adminData?.feedbackTable, searchQuery, feedbackStatusFilter]);

  // Filter Market Intelligence (Domains, Keywords, Snapshots)
  const filteredTopDomains = useMemo(() => {
    if (!adminData?.marketIntelligence?.topDomains) return [];
    if (!searchQuery) return adminData.marketIntelligence.topDomains;
    const q = searchQuery.toLowerCase();
    return adminData.marketIntelligence.topDomains.filter((d) =>
      d.domain.toLowerCase().includes(q)
    );
  }, [adminData?.marketIntelligence?.topDomains, searchQuery]);

  const filteredTopKeywords = useMemo(() => {
    if (!adminData?.marketIntelligence?.topKeywords) return [];
    if (!searchQuery) return adminData.marketIntelligence.topKeywords;
    const q = searchQuery.toLowerCase();
    return adminData.marketIntelligence.topKeywords.filter((k) =>
      k.keyword.toLowerCase().includes(q)
    );
  }, [adminData?.marketIntelligence?.topKeywords, searchQuery]);

  const filteredSnapshots = useMemo(() => {
    if (!adminData?.marketIntelligence?.recentSnapshots) return [];
    if (!searchQuery) return adminData.marketIntelligence.recentSnapshots;
    const q = searchQuery.toLowerCase();
    return adminData.marketIntelligence.recentSnapshots.filter((s) =>
      s.url.toLowerCase().includes(q) ||
      (s.label && s.label.toLowerCase().includes(q)) ||
      (s.target_keyword && s.target_keyword.toLowerCase().includes(q)) ||
      (s.user_email && s.user_email.toLowerCase().includes(q))
    );
  }, [adminData?.marketIntelligence?.recentSnapshots, searchQuery]);

  // Filter Security Incidents
  const filteredSecurityIncidents = useMemo(() => {
    if (!adminData?.securityIncidents) return [];
    return adminData.securityIncidents.filter((inc) => {
      if (selectedSeverityFilter !== 'all' && inc.severity !== selectedSeverityFilter) {
        return false;
      }
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        inc.ip_address.toLowerCase().includes(q) ||
        inc.incident_type.toLowerCase().includes(q) ||
        (inc.target_endpoint && inc.target_endpoint.toLowerCase().includes(q)) ||
        (inc.details && inc.details.toLowerCase().includes(q))
      );
    });
  }, [adminData?.securityIncidents, selectedSeverityFilter, searchQuery]);

  // Filter Banned IPs
  const filteredBannedIps = useMemo(() => {
    if (!adminData?.bannedIps) return [];
    if (!searchQuery) return adminData.bannedIps;
    const q = searchQuery.toLowerCase();
    return adminData.bannedIps.filter((b) =>
      b.ip_address.toLowerCase().includes(q) ||
      b.reason.toLowerCase().includes(q) ||
      b.banned_by.toLowerCase().includes(q)
    );
  }, [adminData?.bannedIps, searchQuery]);

  // Filter Suspicious Bots
  const filteredSuspiciousBots = useMemo(() => {
    if (!adminData?.suspiciousBots) return [];
    if (!searchQuery) return adminData.suspiciousBots;
    const q = searchQuery.toLowerCase();
    return adminData.suspiciousBots.filter((b) =>
      b.ip.toLowerCase().includes(q) ||
      b.details.toLowerCase().includes(q) ||
      b.severity.toLowerCase().includes(q)
    );
  }, [adminData?.suspiciousBots, searchQuery]);

  // Execute Ban IP
  const handleBanIp = async (ipToBan: string, reasonToBan: string) => {
    if (!ipToBan || !ipToBan.trim()) return;
    const targetIp = ipToBan.trim();
    setIsBanningIp(true);
    setActionIpMap((prev) => ({ ...prev, [targetIp]: true }));
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          action: 'BAN_IP',
          ip: targetIp,
          reason: reasonToBan.trim() || 'Manual Admin Ban',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to ban IP');
      showToast(data.message || `IP ${targetIp} has been added to blacklist.`);
      setNewBanIp('');
      setNewBanReason('');
      if (adminData && data.bannedIps) {
        setAdminData((prev) => {
          if (!prev) return null;
          const updatedBots = prev.suspiciousBots?.map((bot) =>
            bot.ip === targetIp ? { ...bot, isBanned: true, status: 'banned' as const } : bot
          );
          return {
            ...prev,
            bannedIps: data.bannedIps,
            suspiciousBots: updatedBots,
          };
        });
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to ban IP.', 'error');
    } finally {
      setIsBanningIp(false);
      setActionIpMap((prev) => ({ ...prev, [targetIp]: false }));
    }
  };

  // Execute Unban IP (Zero window.confirm antipattern)
  const handleUnbanIp = async (ipToUnban: string) => {
    const targetIp = ipToUnban.trim();
    setActionIpMap((prev) => ({ ...prev, [targetIp]: true }));
    try {
      const res = await fetch('/api/admin/users/action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          action: 'UNBAN_IP',
          ip: targetIp,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to unban IP');
      showToast(data.message || `IP ${targetIp} unbanned.`);
      if (adminData && data.bannedIps) {
        setAdminData((prev) => {
          if (!prev) return null;
          const updatedBots = prev.suspiciousBots?.map((bot) =>
            bot.ip === targetIp ? { ...bot, isBanned: false, status: 'quarantined' as const } : bot
          );
          return {
            ...prev,
            bannedIps: data.bannedIps,
            suspiciousBots: updatedBots,
          };
        });
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to unban IP.', 'error');
    } finally {
      setActionIpMap((prev) => ({ ...prev, [targetIp]: false }));
      setConfirmUnbanIp(null);
    }
  };

  // Shared RFC-4180 CSV download helper
  const downloadCsv = (filename: string, headers: string[], rows: (string | number | null | undefined)[][]) => {
    const escapeCell = (val: string | number | null | undefined) => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const csvString = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) => r.map(escapeCell).join(',')),
    ].join('\r\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export Registered Users to CSV
  const exportUsersToCsv = () => {
    if (!adminData?.usersList || adminData.usersList.length === 0) return;
    const headers = [
      'ID',
      'Name',
      'Email',
      'Provider',
      'Role',
      'Status',
      'DailyAiLimit',
      'DailyAiUsed',
      'DailyAuditLimit',
      'DailyAuditUsed',
      'CreatedAt',
    ];
    const rows = adminData.usersList.map((u) => [
      u.id,
      u.name || '',
      u.email,
      u.provider,
      u.role || 'user',
      u.status || 'active',
      u.daily_ai_credits_limit,
      u.daily_ai_credits_used,
      u.daily_audit_credits_limit ?? 20,
      u.daily_audit_credits_used ?? 0,
      new Date(u.created_at).toISOString(),
    ]);
    downloadCsv(`analyzeserp_users_${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  };

  // Export Pro Waitlist Leads to CSV
  const exportWaitlistToCsv = () => {
    if (!adminData?.waitlistEntries || adminData.waitlistEntries.length === 0) return;
    const headers = ['ID', 'Email', 'Source', 'Status', 'JoinedAt'];
    const rows = adminData.waitlistEntries.map((entry) => [
      entry.id,
      entry.email,
      entry.source,
      entry.status || 'pending',
      new Date(entry.created_at).toISOString(),
    ]);
    downloadCsv(`analyzeserp_waitlist_${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  };

  // Export Admin Action Audit Log to CSV
  const exportAuditLogsToCsv = () => {
    if (!adminData?.adminAuditLogs || adminData.adminAuditLogs.length === 0) return;
    const headers = ['ID', 'Timestamp', 'AdminEmail', 'Action', 'TargetType', 'TargetID', 'Details', 'IPAddress'];
    const rows = adminData.adminAuditLogs.map((log) => [
      log.id,
      new Date(log.created_at).toISOString(),
      log.admin_email,
      log.action,
      log.target_type,
      log.target_id,
      log.details,
      log.ip_address || '',
    ]);
    downloadCsv(`analyzeserp_audit_log_${new Date().toISOString().split('T')[0]}.csv`, headers, rows);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-slate-900 dark:text-gray-100 selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      <Navbar />

      {/* Floating Toast Alert */}
      {toastMessage && (
        <div className={`fixed bottom-6 right-6 z-50 p-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200 text-xs font-medium border ${
          toastMessage.type === 'error'
            ? 'bg-slate-900 text-rose-100 dark:bg-rose-950 dark:text-rose-100 border-rose-500/50'
            : 'bg-slate-900 text-white dark:bg-emerald-950 dark:text-emerald-100 border-emerald-500/40'
        }`}>
          {toastMessage.type === 'error' ? (
            <AlertCircle className="size-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Admin Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 pb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 mb-2">
              <ShieldCheck className="size-3.5 text-emerald-500" />
              <span>Admin Management Hub • Live Telemetry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">
              AnalyzeSERP <span className="text-emerald-600 dark:text-emerald-400">Command Console</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Real-time user accounts, credit allocation, visual engine metrics, and user feedback.
            </p>
          </div>

          {isAuthenticated && (
            <div className="flex items-center gap-2 flex-wrap">
              <Tooltip content="Export registered users to CSV">
                <button
                  type="button"
                  onClick={exportUsersToCsv}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="size-3.5 text-slate-500" />
                  <span>Export CSV</span>
                </button>
              </Tooltip>

              <Tooltip content={autoSyncEnabled ? 'Auto-sync active (telemetry syncs every 15s). Click to pause.' : 'Auto-sync paused. Click to resume 15s refresh.'}>
                <button
                  type="button"
                  onClick={() => setAutoSyncEnabled((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                    autoSyncEnabled
                      ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-white/10'
                  }`}
                >
                  <span className="relative flex size-3 items-center justify-center shrink-0">
                    {isAutoSyncing ? (
                      <RefreshCw className="size-2.5 animate-spin text-emerald-500" />
                    ) : (
                      <>
                        {autoSyncEnabled && (
                          <span className="animate-ping absolute inline-flex size-2 rounded-full bg-emerald-400 opacity-75" />
                        )}
                        <span className={`relative inline-flex rounded-full size-2 ${autoSyncEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[11px] whitespace-nowrap">
                    Auto-Sync: <span className="font-bold">{autoSyncEnabled ? 'ON' : 'OFF'}</span>
                  </span>
                </button>
              </Tooltip>

              <Tooltip content="Refresh live telemetry & data">
                <button
                  type="button"
                  onClick={() => fetchAdminData(adminKey)}
                  disabled={isLoading}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Live</span>
                </button>
              </Tooltip>

              <Tooltip content="Lock management panel">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold transition-all cursor-pointer"
                >
                  Lock Panel
                </button>
              </Tooltip>
            </div>
          )}
        </div>

        {/* Dual-Layer Authentication Login Screen */}
        {!isAuthenticated ? (
          <div className="max-w-md mx-auto py-12">
            <div className="glass-panel p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-2xl space-y-6 text-center">
              {authStatus === 'loading' ? (
                <div className="py-8 space-y-3">
                  <RefreshCw className="size-8 text-emerald-500 animate-spin mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Verifying administrator clearance...</p>
                </div>
              ) : !session?.user?.email ? (
                <div className="space-y-5">
                  <div className="size-14 rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center mx-auto shadow-inner">
                    <ShieldAlert className="size-7" />
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">Administrator Sign-In Required</h3>
                    <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                      Dual-Layer Security Enforcement: You must first authenticate with an authorized Google or GitHub account before accessing management telemetry.
                    </p>
                  </div>

                  <div className="pt-2">
                    <Link
                      href="/login?callbackUrl=/admin"
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 hover:shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogIn className="size-4" />
                      <span>Sign In to Admin Console</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="size-14 rounded-2xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center mx-auto shadow-inner">
                    <Key className="size-7" />
                  </div>

                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold">
                      <UserCheck className="size-3.5" />
                      <span>{session.user.email}</span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 mt-2">Security Key Verification</h3>
                    <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                      Enter your Master Admin Passkey (`ADMIN_SECRET_KEY`) to complete 2FA clearance and unlock telemetry.
                    </p>
                  </div>

                  <form onSubmit={handleLogin} className="space-y-4">
                    <input
                      type="password"
                      required
                      placeholder="Enter Secret Admin Passkey"
                      value={adminKey}
                      onChange={(e) => setAdminKey(e.target.value)}
                      className="w-full p-3 rounded-xl glass-input text-xs text-center font-mono focus:outline-none"
                    />

                    {errorMsg && (
                      <div className="text-xs text-red-600 dark:text-red-400 flex items-center justify-center gap-1.5">
                        <AlertCircle className="size-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/20 hover:shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isLoading ? 'Verifying Admin Key...' : 'Unlock Management Panel'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        ) : (
          adminData && (
            <div className="flex flex-col md:flex-row items-start gap-6 animate-in fade-in duration-300">
              {/* === LEFT SIDEBAR NAVIGATION === */}
              <aside
                className={`
                  fixed inset-y-0 left-0 z-40 w-64 glass-panel border-r border-slate-200/80 dark:border-white/10 flex flex-col justify-between transition-all duration-300 ease-in-out md:static md:translate-x-0 md:rounded-2xl md:border md:shrink-0
                  ${isSidebarCollapsed ? 'md:w-[68px] md:p-3' : 'md:w-60 md:p-3.5'}
                  ${isMobileSidebarOpen ? 'translate-x-0 shadow-2xl bg-white dark:bg-slate-950 p-4' : '-translate-x-full md:translate-x-0 p-4'}
                `}
              >
                <div>
                  {/* Mobile Drawer Header */}
                  <div className="flex items-center justify-between pb-3 md:hidden border-b border-slate-200/80 dark:border-white/10 mb-3">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">Console Menu</span>
                    <button
                      type="button"
                      onClick={() => setIsMobileSidebarOpen(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label="Close menu"
                    >
                      <X className="size-4" />
                    </button>
                  </div>

                  {/* Desktop Collapse / Expand Header */}
                  <div className={`hidden md:flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'} pb-3 mb-2 border-b border-slate-200/80 dark:border-white/10`}>
                    {!isSidebarCollapsed ? (
                      <>
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 whitespace-nowrap overflow-hidden transition-all duration-300">
                          Console Navigation
                        </span>
                        <Tooltip content="Collapse sidebar" side="right">
                          <button
                            type="button"
                            onClick={toggleSidebarCollapsed}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                            aria-label="Collapse sidebar"
                          >
                            <ChevronLeft className="size-3.5" />
                          </button>
                        </Tooltip>
                      </>
                    ) : (
                      <Tooltip content="Expand sidebar" side="right">
                        <button
                          type="button"
                          onClick={toggleSidebarCollapsed}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                          aria-label="Expand sidebar"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </Tooltip>
                    )}
                  </div>

                  {/* Sidebar Navigation Links */}
                  <div className="space-y-1">
                    {!isSidebarCollapsed && (
                      <div className="md:hidden px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Console Navigation
                      </div>
                    )}

                    {[
                      { id: 'overview' as const, label: 'Overview', icon: BarChart3, badge: null, badgeVariant: 'normal' },
                      { id: 'users' as const, label: 'Users', icon: Users, badge: adminData.summary.totalRegisteredUsers, badgeVariant: 'normal' },
                      {
                        id: 'ai_usage' as const,
                        label: 'AI Tokens',
                        icon: Cpu,
                        badge: adminData.aiTokenUsage?.totals?.totalRequests || null,
                        badgeVariant: (adminData.aiTokenUsage?.totals?.rateLimitedRequests || 0) > 0 ? 'alert' : 'normal',
                      },
                      { id: 'market' as const, label: 'Market Trends', icon: Globe, badge: adminData.marketIntelligence?.topDomains?.length || 0, badgeVariant: 'normal' },
                      {
                        id: 'security' as const,
                        label: 'Security & Bots',
                        icon: ShieldAlert,
                        badge: (adminData.suspiciousBots?.length || 0) > 0 ? `${adminData.suspiciousBots?.length} Alert` : adminData.bannedIps?.length || null,
                        badgeVariant: (adminData.suspiciousBots?.length || 0) > 0 ? 'alert' : 'normal',
                      },
                      { id: 'controls' as const, label: 'Site Controls', icon: Settings2, badge: null, badgeVariant: 'normal' },
                      { id: 'blog' as const, label: 'Blog Studio', icon: FileText, badge: null, badgeVariant: 'normal' },
                      { id: 'usage' as const, label: 'Tool Logs', icon: Activity, badge: adminData.userTable?.length || 0, badgeVariant: 'normal' },
                      { id: 'feedback' as const, label: 'Inquiries & Feedback', icon: MessageSquare, badge: adminData.feedbackTable?.length || 0, badgeVariant: 'normal' },
                      { id: 'waitlist' as const, label: 'Pro Waitlist', icon: Clock, badge: adminData.waitlistEntries?.length ?? adminData.summary.waitlistCount ?? 0, badgeVariant: 'normal' },
                      { id: 'audit_log' as const, label: 'Audit Log', icon: ShieldCheck, badge: adminData.adminAuditLogs?.length || null, badgeVariant: 'normal' },
                    ].map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      const badgeText = item.badge !== null && item.badge !== undefined ? String(item.badge) : undefined;

                      return (
                        <Tooltip
                          key={item.id}
                          content={item.label}
                          badge={badgeText}
                          side="right"
                          disabled={!isSidebarCollapsed}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab(item.id);
                              setIsMobileSidebarOpen(false);
                            }}
                            className={`w-full relative flex items-center ${
                              isSidebarCollapsed
                                ? 'justify-between md:justify-center px-3 md:px-0 py-2.5'
                                : 'justify-between px-3 py-2.5'
                            } rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                              isActive
                                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/5'
                            }`}
                          >
                            <div className={`flex items-center gap-2.5 ${isSidebarCollapsed ? 'md:justify-center md:gap-0' : ''} min-w-0`}>
                              <Icon className="size-4 shrink-0" />
                              <span
                                className={`whitespace-nowrap transition-all duration-300 ease-in-out ${
                                  isSidebarCollapsed
                                    ? 'md:max-w-0 md:opacity-0 md:invisible'
                                    : 'md:max-w-[140px] md:opacity-100 md:visible'
                                } overflow-hidden`}
                              >
                                {item.label}
                              </span>
                            </div>

                            {/* Full Badge pill (visible on mobile or when expanded) */}
                            {badgeText !== undefined && (
                              <span
                                className={`transition-all duration-300 ease-in-out ${
                                  isSidebarCollapsed
                                    ? 'md:max-w-0 md:opacity-0 md:p-0 md:border-0 md:invisible'
                                    : 'md:max-w-[80px] md:opacity-100 md:visible'
                                } overflow-hidden px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                                  isActive
                                    ? 'bg-white/20 text-white'
                                    : item.badgeVariant === 'alert'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                    : 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {badgeText}
                              </span>
                            )}

                            {/* Collapsed Alert Pip Indicator on desktop */}
                            {isSidebarCollapsed && item.badgeVariant === 'alert' && (
                              <span className="hidden md:block absolute top-1.5 right-1.5 size-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900 animate-pulse" />
                            )}

                            {/* Collapsed Normal Count Pip on desktop */}
                            {isSidebarCollapsed && badgeText !== undefined && item.badgeVariant !== 'alert' && (
                              <span className="hidden md:block absolute top-1.5 right-1.5 size-1.5 rounded-full bg-slate-400 dark:bg-slate-500 ring-1 ring-white dark:ring-slate-900" />
                            )}
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>

                {/* Sidebar Footer System Health */}
                <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 mt-6 space-y-3">
                  {!isSidebarCollapsed ? (
                    <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 text-[11px] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Database</span>
                        <span className={`font-mono font-bold ${getLatencyStatus(adminData.systemHealth?.dbPingMs).color}`}>
                          {adminData.systemHealth?.dbPingMs ?? -1} ms
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Latency</span>
                        <span className={`font-mono text-[10px] font-bold ${getLatencyStatus(adminData.systemHealth?.dbPingMs).color}`}>
                          {getLatencyStatus(adminData.systemHealth?.dbPingMs).label}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Desktop Collapsed Status Icon */}
                      <Tooltip
                        content={`Database: ${adminData.systemHealth?.dbPingMs ?? -1}ms (${getLatencyStatus(adminData.systemHealth?.dbPingMs).label})`}
                        side="right"
                      >
                        <div
                          className="hidden md:flex items-center justify-center p-2 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 cursor-help"
                        >
                          <span className="relative flex size-2.5">
                            <span
                              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                                getLatencyStatus(adminData.systemHealth?.dbPingMs).bg
                              }`}
                            />
                            <span
                              className={`relative inline-flex rounded-full size-2.5 ${
                                getLatencyStatus(adminData.systemHealth?.dbPingMs).bg
                              }`}
                            />
                          </span>
                        </div>
                      </Tooltip>

                      {/* Mobile Drawer Status (Always Expanded) */}
                      <div className="md:hidden px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 text-[11px] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Database</span>
                          <span className={`font-mono font-bold ${getLatencyStatus(adminData.systemHealth?.dbPingMs).color}`}>
                            {adminData.systemHealth?.dbPingMs ?? -1} ms
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">Latency</span>
                          <span className={`font-mono text-[10px] font-bold ${getLatencyStatus(adminData.systemHealth?.dbPingMs).color}`}>
                            {getLatencyStatus(adminData.systemHealth?.dbPingMs).label}
                          </span>
                        </div>
                      </div>
                    </>
                  )}

                  <Tooltip content="Lock Management Panel" side="right" disabled={!isSidebarCollapsed}>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className={`w-full py-2 ${
                        isSidebarCollapsed ? 'md:px-0 md:justify-center' : 'px-3 justify-center'
                      } rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer`}
                    >
                      <LogOut className="size-3.5 shrink-0" />
                      <span
                        className={`whitespace-nowrap transition-all duration-300 ease-in-out ${
                          isSidebarCollapsed
                            ? 'md:max-w-0 md:opacity-0 md:invisible'
                            : 'md:max-w-[100px] md:opacity-100 md:visible'
                        } overflow-hidden`}
                      >
                        Lock Panel
                      </span>
                    </button>
                  </Tooltip>
                </div>
              </aside>

              {/* Mobile Drawer Backdrop */}
              {isMobileSidebarOpen && (
                <div
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs md:hidden"
                />
              )}

              {/* === RIGHT MAIN CONTENT AREA === */}
              <div className="flex-1 min-w-0 space-y-6 w-full">
                {/* Content Header & Universal Search */}
                <div className="glass-panel p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    {/* Mobile Menu Hamburger */}
                    <button
                      type="button"
                      onClick={() => setIsMobileSidebarOpen(true)}
                      className="p-2 rounded-xl border border-slate-200/80 dark:border-white/10 md:hidden hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                      aria-label="Open navigation sidebar"
                    >
                      <Menu className="size-4 text-slate-600 dark:text-slate-300" />
                    </button>
                    <div>
                      <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        {activeTab === 'overview' && 'Executive Analytics & Engine Breakdown'}
                        {activeTab === 'users' && `Registered Users Directory (${adminData.usersList?.length || 0})`}
                        {activeTab === 'ai_usage' && `AI Token & Quota Usage Ledger (${adminData.aiTokenUsage?.totals?.totalTokens?.toLocaleString() || 0} tokens)`}
                        {activeTab === 'market' && `Competitor Intelligence & Search Trends (${adminData.marketIntelligence?.topDomains?.length || 0})`}
                        {activeTab === 'security' && `System Health & Threat Radar (${adminData.securityIncidents?.length || 0})`}
                        {activeTab === 'controls' && 'Live Site Controls & Announcements'}
                        {activeTab === 'blog' && 'Blog Studio & Centralized Media Library'}
                        {activeTab === 'usage' && `Tool Activity & Session Logs (${adminData.userTable?.length || 0})`}
                        {activeTab === 'feedback' && `Contact Inquiries & Feedback (${adminData.feedbackTable?.length || 0})`}
                        {activeTab === 'waitlist' && `Pro Waitlist (${adminData.waitlistEntries?.length ?? adminData.summary.waitlistCount ?? 0})`}
                        {activeTab === 'audit_log' && `Admin Action Audit Log (${adminData.adminAuditLogs?.length || 0})`}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {activeTab === 'overview' && 'Real-time performance metrics, tool breakdown, and tier distribution'}
                        {activeTab === 'users' && 'Manage user permissions, daily AI quotas, and account status'}
                        {activeTab === 'ai_usage' && 'Per-user Gemini token consumption, model routing, and 429/quota error logs'}
                        {activeTab === 'market' && 'Domain analysis trends, top keywords, and recent audit snapshots'}
                        {activeTab === 'security' && 'Infrastructure diagnostics, suspicious bot radar, and IP blacklist'}
                        {activeTab === 'controls' && 'Live maintenance alert, top banner, and default credits controller'}
                        {activeTab === 'blog' && 'Write, format, upload SEO images, save drafts, and publish articles directly to /blog'}
                        {activeTab === 'usage' && 'Audit sessions, client IPs, and tool invocation history'}
                        {activeTab === 'feedback' && 'Triage inquiries, update review status, attach internal notes, and clean up spam'}
                        {activeTab === 'waitlist' && 'Manage Pro waitlist leads, export CSV lists, and grant instant Pro access'}
                        {activeTab === 'audit_log' && 'Immutable accountability log of all administrative configuration, quota, security, and CMS changes'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    {/* Search Input */}
                    {activeTab !== 'controls' && activeTab !== 'blog' && (
                      <div className="relative w-full sm:w-72 lg:w-80 transition-all">
                        <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search IP, name, email, URL..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-7 py-1.5 rounded-xl glass-input text-xs focus:outline-none font-mono"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    )}

                    {(activeTab === 'users' || activeTab === 'waitlist' || activeTab === 'audit_log') && (
                      <Tooltip
                        content={
                          activeTab === 'waitlist'
                            ? 'Export waitlist signups to CSV'
                            : activeTab === 'audit_log'
                            ? 'Export admin audit trail to CSV'
                            : 'Export registered users to CSV'
                        }
                      >
                        <button
                          type="button"
                          onClick={
                            activeTab === 'waitlist'
                              ? exportWaitlistToCsv
                              : activeTab === 'audit_log'
                              ? exportAuditLogsToCsv
                              : exportUsersToCsv
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shrink-0 text-slate-800 dark:text-slate-100"
                        >
                          <Download className="size-3.5 text-slate-500" />
                          <span className="hidden sm:inline">Export CSV</span>
                        </button>
                      </Tooltip>
                    )}

                    <Tooltip content="Refresh live telemetry & data">
                      <button
                        type="button"
                        onClick={() => fetchAdminData(adminKey)}
                        disabled={isLoading}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                        <span className="hidden sm:inline">Refresh</span>
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {/* Global Gemini API Error Spike Alert Banner */}
                {adminData.apiErrorSpike?.spikeDetected && (
                  <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
                      <AlertTriangle className="size-4 text-rose-500 shrink-0 mt-0.5 animate-pulse" />
                      <div>
                        <span className="font-bold">Gemini API Error Spike (Last 1h): </span>
                        <span>
                          {adminData.apiErrorSpike.last1hErrors} failed / {adminData.apiErrorSpike.last1hTotal} calls ({adminData.apiErrorSpike.errorRate1hPct}% fail rate
                          {adminData.apiErrorSpike.last1hRateLimited > 0 ? ` • ${adminData.apiErrorSpike.last1hRateLimited} rate-limited (429)` : ''}
                          {adminData.apiErrorSpike.last1hServiceErrors > 0 ? ` • ${adminData.apiErrorSpike.last1hServiceErrors} 5xx` : ''}).
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab('ai_usage')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/80 dark:bg-white/10 text-slate-800 dark:text-slate-100 border border-rose-500/20 hover:bg-white cursor-pointer"
                      >
                        Inspect AI Logs
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('controls')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                      >
                        Open Kill-Switch
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 0: OVERVIEW (KPIs + Charts + Health Ring) */}
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    {/* Live Telemetry Health Quick-Bar */}
                    <div className="p-3 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="relative flex size-2">
                          <span
                            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                              adminData.systemHealth?.status === 'healthy' ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                          />
                          <span
                            className={`relative inline-flex rounded-full size-2 ${
                              adminData.systemHealth?.status === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                        </span>
                        <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Infrastructure Telemetry
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Auto-Sync Live Status Chip */}
                        <Tooltip content={autoSyncEnabled ? 'Telemetry auto-sync active (syncs every 15s). Click to pause.' : 'Auto-sync paused. Click to resume 15s refresh.'}>
                          <button
                            type="button"
                            onClick={() => setAutoSyncEnabled((prev) => !prev)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                              autoSyncEnabled
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                : 'bg-slate-100 dark:bg-white/5 text-slate-500 border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10'
                            }`}
                          >
                            <span className="relative flex size-3 items-center justify-center shrink-0">
                              {isAutoSyncing ? (
                                <RefreshCw className="size-2.5 animate-spin text-emerald-500" />
                              ) : (
                                <>
                                  {autoSyncEnabled && (
                                    <span className="animate-ping absolute inline-flex size-1.5 rounded-full bg-emerald-400 opacity-75" />
                                  )}
                                  <span className={`relative inline-flex rounded-full size-1.5 ${autoSyncEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                </>
                              )}
                            </span>
                            <span>Auto-Sync: {autoSyncEnabled ? 'ON' : 'OFF'}</span>
                          </button>
                        </Tooltip>

                        {/* MySQL Ping Chip */}
                        <Tooltip content={`Database Ping: ${adminData.systemHealth?.dbPingMs ?? -1} ms (${getLatencyStatus(adminData.systemHealth?.dbPingMs).label})`}>
                          <div className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border ${getLatencyStatus(adminData.systemHealth?.dbPingMs).bgSoft}`}>
                            <span className={`size-1.5 rounded-full ${getLatencyStatus(adminData.systemHealth?.dbPingMs).bg}`} />
                            <span>DB: {adminData.systemHealth?.dbPingMs ?? -1}ms</span>
                          </div>
                        </Tooltip>

                        {/* Gemini Live Chip */}
                        <Tooltip content={adminData.systemHealth?.services.geminiLive ? `${formatGeminiModelLabel(adminData.systemHealth?.services.geminiModel)} Live (${adminData.systemHealth?.services.geminiPingMs}ms)` : 'Gemini AI API Key Unset or Unreachable'}>
                          <div className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border ${
                            adminData.systemHealth?.services.geminiLive
                              ? getLatencyStatus(adminData.systemHealth?.services.geminiPingMs).bgSoft
                              : 'bg-slate-100 dark:bg-white/5 text-slate-500 border-slate-200 dark:border-white/10'
                          }`}>
                            <span className={`size-1.5 rounded-full ${
                              adminData.systemHealth?.services.geminiLive
                                ? getLatencyStatus(adminData.systemHealth?.services.geminiPingMs).bg
                                : 'bg-slate-400'
                            }`} />
                            <span>Gemini: {adminData.systemHealth?.services.geminiLive ? `${adminData.systemHealth?.services.geminiPingMs}ms` : 'Inactive'}</span>
                          </div>
                        </Tooltip>

                        {/* Memory Heap Chip */}
                        {(() => {
                          const used = adminData.systemHealth?.memory.heapUsedMB || 0;
                          const total = Math.max(1, adminData.systemHealth?.memory.heapTotalMB || 1);
                          const percent = Math.min(100, Math.round((used / total) * 100));
                          const isWarning = percent > 85;
                          const isModerate = percent > 60;
                          const chipStyle = isWarning
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                            : isModerate
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                            : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20';
                          return (
                            <Tooltip content={`Heap: ${used}MB / ${total}MB (RSS: ${adminData.systemHealth?.memory.rssMB || 0}MB)`}>
                              <div className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border ${chipStyle}`}>
                                <Cpu className="size-3 shrink-0" />
                                <span>Heap: {percent}%</span>
                              </div>
                            </Tooltip>
                          );
                        })()}

                        {/* Bot Radar Status */}
                        <Tooltip content={adminData.suspiciousBots && adminData.suspiciousBots.length > 0 ? `${adminData.suspiciousBots.length} High-Burst Bots Active` : 'Bot Threat Radar Normal'}>
                          <div className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border ${
                            adminData.suspiciousBots && adminData.suspiciousBots.length > 0
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                              : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10'
                          }`}>
                            <Bot className="size-3 shrink-0" />
                            <span>Bots: {adminData.suspiciousBots?.length || 0}</span>
                          </div>
                        </Tooltip>
                      </div>
                    </div>

                    {/* Executive Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Metric 1: Registered Accounts */}
                <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3 relative overflow-hidden">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Registered Users
                    </span>
                    <Users className="size-4 text-emerald-500" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                      {adminData.summary.totalRegisteredUsers || 0}
                    </span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {adminData.summary.proUsersCount || 0} Pro
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    <span>{adminData.summary.activeUsersCount || 0} Active • {adminData.summary.suspendedUsersCount || 0} Suspended</span>
                  </div>
                </div>

                {/* Metric 2: Tool Executions */}
                <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                       Total Tool Runs
                    </span>
                    <Activity className="size-4 text-cyan-500" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                      {adminData.summary.totalAuditsRun}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      ({adminData.summary.totalVisitors} unique)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                    <TrendingUp className="size-3 text-cyan-500" />
                    <span>All 21 SEO engines online</span>
                  </div>
                </div>

                {/* Metric 3: Top Tool */}
                <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Top Engagement
                    </span>
                    <Zap className="size-4 text-indigo-500" />
                  </div>
                  <div className="text-xl font-bold text-slate-800 dark:text-slate-100 truncate">
                    {adminData.summary.topTool}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                    <Sparkles className="size-3 text-indigo-500" />
                    <span>Highest session density</span>
                  </div>
                </div>

                {/* Metric 4: User Rating */}
                <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      User Satisfaction
                    </span>
                    <Star className="size-4 text-amber-400 fill-amber-400" />
                  </div>
                  <div className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight flex items-center gap-1.5">
                    <span>{adminData.summary.avgRating}</span>
                    <span className="text-xs font-normal text-slate-400">/ 5.0</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                    <span>{adminData.summary.totalReviews} verified community ratings</span>
                  </div>
                </div>
              </div>

              {/* VISUAL CHARTS SECTION (Interactive Bar & Donut & Activity) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Chart 1: Tool Execution Distribution (Bar Chart) */}
                <div className="lg:col-span-7 glass-panel p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <BarChart3 className="size-4 text-emerald-500" />
                        <span>Tool Usage Breakdown &amp; Demand</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Execution counts and traffic share per SEO diagnostic engine
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {adminData.summary.totalAuditsRun} Total Runs
                    </span>
                  </div>

                  <div className="space-y-3 pt-2">
                    {adminData.charts.toolBreakdownChart.slice(0, 6).map((item, idx) => {
                      const colors = [
                        'bg-emerald-500',
                        'bg-teal-500',
                        'bg-cyan-500',
                        'bg-indigo-500',
                        'bg-violet-500',
                        'bg-slate-400',
                      ];
                      const barColor = colors[idx % colors.length];

                      return (
                        <div key={item.tool} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                            <span className="font-semibold truncate max-w-[200px] sm:max-w-xs">{item.tool}</span>
                            <div className="flex items-center gap-2 font-mono text-[11px]">
                              <span className="font-bold text-slate-800 dark:text-slate-100">{item.count} runs</span>
                              <span className="text-slate-400 w-10 text-right">({item.percentage}%)</span>
                            </div>
                          </div>
                          <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${barColor} rounded-full transition-all duration-500`}
                              style={{ width: `${Math.max(4, item.percentage)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}

                    {adminData.charts.toolBreakdownChart.length === 0 && (
                      <p className="text-xs text-slate-400 py-6 text-center">No tool runs logged yet.</p>
                    )}
                  </div>
                </div>

                {/* Chart 2: User Subscription Tier & Status (SVG Donut Chart) */}
                <div className="lg:col-span-5 glass-panel p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 flex flex-col justify-between space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <PieChartIcon className="size-4 text-cyan-500" />
                        <span>Member Tiers &amp; Account Health</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Free vs Pro ratio and account security status
                      </p>
                    </div>
                  </div>

                  {/* SVG Donut Visual */}
                  <div className="flex items-center justify-center gap-6 py-2">
                    <div className="relative size-32 shrink-0">
                      {/* Responsive Circular Donut */}
                      {(() => {
                        const total = Math.max(1, adminData.summary.totalRegisteredUsers);
                        const proPercent = Math.round(((adminData.summary.proUsersCount || 0) / total) * 100);
                        const freePercent = 100 - proPercent;
                        const circumference = 2 * Math.PI * 40;
                        const proOffset = (proPercent / 100) * circumference;

                        return (
                          <svg className="size-full -rotate-90" viewBox="0 0 100 100">
                            {/* Background Track (Free Users) */}
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              className="text-slate-200 dark:text-white/10 stroke-current"
                              strokeWidth="12"
                              fill="transparent"
                            />
                            {/* Pro Members Track */}
                            {proPercent > 0 && (
                              <circle
                                cx="50"
                                cy="50"
                                r="40"
                                className="text-emerald-500 stroke-current transition-all duration-700"
                                strokeWidth="12"
                                strokeDasharray={circumference}
                                strokeDashoffset={circumference - proOffset}
                                strokeLinecap="round"
                                fill="transparent"
                              />
                            )}
                          </svg>
                        );
                      })()}

                      {/* Center Stats */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-2xl font-bold font-mono text-slate-800 dark:text-slate-100 tracking-tight">
                          {adminData.summary.totalRegisteredUsers}
                        </span>
                        <span className="text-[9px] uppercase font-mono text-slate-500 dark:text-slate-400 tracking-wider">
                          Users
                        </span>
                      </div>
                    </div>

                    {/* Donut Legend */}
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full bg-emerald-500 shrink-0" />
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {adminData.summary.proUsersCount || 0} Pro Members
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {Math.round(((adminData.summary.proUsersCount || 0) / Math.max(1, adminData.summary.totalRegisteredUsers)) * 100)}% of total
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {adminData.summary.freeUsersCount || 0} Free Users
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">Default 5 AI credits/day</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Account Health Status Pills */}
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-white/5 text-center text-xs">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <div className="text-[10px] uppercase font-mono font-bold text-emerald-700 dark:text-emerald-400">Active Accounts</div>
                      <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-300 font-mono">
                        {adminData.summary.activeUsersCount || 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                      <div className="text-[10px] uppercase font-mono font-bold text-rose-700 dark:text-rose-400">Suspended</div>
                      <div className="text-base font-extrabold text-rose-600 dark:text-rose-300 font-mono">
                        {adminData.summary.suspendedUsersCount || 0}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* GSC Integration & Last-1h AI Error Radar Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Google Search Console Overview Card */}
                <div className="glass-panel p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <Globe className="size-4 text-emerald-500" />
                        <span>Search Console Connections Overview</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Google OAuth readiness and connected Search Console accounts
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${
                        adminData.gscOverview?.featureEnabled !== false
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                      }`}
                    >
                      {adminData.gscOverview?.featureEnabled !== false ? 'Module Active' : 'Module Paused'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">Connected</div>
                      <div className="text-xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-0.5">
                        {adminData.gscOverview?.connectedUsersCount ?? 0}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">Fresh Tokens</div>
                      <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {adminData.gscOverview?.activeTokensCount ?? 0}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">OAuth Env</div>
                      <div
                        className={`text-xs font-bold font-mono mt-1.5 ${
                          adminData.gscOverview?.oauthConfigured
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {adminData.gscOverview?.oauthConfigured ? 'Configured' : 'Missing'}
                      </div>
                    </div>
                  </div>

                  {(adminData.gscOverview?.recentConnections || []).length > 0 ? (
                    <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                      <div className="text-[10px] font-mono uppercase text-slate-400 font-semibold">
                        Recent Connected Accounts
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {adminData.gscOverview!.recentConnections.map((conn) => (
                          <div
                            key={conn.user_email}
                            className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50/70 dark:bg-white/[0.02]"
                          >
                            <span className="font-mono text-[11px] text-slate-800 dark:text-slate-100 truncate">
                              {conn.user_email}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {new Date(conn.updated_at).toLocaleDateString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-white/5">
                      No users have connected Google Search Console yet.
                    </p>
                  )}
                </div>

                {/* Gemini API 1h Error & Quota Radar Card */}
                <div className="glass-panel p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <Activity className="size-4 text-cyan-500" />
                        <span>Gemini API Error Radar (Last 1h)</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Trailing 60-minute rate limits, model 404s, and upstream 5xx failures
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${
                        adminData.apiErrorSpike?.spikeDetected
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                      }`}
                    >
                      {adminData.apiErrorSpike?.spikeDetected ? 'Spike Alert' : 'Nominal'}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2.5 text-center">
                    <div className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">1h Calls</div>
                      <div className="text-lg font-bold font-mono text-slate-800 dark:text-slate-100 mt-0.5">
                        {adminData.apiErrorSpike?.last1hTotal ?? 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">429 Quota</div>
                      <div
                        className={`text-lg font-bold font-mono mt-0.5 ${
                          (adminData.apiErrorSpike?.last1hRateLimited ?? 0) > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {adminData.apiErrorSpike?.last1hRateLimited ?? 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">5xx / 404</div>
                      <div className="text-lg font-bold font-mono text-slate-800 dark:text-slate-100 mt-0.5">
                        {(adminData.apiErrorSpike?.last1hServiceErrors ?? 0) +
                          (adminData.apiErrorSpike?.last1hNotFoundErrors ?? 0)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                      <div className="text-[10px] font-mono uppercase text-slate-500">Fail Rate</div>
                      <div className="text-lg font-bold font-mono text-slate-800 dark:text-slate-100 mt-0.5">
                        {adminData.apiErrorSpike?.errorRate1hPct ?? 0}%
                      </div>
                    </div>
                  </div>

                  {adminData.apiErrorSpike?.latestError ? (
                    <div className="p-3 rounded-xl bg-rose-500/[0.06] border border-rose-500/20 text-[11px] space-y-1">
                      <div className="flex items-center justify-between font-mono text-rose-700 dark:text-rose-300 font-semibold">
                        <span>
                          Latest: {adminData.apiErrorSpike.latestError.action_type} ({adminData.apiErrorSpike.latestError.error_code ?? 'ERR'})
                        </span>
                        <span className="text-[10px] opacity-80">
                          {new Date(adminData.apiErrorSpike.latestError.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      {adminData.apiErrorSpike.latestError.error_message && (
                        <p className="text-rose-600 dark:text-rose-400 truncate">
                          {adminData.apiErrorSpike.latestError.error_message}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>Zero Gemini API failures recorded in the past 60 minutes.</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: REGISTERED USERS & CREDITS CONTROL (FOCAL TAB) */}
          {activeTab === 'users' && (
                <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                  {/* Table Header & Role Filter Chips */}
                  <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <Users className="size-4 text-emerald-500" />
                        <span>Registered User Accounts &amp; Credit Allocation Control</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Manage daily AI quotas, upgrade accounts to Pro tier, or toggle suspension states.
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-mono text-slate-400 mr-1 flex items-center gap-1">
                        <Filter className="size-3" /> Filter:
                      </span>
                      {(['all', 'pro', 'free', 'suspended'] as const).map((filterKey) => (
                        <button
                          key={filterKey}
                          type="button"
                          onClick={() => setUserRoleFilter(filterKey)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold capitalize transition-all cursor-pointer ${
                            userRoleFilter === filterKey
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                              : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                          }`}
                        >
                          {filterKey}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bulk User Actions Bar */}
                  {selectedUserEmails.length > 0 && (
                    <div className="px-6 py-3 bg-emerald-500/10 border-b border-emerald-500/20 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-mono font-bold text-[11px]">
                          {selectedUserEmails.length} selected
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedUserEmails([])}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 underline cursor-pointer"
                        >
                          Clear selection
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isRunningBulkAction}
                          onClick={() => executeBulkUserAction('ADD_BONUS_CREDITS', 10)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-50"
                        >
                          +10 AI Credits
                        </button>
                        <button
                          type="button"
                          disabled={isRunningBulkAction}
                          onClick={() => executeBulkUserAction('ADD_BONUS_SERP_CREDITS', 5)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white cursor-pointer disabled:opacity-50"
                        >
                          +5 SERP Searches
                        </button>
                        <button
                          type="button"
                          disabled={isRunningBulkAction}
                          onClick={() => executeBulkUserAction('RESET_USAGE')}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 dark:bg-white/10 dark:hover:bg-white/20 text-white cursor-pointer disabled:opacity-50"
                        >
                          Reset Daily Usage
                        </button>
                        <button
                          type="button"
                          disabled={isRunningBulkAction}
                          onClick={() => executeBulkUserAction('UPDATE_ROLE', 'pro')}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white cursor-pointer disabled:opacity-50"
                        >
                          Grant Pro
                        </button>
                        <button
                          type="button"
                          disabled={isRunningBulkAction}
                          onClick={() => executeBulkUserAction('TOGGLE_STATUS', 'suspended')}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50"
                        >
                          Suspend
                        </button>
                        <button
                          type="button"
                          disabled={isRunningBulkAction}
                          onClick={() => executeBulkUserAction('TOGGLE_STATUS', 'active')}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
                        >
                          Activate
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Users Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                        <tr>
                          <th className="pl-6 pr-2 py-3 w-10">
                            <input
                              type="checkbox"
                              aria-label="Select all visible users"
                              checked={
                                filteredUsers.length > 0 &&
                                filteredUsers.every((u) => selectedUserEmails.includes(u.email))
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedUserEmails(Array.from(new Set(filteredUsers.map((u) => u.email))));
                                } else {
                                  setSelectedUserEmails([]);
                                }
                              }}
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                          </th>
                          <th className="px-4 py-3">User Profile</th>
                          <th className="px-4 py-3">Auth Provider</th>
                          <th className="px-4 py-3">Plan Tier</th>
                          <th className="px-4 py-3">Daily Quotas (AI / Audits / SERP)</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Quick Quota Controls</th>
                          <th className="px-6 py-3">Joined Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
                        {filteredUsers.length > 0 ? (
                          filteredUsers.map((user) => {
                            const isBusy = actionInProgressEmail === user.email || isRunningBulkAction;
                            const isSelected = selectedUserEmails.includes(user.email);
                            const isPro = user.role === 'pro';
                            const isSuspended = user.status === 'suspended';
                            const quotaLimit = user.daily_ai_credits_limit ?? 5;
                            const quotaUsed = user.daily_ai_credits_used ?? 0;
                            const quotaPercent = quotaLimit > 0 ? Math.min(100, Math.round((quotaUsed / quotaLimit) * 100)) : 0;
                            const auditLimit = user.daily_audit_credits_limit ?? 20;
                            const auditUsed = user.daily_audit_credits_used ?? 0;
                            const auditPercent = auditLimit > 0 ? Math.min(100, Math.round((auditUsed / auditLimit) * 100)) : 0;
                            const serpLimit = user.daily_serp_credits_limit ?? 5;
                            const serpUsed = user.daily_serp_credits_used ?? 0;
                            const serpPercent = serpLimit > 0 ? Math.min(100, Math.round((serpUsed / serpLimit) * 100)) : 0;

                            return (
                              <tr
                                key={user.email}
                                className={`transition-colors ${
                                  isSelected
                                    ? 'bg-emerald-500/[0.06]'
                                    : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <td className="pl-6 pr-2 py-4">
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${user.email}`}
                                    checked={isSelected}
                                    onChange={(e) => {
                                      setSelectedUserEmails((prev) =>
                                        e.target.checked
                                          ? Array.from(new Set([...prev, user.email]))
                                          : prev.filter((item) => item !== user.email)
                                      );
                                    }}
                                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                  />
                                </td>
                                {/* Profile */}
                                <td className="px-4 py-4">
                                  <div className="flex items-center gap-3">
                                    {user.image ? (
                                      <img
                                        src={user.image}
                                        alt={user.name || 'User Avatar'}
                                        className="size-8 rounded-full border border-slate-200 dark:border-white/10 shrink-0 object-cover"
                                      />
                                    ) : (
                                      <div className="size-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold font-mono text-xs flex items-center justify-center shrink-0 border border-emerald-500/20">
                                        {(user.name || user.email)[0].toUpperCase()}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate max-w-[160px]">
                                        {user.name || 'Anonymous User'}
                                      </div>
                                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                                        {user.email}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                {/* Auth Provider */}
                                <td className="px-4 py-4">
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                                    {user.provider}
                                  </span>
                                </td>

                                {/* Plan Tier & 3-Role Selector Dropdown */}
                                <td className="px-4 py-4">
                                  <div className="relative inline-block text-left">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setOpenRoleMenuEmail((prev) => prev === user.email ? null : user.email)}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold uppercase flex items-center gap-1.5 transition-all cursor-pointer border ${
                                        user.role === 'admin'
                                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/25'
                                          : isPro
                                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10'
                                      }`}
                                    >
                                      {user.role === 'admin' ? (
                                        <ShieldCheck className="size-3 text-rose-500" />
                                      ) : isPro ? (
                                        <Crown className="size-3 text-amber-500" />
                                      ) : (
                                        <Users className="size-3 text-slate-400" />
                                      )}
                                      <span>{user.role?.toUpperCase() || 'USER'}</span>
                                      <ChevronRight className={`size-3 text-slate-400 transition-transform ${openRoleMenuEmail === user.email ? 'rotate-90' : ''}`} />
                                    </button>

                                    {/* Role Dropdown Menu */}
                                    {openRoleMenuEmail === user.email && (
                                      <>
                                        <div
                                          className="fixed inset-0 z-40"
                                          onClick={() => setOpenRoleMenuEmail(null)}
                                        />
                                        <div className="absolute left-0 mt-1 w-44 rounded-xl glass-panel shadow-xl border border-slate-200/80 dark:border-white/10 p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150 bg-white/95 dark:bg-slate-900/95">
                                          <div className="text-[10px] font-mono font-bold uppercase px-2 py-1 text-slate-400 border-b border-slate-100 dark:border-white/5 mb-1">
                                            Assign Role
                                          </div>
                                          {(['user', 'pro', 'admin'] as const).map((r) => {
                                            const active = (user.role || 'user') === r;
                                            return (
                                              <button
                                                key={r}
                                                type="button"
                                                onClick={async () => {
                                                  setOpenRoleMenuEmail(null);
                                                  await executeUserAction(user.email, 'UPDATE_ROLE', r);
                                                }}
                                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                                  active
                                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold'
                                                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                                                }`}
                                              >
                                                <div className="flex items-center gap-1.5 capitalize">
                                                  {r === 'admin' ? (
                                                    <ShieldCheck className="size-3.5 text-rose-500" />
                                                  ) : r === 'pro' ? (
                                                    <Crown className="size-3.5 text-amber-500" />
                                                  ) : (
                                                    <Users className="size-3.5 text-slate-400" />
                                                  )}
                                                  <span>{r === 'user' ? 'Free User' : r === 'pro' ? 'Pro Auditor' : 'Platform Admin'}</span>
                                                </div>
                                                {active && <Check className="size-3 text-emerald-500" />}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </td>

                                {/* Daily AI & Audit Quotas */}
                                <td className="px-4 py-4">
                                  <div className="space-y-2 w-36">
                                    <div className="space-y-0.5">
                                      <div className="flex items-center justify-between text-[10px] font-mono">
                                        <span className="text-slate-500">AI:</span>
                                        <span className="font-bold text-slate-800 dark:text-slate-200">
                                          {quotaUsed}/{quotaLimit}
                                        </span>
                                      </div>
                                      <div className="h-1 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all ${
                                            quotaPercent >= 100
                                              ? 'bg-rose-500'
                                              : quotaPercent > 70
                                              ? 'bg-amber-500'
                                              : 'bg-emerald-500'
                                          }`}
                                          style={{ width: `${quotaPercent}%` }}
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-0.5">
                                      <div className="flex items-center justify-between text-[10px] font-mono">
                                        <span className="text-slate-500">Audits:</span>
                                        <span className="font-bold text-slate-800 dark:text-slate-200">
                                          {auditUsed}/{auditLimit}
                                        </span>
                                      </div>
                                      <div className="h-1 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all ${
                                            auditPercent >= 100
                                              ? 'bg-rose-500'
                                              : auditPercent > 70
                                              ? 'bg-amber-500'
                                              : 'bg-sky-500'
                                          }`}
                                          style={{ width: `${auditPercent}%` }}
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-0.5">
                                      <div className="flex items-center justify-between text-[10px] font-mono">
                                        <span className="text-slate-500">SERP:</span>
                                        <span className="font-bold text-slate-800 dark:text-slate-200">
                                          {serpUsed}/{serpLimit}
                                        </span>
                                      </div>
                                      <div className="h-1 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all ${
                                            serpPercent >= 100
                                              ? 'bg-rose-500'
                                              : serpPercent > 70
                                              ? 'bg-amber-500'
                                              : 'bg-violet-500'
                                          }`}
                                          style={{ width: `${serpPercent}%` }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                {/* Account Status Toggle */}
                                <td className="px-4 py-4">
                                  <Tooltip content={isSuspended ? 'Reactivate account' : 'Suspend account'}>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        executeUserAction(user.email, 'TOGGLE_STATUS', isSuspended ? 'active' : 'suspended')
                                      }
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase flex items-center gap-1 transition-all cursor-pointer ${
                                        isSuspended
                                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                                      }`}
                                    >
                                      <span className={`size-1.5 rounded-full ${isSuspended ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                                      <span>{user.status || 'ACTIVE'}</span>
                                    </button>
                                  </Tooltip>
                                </td>

                                {/* Quick Credit & Quota Controls */}
                                <td className="px-4 py-4">
                                  <div className="flex items-center gap-1.5">
                                    <Tooltip content="Add +10 AI Credits">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => executeUserAction(user.email, 'ADD_BONUS_CREDITS', 10)}
                                        className="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[10px] border border-emerald-500/20 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                                      >
                                        +10
                                      </button>
                                    </Tooltip>

                                    <Tooltip content="Add +50 AI Credits">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => executeUserAction(user.email, 'ADD_BONUS_CREDITS', 50)}
                                        className="px-2 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-[10px] border border-indigo-500/20 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                                      >
                                        +50
                                      </button>
                                    </Tooltip>

                                    <Tooltip content="Add +5 Daily Keyword Searches">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => executeUserAction(user.email, 'ADD_BONUS_SERP_CREDITS', 5)}
                                        className="px-2 py-1 rounded-lg bg-violet-500/10 hover:bg-violet-500/20 text-violet-700 dark:text-violet-300 font-mono font-bold text-[10px] border border-violet-500/20 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                                      >
                                        +5 SERP
                                      </button>
                                    </Tooltip>

                                    <Tooltip content="Reset today's AI, audit & SERP usage to 0">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => executeUserAction(user.email, 'RESET_USAGE')}
                                        className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 border border-slate-200 dark:border-white/10 transition-all cursor-pointer"
                                      >
                                        <RotateCcw className="size-3" />
                                      </button>
                                    </Tooltip>

                                    <Tooltip content="Edit daily AI, audit & keyword search limits">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => {
                                          setCreditModalUser({
                                            email: user.email,
                                            currentAiLimit: quotaLimit,
                                            currentAuditLimit: auditLimit,
                                            currentSerpLimit: serpLimit,
                                          });
                                          setCustomLimitInput(quotaLimit);
                                          setCustomAuditLimitInput(auditLimit);
                                          setCustomSerpLimitInput(serpLimit);
                                        }}
                                        className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 border border-slate-200 dark:border-white/10 transition-all cursor-pointer"
                                      >
                                        <SlidersHorizontal className="size-3" />
                                      </button>
                                    </Tooltip>
                                  </div>
                                </td>

                                {/* Joined Date */}
                                <td className="px-6 py-4 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                                  {new Date(user.created_at).toLocaleDateString()}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={8} className="px-6 py-8 text-center text-slate-500 dark:text-slate-400">
                              No registered users match your search criteria.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: MARKET TRENDS & COMPETITOR INTELLIGENCE */}
              {activeTab === 'market' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Market Overview 4-KPI Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* KPI 1: Unique Rival Domains */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Competitor Domains
                        </span>
                        <Globe className="size-4 text-emerald-500" />
                      </div>
                      <div className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                        {adminData.marketIntelligence?.uniqueDomainsCount ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        <span>Tracked across user audits</span>
                      </div>
                    </div>

                    {/* KPI 2: Top Audited Rival */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Top Rival Target
                        </span>
                        <Target className="size-4 text-cyan-500" />
                      </div>
                      <Tooltip content={adminData.marketIntelligence?.topDomains?.[0]?.domain || 'None yet'}>
                        <div
                          className="text-lg font-extrabold text-slate-800 dark:text-slate-100 font-mono truncate cursor-default"
                        >
                          {adminData.marketIntelligence?.topDomains?.[0]?.domain || 'None yet'}
                        </div>
                      </Tooltip>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                          {adminData.marketIntelligence?.topDomains?.[0]?.count || 0} total audits
                        </span>
                      </div>
                    </div>

                    {/* KPI 3: Unique Keyword Niches */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Focus Keywords
                        </span>
                        <Layers className="size-4 text-indigo-500" />
                      </div>
                      <div className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                        {adminData.marketIntelligence?.uniqueKeywordsCount ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        <Sparkles className="size-3 text-indigo-500" />
                        <span>Active target niches</span>
                      </div>
                    </div>

                    {/* KPI 4: Platform Average Audit Score */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Platform Avg Score
                        </span>
                        <TrendingUp className="size-4 text-amber-500" />
                      </div>
                      <div className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight flex items-baseline gap-1">
                        <span>{adminData.marketIntelligence?.platformAvgScore ?? 0}</span>
                        <span className="text-xs font-normal text-slate-400">/ 100</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span>Based on snapshot benchmarks</span>
                      </div>
                    </div>
                  </div>

                  {/* Two Column Visual Charts */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Chart A: Top Audited Competitor Domains Bar Chart */}
                    <div className="lg:col-span-7 glass-panel p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            <Globe className="size-4 text-emerald-500" />
                            <span>Top Audited Competitor Domains</span>
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Most frequently benchmarked rival websites across all audits
                          </p>
                        </div>
                        <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          Top {filteredTopDomains.length}
                        </span>
                      </div>

                      <div className="space-y-3 pt-2">
                        {filteredTopDomains.map((item, idx) => (
                          <div key={item.domain} className="space-y-1.5 text-xs">
                            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-5 text-center font-mono text-[10px] font-bold text-slate-400">
                                  #{idx + 1}
                                </span>
                                <a
                                  href={`https://${item.domain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-semibold text-slate-900 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors truncate max-w-[200px] sm:max-w-xs flex items-center gap-1"
                                >
                                  <span>{item.domain}</span>
                                  <ExternalLink className="size-3 text-slate-400 hover:text-emerald-500 shrink-0" />
                                </a>
                              </div>
                              <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
                                <span className="font-bold text-slate-800 dark:text-slate-100">{item.count} audits</span>
                                <span className="text-slate-400 w-10 text-right">({item.percentage}%)</span>
                              </div>
                            </div>
                            <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                                style={{ width: `${Math.max(4, item.percentage)}%` }}
                              />
                            </div>
                          </div>
                        ))}

                        {filteredTopDomains.length === 0 && (
                          <p className="text-xs text-slate-400 py-8 text-center">No competitor domains recorded yet.</p>
                        )}
                      </div>
                    </div>

                    {/* Chart B: SEO Score Distribution Bracket Chart */}
                    <div className="lg:col-span-5 glass-panel p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 flex flex-col justify-between space-y-5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <BarChart3 className="size-4 text-cyan-500" />
                          <span>SEO Score Distribution Brackets</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Audit benchmark health distribution across snapshots
                        </p>
                      </div>

                      <div className="space-y-4 py-2">
                        {adminData.marketIntelligence?.scoreDistribution?.map((bracket) => (
                          <div key={bracket.range} className="space-y-1.5 text-xs">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span
                                  className="size-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: bracket.color }}
                                />
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {bracket.label}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">
                                  ({bracket.range})
                                </span>
                              </div>
                              <div className="font-mono text-[11px] flex items-center gap-1.5">
                                <span className="font-bold text-slate-800 dark:text-slate-100">{bracket.count}</span>
                                <span className="text-slate-400">({bracket.percentage}%)</span>
                              </div>
                            </div>
                            <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${Math.max(bracket.count > 0 ? 5 : 0, bracket.percentage)}%`,
                                  backgroundColor: bracket.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                          Platform Benchmark Parity
                        </span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {adminData.marketIntelligence?.platformAvgScore || 0} / 100 AVG
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Focus Keywords Matrix */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                    <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Target className="size-4 text-indigo-500" />
                          <span>Top Focus Keywords Matrix</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Keywords targeted by users in audit snapshots with average benchmark scores
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                          <tr>
                            <th className="px-6 py-3">Keyword Query</th>
                            <th className="px-6 py-3">Audits Run</th>
                            <th className="px-6 py-3">Avg SEO Score</th>
                            <th className="px-6 py-3">Last Active</th>
                            <th className="px-6 py-3 text-right">Quick Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
                          {filteredTopKeywords.length > 0 ? (
                            filteredTopKeywords.map((item) => (
                              <tr key={item.keyword} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                <td className="px-6 py-4 font-bold text-slate-900 dark:text-slate-100 font-mono">
                                  {item.keyword}
                                </td>
                                <td className="px-6 py-4">
                                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                                    {item.count} audits
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                                      item.avgScore >= 85
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                                        : item.avgScore >= 70
                                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30'
                                        : item.avgScore >= 50
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                    }`}
                                  >
                                    {item.avgScore} / 100
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                                  {new Date(item.lastUsedAt).toLocaleDateString()}
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <Link
                                    href={`/audit?keyword=${encodeURIComponent(item.keyword)}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 text-[11px] font-medium transition-all"
                                  >
                                    <span>Audit Keyword</span>
                                    <ArrowUpRight className="size-3 text-slate-400" />
                                  </Link>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                                No focus keywords found in audit snapshots.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section 4: Platform-wide Snapshots Live Stream */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                    <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Activity className="size-4 text-emerald-500" />
                          <span>Platform-wide Audit Snapshots Live Stream</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Recent competitive audit snapshots saved across the platform with 1-click `/audit` launcher
                        </p>
                      </div>
                      <span className="text-xs font-mono text-slate-400">
                        Showing recent {filteredSnapshots.length}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                          <tr>
                            <th className="px-6 py-3">Snapshot Target</th>
                            <th className="px-6 py-3">Score</th>
                            <th className="px-6 py-3">Keyword &amp; Label</th>
                            <th className="px-6 py-3">Auditor Email</th>
                            <th className="px-6 py-3">Created</th>
                            <th className="px-6 py-3 text-right">Inspect Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
                          {filteredSnapshots.length > 0 ? (
                            filteredSnapshots.map((snap) => (
                              <tr key={snap.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                <td className="px-6 py-4 max-w-xs">
                                  <div className="font-semibold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                                    <a
                                      href={snap.url.startsWith('http') ? snap.url : `https://${snap.url}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="hover:underline hover:text-emerald-600 dark:hover:text-emerald-400 truncate flex items-center gap-1"
                                    >
                                      <span className="truncate">{snap.url}</span>
                                      <ExternalLink className="size-3 text-slate-400 shrink-0" />
                                    </a>
                                  </div>
                                </td>

                                <td className="px-6 py-4">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                                      snap.score >= 85
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                                        : snap.score >= 70
                                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30'
                                        : snap.score >= 50
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                    }`}
                                  >
                                    {snap.score} / 100
                                  </span>
                                </td>

                                <td className="px-6 py-4">
                                  <div className="space-y-0.5">
                                    <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                                      {snap.target_keyword || <span className="text-slate-400 italic">No keyword</span>}
                                    </div>
                                    {snap.label && (
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                                        {snap.label}
                                      </div>
                                    )}
                                  </div>
                                </td>

                                <td className="px-6 py-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                  {snap.user_email}
                                </td>

                                <td className="px-6 py-4 text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                                  {new Date(snap.created_at).toLocaleDateString()}
                                </td>

                                <td className="px-6 py-4 text-right">
                                  <Link
                                    href={`/audit?snapshotId=${snap.id}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-medium transition-all"
                                  >
                                    <span>Open in /audit</span>
                                    <ArrowUpRight className="size-3 text-emerald-500" />
                                  </Link>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                                No audit snapshots found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: SYSTEM HEALTH & SECURITY TELEMETRY */}
              {activeTab === 'security' && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Security & Health Overview 4-KPI Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* KPI 1: Operational Status */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          System Status
                        </span>
                        <Radio className="size-4 text-emerald-500 animate-pulse" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`size-2.5 rounded-full ${
                            adminData.systemHealth?.status === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        <span className="text-xl font-bold text-slate-800 dark:text-slate-100 font-mono uppercase tracking-tight">
                          {adminData.systemHealth?.status === 'healthy' ? 'Healthy' : 'Degraded'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span>Database &amp; APIs responding</span>
                      </div>
                    </div>

                    {/* KPI 2: Active IP Blacklists */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Active IP Bans
                        </span>
                        <Ban className="size-4 text-rose-500" />
                      </div>
                      <div className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                        {adminData.bannedIps?.length ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        <span className="size-1.5 rounded-full bg-rose-500" />
                        <span>Blocked from crawler &amp; API</span>
                      </div>
                    </div>

                    {/* KPI 3: 24h Security Incidents */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          24h Security Events
                        </span>
                        <ShieldAlert className="size-4 text-amber-500" />
                      </div>
                      <div className="text-3xl font-bold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                        {adminData.systemHealth?.incidents24hCount ?? 0}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/5">
                        {adminData.suspiciousBots && adminData.suspiciousBots.length > 0 ? (
                          <span className="text-rose-500 font-bold flex items-center gap-1">
                            <Bot className="size-3" /> {adminData.suspiciousBots.length} bot flood{adminData.suspiciousBots.length > 1 ? 's' : ''} detected
                          </span>
                        ) : (
                          <span>Rate limits, SSRF &amp; bot radar</span>
                        )}
                      </div>
                    </div>

                    {/* KPI 4: Server Runtime & Memory Gauge */}
                    <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-3">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Memory Heap &amp; Runtime
                        </span>
                        <Cpu className="size-4 text-cyan-500" />
                      </div>

                      {(() => {
                        const used = adminData.systemHealth?.memory.heapUsedMB || 0;
                        const total = Math.max(1, adminData.systemHealth?.memory.heapTotalMB || 1);
                        const rss = adminData.systemHealth?.memory.rssMB || 0;
                        const percent = Math.min(100, Math.round((used / total) * 100));
                        const isWarning = percent > 85;
                        const isModerate = percent > 60;
                        const barColor = isWarning ? 'bg-rose-500' : isModerate ? 'bg-amber-500' : 'bg-emerald-500';
                        const textColor = isWarning ? 'text-rose-600 dark:text-rose-400' : isModerate ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400';

                        const s = adminData.systemHealth?.uptimeSeconds || 0;
                        const h = Math.floor(s / 3600);
                        const m = Math.floor((s % 3600) / 60);

                        return (
                          <div className="space-y-2">
                            <div className="flex items-baseline justify-between">
                              <div className="flex items-baseline gap-1.5 font-mono">
                                <span className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                                  {percent}%
                                </span>
                                <span className={`text-[10px] font-bold uppercase ${textColor}`}>
                                  {isWarning ? 'Critical Load' : isModerate ? 'Elevated' : 'Optimal'}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono text-slate-400">
                                {h}h {m}m up
                              </span>
                            </div>

                            {/* Visual Capacity Bar */}
                            <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${barColor} ${isWarning ? 'animate-pulse' : ''}`}
                                style={{ width: `${Math.max(5, percent)}%` }}
                              />
                            </div>

                            {/* Memory Submetrics */}
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-white/5">
                              <span>Heap: {used}/{total} MB</span>
                              <span>RSS: {rss} MB</span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Service Connectivity & Environment Health Matrix */}
                  <div className="glass-panel p-6 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Server className="size-4 text-emerald-500" />
                          <span>Core Service Connectivity &amp; Infrastructure Matrix</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Live connectivity status, latency benchmarks, and cloud credentials audit
                          {adminData.systemHealth?.healthCheckedAt && (
                            <span className="ml-2 font-mono text-[11px] text-slate-400">
                              • Probe: {new Date(adminData.systemHealth.healthCheckedAt).toLocaleTimeString()} ({adminData.systemHealth.healthCacheHit ? '10m cache' : 'fresh'})
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleForceHealthProbe}
                        disabled={isProbingHealth}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`size-3.5 ${isProbingHealth ? 'animate-spin' : ''}`} />
                        <span>{isProbingHealth ? 'Probing APIs...' : 'Run Live Probe'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-1">
                      {/* Service 1: MySQL Database */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">MySQL Database</span>
                          <span
                            className={`size-2 rounded-full ${
                              adminData.systemHealth?.dbConnected ? getLatencyStatus(adminData.systemHealth?.dbPingMs).bg : 'bg-rose-500'
                            }`}
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          {adminData.systemHealth?.dbConnected ? 'Pool Connected' : 'Memory Fallback'}
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-white/5">
                          <span className="text-slate-400">Ping:</span>
                          <span className={`font-bold ${getLatencyStatus(adminData.systemHealth?.dbPingMs).color}`}>
                            {adminData.systemHealth?.dbPingMs ?? -1} ms
                          </span>
                        </div>
                      </div>

                      {/* Service 2: Active Gemini Model */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {formatGeminiModelLabel(adminData.systemHealth?.services.geminiModel)}
                          </span>
                          <span
                            className={`size-2 rounded-full ${
                              adminData.systemHealth?.services.geminiLive
                                ? getLatencyStatus(adminData.systemHealth?.services.geminiPingMs).bg
                                : adminData.systemHealth?.services.geminiConfigured
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          AI Diagnostics Engine
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-white/5">
                          <span className="text-slate-400">Live API:</span>
                          {adminData.systemHealth?.services.geminiLive ? (
                            <span className={`font-bold ${getLatencyStatus(adminData.systemHealth?.services.geminiPingMs).color}`}>
                              Active ({adminData.systemHealth?.services.geminiPingMs} ms)
                            </span>
                          ) : adminData.systemHealth?.services.geminiConfigured ? (
                            <span className="font-bold text-amber-600 dark:text-amber-400">Key Set (Unreachable)</span>
                          ) : (
                            <span className="text-slate-400">Key Unset</span>
                          )}
                        </div>
                      </div>

                      {/* Service 3: PageSpeed Insights */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">PageSpeed Insights</span>
                          <span
                            className={`size-2 rounded-full ${
                              adminData.systemHealth?.services.pagespeedLive
                                ? getLatencyStatus(adminData.systemHealth?.services.pagespeedPingMs).bg
                                : adminData.systemHealth?.services.pagespeedConfigured
                                ? 'bg-emerald-500'
                                : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          CWV &amp; Performance Audit
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-white/5">
                          <span className="text-slate-400">API Health:</span>
                          {adminData.systemHealth?.services.pagespeedLive ? (
                            <span className={`font-bold ${getLatencyStatus(adminData.systemHealth?.services.pagespeedPingMs).color}`}>
                              Ready ({adminData.systemHealth?.services.pagespeedPingMs} ms)
                            </span>
                          ) : adminData.systemHealth?.services.pagespeedConfigured ? (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">Configured</span>
                          ) : (
                            <span className="text-slate-400">Optional (Free Tier)</span>
                          )}
                        </div>
                      </div>

                      {/* Service 4: Open PageRank (Keywords Everywhere) */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Open PageRank</span>
                          <span
                            className={`size-2 rounded-full ${
                              adminData.openPageRankUsage
                                ? 'bg-emerald-500'
                                : adminData.openPageRankConfigured
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          Authority, Ref Domains &amp; Trend
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-white/5">
                          <span className="text-slate-400">Monthly Quota:</span>
                          {adminData.openPageRankUsage ? (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {adminData.openPageRankUsage.domainsRemaining.toLocaleString()}/
                              {adminData.openPageRankUsage.monthlyDomainLimit.toLocaleString()}
                            </span>
                          ) : adminData.openPageRankConfigured ? (
                            <span className="font-bold text-amber-600 dark:text-amber-400">Key Set (Check IP)</span>
                          ) : (
                            <span className="text-slate-400">Optional (Add Key)</span>
                          )}
                        </div>
                      </div>

                      {/* Service 5: Auth & Admin Guard */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Auth &amp; Secrets</span>
                          <span
                            className={`size-2 rounded-full ${
                              adminData.systemHealth?.services.authConfigured &&
                              adminData.systemHealth?.services.adminKeyConfigured
                                ? 'bg-emerald-500'
                                : 'bg-rose-500'
                            }`}
                          />
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          OAuth &amp; Timing-Safe Passkey
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-white/5">
                          <span className="text-slate-400">Security:</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            Locked &amp; Enforced
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section: Suspicious Bot & Automated Scraper Threat Radar (50+ Calls/Min) */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                    <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Bot className="size-4 text-rose-500" />
                          <span>Suspicious Bot &amp; Automated Scraper Radar</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                            Threshold: 50+ calls/min
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Real-time velocity detector for bots and scrapers attempting to drain server bandwidth and crawling quotas
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Auto-Sync Status in Threat Radar */}
                        <Tooltip content={autoSyncEnabled ? 'Radar auto-refreshing every 15s. Click to pause.' : 'Live radar sync paused. Click to resume.'}>
                          <button
                            type="button"
                            onClick={() => setAutoSyncEnabled((prev) => !prev)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                              autoSyncEnabled
                                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                            }`}
                          >
                            <span className="relative flex size-3 items-center justify-center shrink-0">
                              {isAutoSyncing ? (
                                <RefreshCw className="size-2.5 animate-spin text-emerald-500" />
                              ) : (
                                <>
                                  {autoSyncEnabled && (
                                    <span className="animate-ping absolute inline-flex size-1.5 rounded-full bg-emerald-400 opacity-75" />
                                  )}
                                  <span className={`relative inline-flex rounded-full size-1.5 ${autoSyncEnabled ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                                </>
                              )}
                            </span>
                            <span>Radar Sync: {autoSyncEnabled ? 'LIVE' : 'PAUSED'}</span>
                          </button>
                        </Tooltip>

                        {adminData.suspiciousBots && adminData.suspiciousBots.length > 0 ? (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1.5">
                            <span className="size-1.5 rounded-full bg-rose-500 animate-ping" />
                            {adminData.suspiciousBots.length} High-Burst Threat{adminData.suspiciousBots.length > 1 ? 's' : ''} Detected
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            0 Active Bot Threats (Clean)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Threat List Table or Clean State */}
                    <div className="overflow-x-auto">
                      {filteredSuspiciousBots.length > 0 ? (
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                            <tr>
                              <th className="px-6 py-3">Offending IP</th>
                              <th className="px-6 py-3">Burst Velocity</th>
                              <th className="px-6 py-3">Threat Classification</th>
                              <th className="px-6 py-3">Severity</th>
                              <th className="px-6 py-3">Status</th>
                              <th className="px-6 py-3">Detected At</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 font-mono">
                            {filteredSuspiciousBots.map((bot) => {
                              const isBanned = adminData.bannedIps?.some((b) => b.ip_address === bot.ip) || bot.isBanned;
                              return (
                                <tr key={bot.ip} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                  <td className="px-6 py-4 font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                    <Bot className="size-3.5 shrink-0" />
                                    <span>{bot.ip}</span>
                                  </td>
                                  <td className="px-6 py-4">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                      <Flame className="size-3 text-rose-500" />
                                      {bot.peakCount || bot.callsLastMinute} calls / min
                                    </span>
                                  </td>
                                  <td className="px-6 py-4 font-sans text-slate-700 dark:text-slate-300">
                                    {bot.details || 'Automated Tool Scraping Flood'}
                                  </td>
                                  <td className="px-6 py-4">
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                      bot.severity === 'critical'
                                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                                    }`}>
                                      {bot.severity}
                                    </span>
                                  </td>
                                  <td className="px-6 py-4">
                                    {isBanned ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                        <Ban className="size-3" /> Blacklisted
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                        <ShieldAlert className="size-3" /> Quarantined
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                    {new Date(bot.detectedAt).toLocaleString()}
                                  </td>
                                  <td className="px-6 py-4 text-right font-sans">
                                    {isBanned ? (
                                      <Tooltip content={`Lift ban for IP ${bot.ip}`}>
                                        <button
                                          type="button"
                                          disabled={actionIpMap[bot.ip]}
                                          onClick={() => handleUnbanIp(bot.ip)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 text-[11px] font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                        >
                                          {actionIpMap[bot.ip] ? (
                                            <RefreshCw className="size-3 animate-spin" />
                                          ) : (
                                            <RotateCcw className="size-3 text-slate-500" />
                                          )}
                                          <span>Lift Ban</span>
                                        </button>
                                      </Tooltip>
                                    ) : (
                                      <Tooltip content={`Immediately block IP ${bot.ip}`}>
                                        <button
                                          type="button"
                                          disabled={actionIpMap[bot.ip]}
                                          onClick={() => {
                                            handleBanIp(bot.ip, `Automated Bot Flood (${bot.peakCount || bot.callsLastMinute} calls/min)`);
                                          }}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                                        >
                                          {actionIpMap[bot.ip] ? (
                                            <RefreshCw className="size-3 animate-spin" />
                                          ) : (
                                            <Ban className="size-3" />
                                          )}
                                          <span>Blacklist Bot</span>
                                        </button>
                                      </Tooltip>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      ) : (
                        <div className="p-8 text-center space-y-2">
                          <div className="inline-flex p-3 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <ShieldCheck className="size-6" />
                          </div>
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            Zero High-Velocity Scrapers Detected
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                            No IP has exceeded the 50+ tool calls/minute flood threshold in the active window. Normal rate limiters and crawler protections are actively monitoring all requests.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section: IP Blacklist & Threat Defense Manager */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                    <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Ban className="size-4 text-rose-500" />
                          <span>Active IP Blacklist &amp; Threat Defense</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Ban abusive client IPs from all crawler execution endpoints and API routes
                        </p>
                      </div>

                      <div className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400">
                        {adminData.bannedIps?.length || 0} Active Bans
                      </div>
                    </div>

                    {/* Inline Quick-Ban Form */}
                    <div className="p-4 sm:px-6 bg-slate-50/50 dark:bg-white/[0.01] border-b border-slate-200/80 dark:border-white/10">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleBanIp(newBanIp, newBanReason);
                        }}
                        className="flex flex-col sm:flex-row items-center gap-3"
                      >
                        <input
                          type="text"
                          required
                          placeholder="IP address (e.g. 192.0.2.1)"
                          value={newBanIp}
                          onChange={(e) => setNewBanIp(e.target.value)}
                          className="w-full sm:w-56 px-3 py-1.5 rounded-xl glass-input text-xs font-mono focus:outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Reason (e.g. Excessive bot scraping flood)"
                          value={newBanReason}
                          onChange={(e) => setNewBanReason(e.target.value)}
                          className="w-full sm:flex-1 px-3 py-1.5 rounded-xl glass-input text-xs focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={isBanningIp || !newBanIp.trim()}
                          className="w-full sm:w-auto px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Ban className="size-3.5" />
                          <span>{isBanningIp ? 'Banning...' : 'Add IP Ban'}</span>
                        </button>
                      </form>
                    </div>

                    {/* Banned IPs Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                          <tr>
                            <th className="px-6 py-3">Banned IP Address</th>
                            <th className="px-6 py-3">Ban Reason</th>
                            <th className="px-6 py-3">Banned By</th>
                            <th className="px-6 py-3">Date Applied</th>
                            <th className="px-6 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 font-mono">
                          {filteredBannedIps.length > 0 ? (
                            filteredBannedIps.map((b) => (
                              <tr key={b.ip_address} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                <td className="px-6 py-4 font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                  <Ban className="size-3.5 shrink-0" />
                                  <span>{b.ip_address}</span>
                                </td>
                                <td className="px-6 py-4 text-slate-700 dark:text-slate-300 font-sans max-w-xs truncate">
                                  {b.reason}
                                </td>
                                <td className="px-6 py-4 text-slate-500 dark:text-slate-400 text-[11px]">
                                  {b.banned_by}
                                </td>
                                <td className="px-6 py-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                                  {new Date(b.created_at).toLocaleString()}
                                </td>
                                <td className="px-6 py-4 text-right">
                                  {confirmUnbanIp === b.ip_address ? (
                                    <div className="flex items-center justify-end gap-1.5 font-sans">
                                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">Unban?</span>
                                      <button
                                        type="button"
                                        disabled={actionIpMap[b.ip_address]}
                                        onClick={() => handleUnbanIp(b.ip_address)}
                                        className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer disabled:opacity-50"
                                        aria-label="Confirm Unban"
                                      >
                                        {actionIpMap[b.ip_address] ? <RefreshCw className="size-3 animate-spin" /> : <Check className="size-3" />}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmUnbanIp(null)}
                                        className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-white/10 text-slate-600 dark:text-slate-300 transition-all cursor-pointer"
                                        aria-label="Cancel Unban"
                                      >
                                        <X className="size-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={actionIpMap[b.ip_address]}
                                      onClick={() => setConfirmUnbanIp(b.ip_address)}
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 border border-slate-200 dark:border-white/10 text-[11px] font-medium transition-all cursor-pointer font-sans disabled:opacity-50"
                                    >
                                      {actionIpMap[b.ip_address] ? <RefreshCw className="size-3 animate-spin inline mr-1" /> : null}
                                      Lift Ban
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="px-6 py-8 text-center text-slate-400 font-sans">
                                No active IP bans. All client networks are operating normally.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section: Live Security & Incident Feed */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                    <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <ShieldAlert className="size-4 text-amber-500" />
                          <span>Live Security &amp; Incident Telemetry Feed</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Real-time stream of HTTP 429 rate limit trips, SSRF probing blocks, and auth attempts
                        </p>
                      </div>

                      {/* Severity Filters */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-mono text-slate-400 mr-1 flex items-center gap-1">
                          <Filter className="size-3" /> Severity:
                        </span>
                        {(['all', 'critical', 'high', 'medium', 'low'] as const).map((sev) => (
                          <button
                            key={sev}
                            type="button"
                            onClick={() => setSelectedSeverityFilter(sev)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold capitalize transition-all cursor-pointer ${
                              selectedSeverityFilter === sev
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                                : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                            }`}
                          >
                            {sev}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Incidents Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                          <tr>
                            <th className="px-6 py-3">Severity</th>
                            <th className="px-6 py-3">Incident Type</th>
                            <th className="px-6 py-3">Client IP Address</th>
                            <th className="px-6 py-3">Target Endpoint</th>
                            <th className="px-6 py-3">Diagnostic Details</th>
                            <th className="px-6 py-3">Detected At</th>
                            <th className="px-6 py-3 text-right">Defense Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 font-mono">
                          {filteredSecurityIncidents.length > 0 ? (
                            filteredSecurityIncidents.map((inc) => {
                              const isAlreadyBanned = adminData.bannedIps?.some(
                                (b) => b.ip_address === inc.ip_address
                              );

                              return (
                                <tr key={inc.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                  {/* Severity Pill */}
                                  <td className="px-6 py-4">
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                        inc.severity === 'critical'
                                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                          : inc.severity === 'high'
                                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                                          : inc.severity === 'medium'
                                          ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30'
                                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/10'
                                      }`}
                                    >
                                      {inc.severity}
                                    </span>
                                  </td>

                                  {/* Incident Type */}
                                  <td className="px-6 py-4 font-bold text-slate-800 dark:text-slate-200">
                                    {inc.incident_type === 'SUSPICIOUS_BOT_FLOOD' ? (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
                                        <Bot className="size-3 text-rose-500" />
                                        <span>BOT FLOOD (50+/min)</span>
                                      </span>
                                    ) : (
                                      inc.incident_type
                                    )}
                                  </td>

                                  {/* Offending IP */}
                                  <td className="px-6 py-4 font-bold text-emerald-600 dark:text-emerald-400">
                                    {inc.ip_address}
                                  </td>

                                  {/* Target Endpoint */}
                                  <td className="px-6 py-4 text-slate-600 dark:text-slate-400 max-w-xs truncate">
                                    {inc.target_endpoint || '—'}
                                  </td>

                                  {/* Details */}
                                  <td className="px-6 py-4 text-slate-700 dark:text-slate-300 font-sans max-w-sm truncate">
                                    {inc.details || 'No diagnostic message'}
                                  </td>

                                  {/* Detected At */}
                                  <td className="px-6 py-4 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                                    {new Date(inc.created_at).toLocaleString()}
                                  </td>

                                  {/* Action */}
                                  <td className="px-6 py-4 text-right font-sans">
                                    {isAlreadyBanned ? (
                                      <span className="text-[10px] font-mono text-rose-500 font-bold uppercase">
                                        Banned
                                      </span>
                                    ) : (
                                      <Tooltip content={`Ban IP ${inc.ip_address}`}>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNewBanIp(inc.ip_address);
                                            setNewBanReason(`Banned from incident ${inc.incident_type}`);
                                            handleBanIp(inc.ip_address, `Triggered by ${inc.incident_type}`);
                                          }}
                                          className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-[11px] font-bold transition-all cursor-pointer"
                                        >
                                          Ban IP
                                        </button>
                                      </Tooltip>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={7} className="px-6 py-8 text-center text-slate-400 font-sans">
                                No security incidents logged for current filter criteria.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: USER SESSION TOOL ACTIVITY TABLE */}
              {activeTab === 'usage' && (
                <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm space-y-4">
                  <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <Activity className="size-4 text-cyan-500" />
                        <span>Live Session Activity &amp; Tool Executions</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Track tool executions by IP address, target URLs, and frequency
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                        <tr>
                          <th className="px-6 py-3">Visitor IP / Session</th>
                          <th className="px-6 py-3">Total Uses</th>
                          <th className="px-6 py-3">Tool Breakdown</th>
                          <th className="px-6 py-3">Recent Target URL</th>
                          <th className="px-6 py-3">Last Active</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 font-mono">
                        {filteredUserTable.length > 0 ? (
                          filteredUserTable.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                              <td className="px-6 py-4 font-bold text-emerald-600 dark:text-emerald-400">
                                {row.ip}
                              </td>
                              <td className="px-6 py-4 font-extrabold text-slate-800 dark:text-slate-100">
                                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/20">
                                  {row.totalUses} runs
                                </span>
                              </td>
                              <td className="px-6 py-4 space-y-1">
                                {Object.entries(row.toolBreakdown).map(([tool, count]) => (
                                  <span
                                    key={tool}
                                    className="inline-block mr-2 mb-1 px-2 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 font-sans border border-slate-200 dark:border-white/10"
                                  >
                                    <strong>{tool}</strong>: {count}x
                                  </span>
                                ))}
                              </td>
                              <td className="px-6 py-4 max-w-xs truncate text-slate-600 dark:text-gray-300 font-sans">
                                {row.urls[0] ? (
                                  <a
                                    href={row.urls[0]}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:underline text-cyan-600 dark:text-cyan-400 flex items-center gap-1"
                                  >
                                    <span className="truncate">{row.urls[0]}</span>
                                    <ExternalLink className="size-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="text-slate-400 italic">None</span>
                                )}
                              </td>
                              <td className="px-6 py-4 text-slate-500 dark:text-gray-400 text-[11px] font-sans whitespace-nowrap">
                                {new Date(row.lastUsedAt).toLocaleString()}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="px-6 py-8 text-center text-slate-500 dark:text-gray-400 font-sans">
                              No activity records match your search query.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: CONTACT INQUIRIES & USER REVIEWS TABLES WITH TRIAGE WORKFLOW */}
              {activeTab === 'feedback' && (() => {
                const statusBadgeStyles: Record<'new' | 'reviewed' | 'resolved' | 'spam', string> = {
                  new: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
                  reviewed: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
                  resolved: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
                  spam: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
                };

                const renderTriageCell = (row: FeedbackRow, replySubject?: string) => {
                  const status = row.triage_status || 'new';
                  const isBusy = triagingFeedbackId === row.id;
                  const isConfirmingDelete = confirmDeleteFeedbackId === row.id;

                  return (
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      <select
                        aria-label={`Triage status for entry ${row.id}`}
                        disabled={isBusy}
                        value={status}
                        onChange={(e) =>
                          handleTriageFeedback(row.id, {
                            triageStatus: e.target.value as 'new' | 'reviewed' | 'resolved' | 'spam',
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold border cursor-pointer focus:outline-none ${statusBadgeStyles[status]}`}
                      >
                        <option value="new" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">NEW</option>
                        <option value="reviewed" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">REVIEWED</option>
                        <option value="resolved" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">RESOLVED</option>
                        <option value="spam" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">SPAM</option>
                      </select>

                      <Tooltip content={row.admin_note ? 'Edit internal admin note' : 'Add internal admin note'}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setNoteModalFeedback(row);
                            setFeedbackNoteInput(row.admin_note || '');
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            row.admin_note
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                          }`}
                        >
                          Note
                        </button>
                      </Tooltip>

                      {replySubject && row.email && (
                        <a
                          href={`mailto:${row.email}?subject=Re: AnalyzeSERP Support - ${encodeURIComponent(replySubject)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-xs font-medium transition-all cursor-pointer"
                        >
                          <Mail className="size-3" />
                          <span>Reply</span>
                        </a>
                      )}

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteFeedback(row.id)}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteFeedbackId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <Tooltip content="Delete inquiry / spam">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteFeedbackId(row.id)}
                            className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  );
                };

                return (
                <div className="space-y-6">
                  {/* Sub-navigation & Status Triage Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs">
                      <button
                        type="button"
                        onClick={() => setFeedbackSubTab('all')}
                        className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-2 cursor-pointer ${
                          feedbackSubTab === 'all'
                            ? 'bg-white dark:bg-white/10 text-slate-800 dark:text-slate-100 shadow-sm'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <Layers className="size-3.5" />
                        <span>All Messages</span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-200 dark:bg-white/10 font-mono">
                          {contactInquiries.length + userFeedbackList.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFeedbackSubTab('contact')}
                        className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-2 cursor-pointer ${
                          feedbackSubTab === 'contact'
                            ? 'bg-cyan-600 text-white shadow-sm shadow-cyan-600/25'
                            : 'text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300'
                        }`}
                      >
                        <Mail className="size-3.5" />
                        <span>Contact Inquiries</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                            feedbackSubTab === 'contact'
                              ? 'bg-cyan-700 text-white'
                              : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                          }`}
                        >
                          {contactInquiries.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFeedbackSubTab('feedback')}
                        className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-2 cursor-pointer ${
                          feedbackSubTab === 'feedback'
                            ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                            : 'text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-300'
                        }`}
                      >
                        <Star className="size-3.5" />
                        <span>Community Feedback</span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                            feedbackSubTab === 'feedback'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {userFeedbackList.length}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-mono text-slate-400 mr-1">Status:</span>
                      {(['all', 'new', 'reviewed', 'resolved', 'spam'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setFeedbackStatusFilter(st)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                            feedbackStatusFilter === st
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* TABLE 1: CONTACT INQUIRIES */}
                  {(feedbackSubTab === 'all' || feedbackSubTab === 'contact') && (
                    <div className="glass-panel rounded-2xl border border-cyan-500/20 overflow-hidden shadow-sm space-y-4">
                      <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-cyan-500/5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center border border-cyan-500/20 shrink-0">
                            <Mail className="size-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                              <span>Direct Contact Inquiries</span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 font-mono">
                                {contactInquiries.length} Active
                              </span>
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Messages, client briefs, and technical support requests dispatched from /contact
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                            <tr>
                              <th className="px-6 py-3">Sender Details</th>
                              <th className="px-6 py-3">Subject / Topic</th>
                              <th className="px-6 py-3">Target URL</th>
                              <th className="px-6 py-3">Inquiry Message</th>
                              <th className="px-6 py-3">Received At</th>
                              <th className="px-6 py-3 text-right">Triage &amp; Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
                            {contactInquiries.length > 0 ? (
                              contactInquiries.map((row) => {
                                const { senderName, targetUrl, cleanMessage } = parseContactMessage(row.message);
                                const cleanSubject = row.category.replace(/^\[Contact\]\s*/i, '');
                                return (
                                  <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                    <td className="px-6 py-4">
                                      <div className="space-y-0.5">
                                        <div className="font-bold text-slate-800 dark:text-slate-100">
                                          {senderName}
                                        </div>
                                        {row.email ? (
                                          <a
                                            href={`mailto:${row.email}`}
                                            className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1"
                                          >
                                            <Mail className="size-3" />
                                            <span>{row.email}</span>
                                          </a>
                                        ) : (
                                          <span className="text-slate-400 italic text-[11px]">No email</span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-6 py-4">
                                      <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 font-mono">
                                        {cleanSubject}
                                      </span>
                                    </td>
                                    <td className="px-6 py-4 font-mono text-[11px]">
                                      {targetUrl ? (
                                        <a
                                          href={targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 max-w-[160px] truncate"
                                          title={targetUrl}
                                        >
                                          <Globe className="size-3 shrink-0" />
                                          <span className="truncate">{targetUrl.replace(/^https?:\/\//, '')}</span>
                                          <ExternalLink className="size-2.5 shrink-0 opacity-70" />
                                        </a>
                                      ) : (
                                        <span className="text-slate-400 italic">None specified</span>
                                      )}
                                    </td>
                                    <td className="px-6 py-4 text-slate-800 dark:text-gray-200 max-w-md whitespace-pre-line leading-relaxed text-xs">
                                      <div>{cleanMessage}</div>
                                      {row.admin_note && (
                                        <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-200">
                                          <strong>Admin Note:</strong> {row.admin_note}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-6 py-4 text-slate-500 dark:text-gray-400 text-[11px] whitespace-nowrap">
                                      {new Date(row.created_at).toLocaleString()}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                      {renderTriageCell(row, cleanSubject)}
                                    </td>
                                  </tr>
                                );
                              })
                            ) : (
                              <tr>
                                <td colSpan={6} className="px-6 py-8 text-center text-slate-500 dark:text-gray-400">
                                  No direct contact inquiries match your filters.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* TABLE 2: COMMUNITY REVIEWS & FEEDBACK */}
                  {(feedbackSubTab === 'all' || feedbackSubTab === 'feedback') && (
                    <div className="glass-panel rounded-2xl border border-emerald-500/20 overflow-hidden shadow-sm space-y-4">
                      <div className="p-4 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-emerald-500/5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20 shrink-0">
                            <Star className="size-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                              <span>Community Feedback &amp; Tool Ratings</span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-mono">
                                {userFeedbackList.length} Submissions
                              </span>
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              In-app star ratings, feature ideas, and feedback submitted by users during audits
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-white/5 uppercase text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 tracking-wider">
                            <tr>
                              <th className="px-6 py-3">Rating</th>
                              <th className="px-6 py-3">Feedback Category</th>
                              <th className="px-6 py-3">User Role</th>
                              <th className="px-6 py-3">Review &amp; Suggestion</th>
                              <th className="px-6 py-3">Email Contact</th>
                              <th className="px-6 py-3">Submitted</th>
                              <th className="px-6 py-3 text-right">Triage &amp; Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/80 dark:divide-white/5">
                            {userFeedbackList.length > 0 ? (
                              userFeedbackList.map((row) => (
                                <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors">
                                  <td className="px-6 py-4">
                                    <div className="flex items-center gap-1 text-amber-400 font-bold font-mono">
                                      <span>{row.rating}</span>
                                      <Star className="size-3.5 fill-amber-400" />
                                    </div>
                                  </td>
                                  <td className="px-6 py-4">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-mono">
                                      {row.category}
                                    </span>
                                  </td>
                                  <td className="px-6 py-4 font-semibold text-slate-700 dark:text-gray-300">
                                    {row.user_type}
                                  </td>
                                  <td className="px-6 py-4 text-slate-800 dark:text-gray-200 max-w-md whitespace-pre-line leading-relaxed">
                                    <div>{row.message}</div>
                                    {row.admin_note && (
                                      <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-200">
                                        <strong>Admin Note:</strong> {row.admin_note}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 font-mono text-cyan-600 dark:text-cyan-400">
                                    {row.email ? (
                                      <a href={`mailto:${row.email}`} className="hover:underline">
                                        {row.email}
                                      </a>
                                    ) : (
                                      <span className="text-slate-400 italic">None provided</span>
                                    )}
                                  </td>
                                  <td className="px-6 py-4 text-slate-500 dark:text-gray-400 text-[11px] whitespace-nowrap">
                                    {new Date(row.created_at).toLocaleString()}
                                  </td>
                                  <td className="px-6 py-4 text-right">
                                    {renderTriageCell(row)}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={7} className="px-6 py-8 text-center text-slate-500 dark:text-gray-400">
                                  No community reviews match your filters.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
                );
              })()}

              {/* TAB: PRO WAITLIST */}
              {activeTab === 'waitlist' && (() => {
                const q = searchQuery.trim().toLowerCase();
                const registeredMap = new Map(
                  (adminData.usersList || []).map((u) => [u.email.toLowerCase(), u])
                );
                const waitlistRows = (adminData.waitlistEntries || []).filter(
                  (entry) =>
                    !q ||
                    entry.email.toLowerCase().includes(q) ||
                    entry.source.toLowerCase().includes(q)
                );

                return (
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                    <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Clock className="size-4 text-emerald-500" />
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                          Pro Waitlist Signups ({waitlistRows.length})
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={exportWaitlistToCsv}
                        disabled={!adminData.waitlistEntries || adminData.waitlistEntries.length === 0}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Download className="size-3.5 text-slate-500" />
                        <span>Export Waitlist CSV</span>
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Email</th>
                            <th className="py-3 px-4 font-semibold">Source</th>
                            <th className="py-3 px-4 font-semibold">Account</th>
                            <th className="py-3 px-4 font-semibold">Status</th>
                            <th className="py-3 px-4 font-semibold">Date</th>
                            <th className="py-3 px-4 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                          {waitlistRows.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                                {q ? 'No waitlist entries match your search query.' : 'No waitlist signups yet.'}
                              </td>
                            </tr>
                          ) : (
                            waitlistRows.map((entry) => {
                              const matchedUser = registeredMap.get(entry.email.toLowerCase());
                              const isProAlready =
                                entry.status === 'pro_granted' ||
                                matchedUser?.role === 'pro' ||
                                matchedUser?.role === 'admin';
                              const isGranting = grantingWaitlistEmail === entry.email;

                              return (
                                <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-100">
                                    {entry.email}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                    {entry.source}
                                  </td>
                                  <td className="py-3 px-4">
                                    {matchedUser ? (
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                        Registered ({(matchedUser.role || 'user').toUpperCase()})
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-white/10">
                                        Pre-Signup
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4">
                                    {isProAlready ? (
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                        Pro Granted
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                                        Pending
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                    {new Date(entry.created_at).toLocaleString()}
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    {isProAlready ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                        <CheckCircle2 className="size-3.5" />
                                        Active
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isGranting}
                                        onClick={() => handleGrantWaitlistPro(entry.email)}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                      >
                                        {isGranting ? (
                                          <RefreshCw className="size-3 animate-spin" />
                                        ) : (
                                          <Crown className="size-3" />
                                        )}
                                        <span>Grant Pro</span>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* TAB: AI TOKEN & QUOTA USAGE */}
              {activeTab === 'ai_usage' && (() => {
                const aiUsage = adminData.aiTokenUsage;
                const totals = aiUsage?.totals || {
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
                const q = searchQuery.trim().toLowerCase();
                const filteredUsers = (aiUsage?.byUser || []).filter((u) =>
                  !q || u.user_email.toLowerCase().includes(q) || u.lastModel.toLowerCase().includes(q) || u.lastAction.toLowerCase().includes(q)
                );
                const filteredLogs = (aiUsage?.recentLogs || []).filter((l) =>
                  !q ||
                  l.user_email.toLowerCase().includes(q) ||
                  l.action_type.toLowerCase().includes(q) ||
                  l.model_id.toLowerCase().includes(q) ||
                  (l.error_message || '').toLowerCase().includes(q)
                );

                return (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    {/* Quota & Polling Diagnostic Notice */}
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold">Gemini Quota &amp; API Key Usage Telemetry</p>
                        <p className="leading-relaxed text-amber-800 dark:text-amber-300/90">
                          Every live Gemini API call (both user AI tools and Admin Blog Studio) now records exact input/output tokens and status codes. Background Admin health checks are throttled to a 10-minute cache so auto-polling never wastes Google AI Studio daily request quota. Note: Sharing one <code className="font-mono">GEMINI_API_KEY</code> across external projects (e.g. WordPress) or hitting RPD limits will show up in Google AI Studio even when AnalyzeSERP traffic is low.
                        </p>
                      </div>
                    </div>

                    {/* 4 KPI Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold uppercase text-[11px]">Total Tokens Billed</span>
                          <Cpu className="size-4 text-emerald-500" />
                        </div>
                        <div className="text-3xl font-bold font-mono text-slate-800 dark:text-slate-100 tabular-nums">
                          {totals.totalTokens.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          In: {totals.totalPromptTokens.toLocaleString()} &bull; Out: {totals.totalOutputTokens.toLocaleString()}
                        </div>
                      </div>

                      <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold uppercase text-[11px]">Last 24h Usage</span>
                          <Zap className="size-4 text-amber-500" />
                        </div>
                        <div className="text-3xl font-bold font-mono text-slate-800 dark:text-slate-100 tabular-nums">
                          {totals.last24hTokens.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {totals.last24hRequests.toLocaleString()} API requests in 24h
                        </div>
                      </div>

                      <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold uppercase text-[11px]">Tracked Calls</span>
                          <Activity className="size-4 text-sky-500" />
                        </div>
                        <div className="text-3xl font-bold font-mono text-slate-800 dark:text-slate-100 tabular-nums">
                          {totals.totalRequests.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono">
                          {totals.successRequests} OK &bull; {totals.failedRequests} Failed ({aiUsage?.historicalAiActionsCount || 0} historic)
                        </div>
                      </div>

                      <div className="glass-panel p-5 rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-bold uppercase text-[11px]">429 / Quota Blocks</span>
                          <AlertCircle className={`size-4 ${totals.rateLimitedRequests > 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
                        </div>
                        <div className="text-3xl font-bold font-mono text-slate-800 dark:text-slate-100 tabular-nums">
                          {totals.rateLimitedRequests.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {totals.rateLimitedRequests > 0 ? 'Google 429 quota hits observed' : 'Zero logged 429 errors'}
                        </div>
                      </div>
                    </div>

                    {/* Per-User Token Consumption Table */}
                    <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                      <div className="p-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            Token Consumption by User / Internal Source
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Shows exact tokens consumed per signed-in email or admin tool
                          </p>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.03] text-[11px] font-semibold uppercase text-slate-500">
                              <th className="py-2.5 px-4">User Email / Source</th>
                              <th className="py-2.5 px-4 text-right">Requests</th>
                              <th className="py-2.5 px-4 text-right">Input Tokens</th>
                              <th className="py-2.5 px-4 text-right">Output Tokens</th>
                              <th className="py-2.5 px-4 text-right">Total Tokens</th>
                              <th className="py-2.5 px-4 text-right">Daily Credits</th>
                              <th className="py-2.5 px-4">Last Model / Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {filteredUsers.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                                  No token usage logs recorded yet. Run any AI tool or Blog AI SEO suggestion to capture live Gemini token metrics.
                                </td>
                              </tr>
                            ) : (
                              filteredUsers.map((u) => (
                                <tr key={u.user_email} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-3 px-4 font-mono font-semibold text-slate-800 dark:text-slate-100">
                                    {u.user_email}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono">
                                    {u.requests} <span className="text-[10px] text-slate-400">({u.successCount}/{u.errorCount} err)</span>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono">{u.promptTokens.toLocaleString()}</td>
                                  <td className="py-3 px-4 text-right font-mono">{u.outputTokens.toLocaleString()}</td>
                                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                    {u.totalTokens.toLocaleString()}
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono">
                                    {u.dailyLimit > 0 ? `${u.creditsUsedToday}/${u.dailyLimit}` : 'Admin / Sys'}
                                  </td>
                                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                    {u.lastModel} &bull; {u.lastAction}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Action & Model Breakdown Grids */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          Tokens by AI Feature
                        </h4>
                        <div className="space-y-2">
                          {(aiUsage?.byAction || []).length === 0 ? (
                            <p className="text-xs text-slate-500">No action logs yet.</p>
                          ) : (
                            aiUsage!.byAction.map((a) => (
                              <div
                                key={`${a.source}-${a.action_type}`}
                                className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-xs"
                              >
                                <div>
                                  <div className="font-mono font-bold text-slate-800 dark:text-slate-100">{a.action_type}</div>
                                  <div className="text-[10px] text-slate-500">{a.source} &bull; {a.requests} calls</div>
                                </div>
                                <div className="text-right font-mono">
                                  <div className="font-bold text-emerald-700 dark:text-emerald-400">{a.totalTokens.toLocaleString()} tok</div>
                                  <div className="text-[10px] text-slate-500">{a.promptTokens} in / {a.outputTokens} out</div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          Requests &amp; Tokens by Gemini Model
                        </h4>
                        <div className="space-y-2">
                          {(aiUsage?.byModel || []).length === 0 ? (
                            <p className="text-xs text-slate-500">No model logs yet.</p>
                          ) : (
                            aiUsage!.byModel.map((m) => (
                              <div
                                key={m.model_id}
                                className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-xs"
                              >
                                <div>
                                  <div className="font-mono font-bold text-slate-800 dark:text-slate-100">{m.model_id}</div>
                                  <div className="text-[10px] text-slate-500">{m.successCount} OK &bull; {m.errorCount} failed</div>
                                </div>
                                <div className="text-right font-mono">
                                  <div className="font-bold text-slate-800 dark:text-slate-100">{m.totalTokens.toLocaleString()} tok</div>
                                  <div className="text-[10px] text-slate-500">{m.requests} total requests</div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Recent Raw Gemini API Call Ledger */}
                    <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                      <div className="p-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10">
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                          Recent Gemini API Calls &amp; Error Ledger (Latest 60)
                        </h3>
                      </div>
                      <div className="overflow-x-auto max-h-96">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold uppercase text-slate-500">
                            <tr>
                              <th className="py-2 px-4">Time</th>
                              <th className="py-2 px-4">Caller</th>
                              <th className="py-2 px-4">Action / Model</th>
                              <th className="py-2 px-4 text-right">Tokens (In/Out)</th>
                              <th className="py-2 px-4">Status</th>
                              <th className="py-2 px-4 text-right">Latency</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {filteredLogs.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-6 text-center text-slate-500">
                                  No live Gemini API calls logged yet.
                                </td>
                              </tr>
                            ) : (
                              filteredLogs.map((log) => (
                                <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-2 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                    {new Date(log.created_at).toLocaleString()}
                                  </td>
                                  <td className="py-2 px-4 font-mono text-[11px] text-slate-800 dark:text-slate-100">
                                    {log.user_email}
                                  </td>
                                  <td className="py-2 px-4 font-mono text-[11px]">
                                    <span className="font-bold text-slate-800 dark:text-slate-100">{log.action_type}</span>
                                    <div className="text-[10px] text-slate-500">{log.model_id}</div>
                                  </td>
                                  <td className="py-2 px-4 text-right font-mono text-[11px]">
                                    <span className="font-bold">{log.total_tokens.toLocaleString()}</span>
                                    <span className="text-slate-400"> ({log.prompt_tokens}/{log.output_tokens})</span>
                                  </td>
                                  <td className="py-2 px-4 text-[11px]">
                                    <span
                                      className={`px-2 py-0.5 rounded font-mono font-bold uppercase text-[10px] ${
                                        log.status === 'success'
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {log.status}{log.error_code ? ` (${log.error_code})` : ''}
                                    </span>
                                    {log.error_message && (
                                      <div className="text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-[220px]" title={log.error_message}>
                                        {log.error_message}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-4 text-right font-mono text-[11px] text-slate-500">
                                    {log.latency_ms}ms
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* TAB: ADMIN ACTION AUDIT LOG */}
              {activeTab === 'audit_log' && (() => {
                const logs = adminData.adminAuditLogs || [];
                const q = searchQuery.trim().toLowerCase();
                const uniqueActions = Array.from(new Set(logs.map((l) => l.action)));
                const filteredAuditLogs = logs.filter((log) => {
                  const matchesAction = auditLogActionFilter === 'ALL' || log.action === auditLogActionFilter;
                  const matchesQuery =
                    !q ||
                    log.admin_email.toLowerCase().includes(q) ||
                    log.action.toLowerCase().includes(q) ||
                    log.target_type.toLowerCase().includes(q) ||
                    log.target_id.toLowerCase().includes(q) ||
                    log.details.toLowerCase().includes(q) ||
                    (log.ip_address && log.ip_address.toLowerCase().includes(q));
                  return matchesAction && matchesQuery;
                });

                return (
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                    <div className="p-4 sm:px-6 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck className="size-4 text-emerald-500" />
                        <div>
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            Administrative Mutation Audit Log ({filteredAuditLogs.length})
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Every role change, quota adjustment, IP ban, kill-switch edit, waitlist Pro grant, blog publish, and triage action
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <select
                          aria-label="Filter audit log by action"
                          value={auditLogActionFilter}
                          onChange={(e) => setAuditLogActionFilter(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg glass-input text-xs font-mono focus:outline-none"
                        >
                          <option value="ALL">All Actions ({logs.length})</option>
                          {uniqueActions.map((act) => (
                            <option key={act} value={act}>
                              {act}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={exportAuditLogsToCsv}
                          disabled={logs.length === 0}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="size-3.5 text-slate-500" />
                          <span>Export CSV</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[600px]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-white/10 text-[10px] font-mono uppercase text-slate-500">
                          <tr>
                            <th className="py-3 px-4">Time</th>
                            <th className="py-3 px-4">Admin</th>
                            <th className="py-3 px-4">Action</th>
                            <th className="py-3 px-4">Target</th>
                            <th className="py-3 px-4">Details</th>
                            <th className="py-3 px-4">IP Address</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                          {filteredAuditLogs.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                                No admin audit entries logged yet.
                              </td>
                            </tr>
                          ) : (
                            filteredAuditLogs.map((log) => {
                              const isDestructive =
                                log.action.includes('BAN') ||
                                log.action.includes('DELETE') ||
                                log.details.toLowerCase().includes('suspended');
                              return (
                                <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                    {new Date(log.created_at).toLocaleString()}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-800 dark:text-slate-100">
                                    {log.admin_email}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <span
                                      className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] uppercase border ${
                                        isDestructive
                                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                      }`}
                                    >
                                      {log.action}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                                    <span className="text-slate-400">{log.target_type}:</span> {log.target_id}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200 max-w-md">
                                    {log.details}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                    {log.ip_address || '-'}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* TAB: BLOG STUDIO */}
              {activeTab === 'blog' && (
                <AdminBlogManager adminKey={adminKey} />
              )}

              {/* TAB: LIVE SITE CONTROLS */}
              {activeTab === 'controls' && (
                <div className="space-y-5">
                  {/* Header */}
                  <div className="glass-panel rounded-2xl border border-emerald-200/60 dark:border-emerald-500/20 p-5 bg-emerald-50/40 dark:bg-emerald-950/20">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 shrink-0">
                        <Settings2 className="size-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Live Site Controls & Announcements</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Control site behaviour in real-time — no code redeploy required. Changes take effect instantly for all visitors.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Unsaved Changes Alert Bar */}
                  {isConfigDirty && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs animate-in fade-in slide-in-from-top-2 duration-200">
                      <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300 font-medium">
                        <AlertTriangle className="size-4 shrink-0 text-amber-500 animate-pulse" />
                        <span>You have unsaved configuration changes. Click <strong>Save All Changes</strong> to apply them live.</span>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (adminData?.siteConfig) setLiveConfig(adminData.siteConfig);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-all cursor-pointer"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveSiteConfig}
                          disabled={isSavingConfig}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {isSavingConfig ? <RefreshCw className="size-3 animate-spin" /> : <Save className="size-3" />}
                          <span>{isSavingConfig ? 'Saving...' : 'Save All Changes'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-5 lg:grid-cols-2">
                    {/* === CARD 1: MAINTENANCE MODE === */}
                    <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                      <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Wrench className="size-4 text-amber-500" />
                          <div>
                            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Maintenance Mode</h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Show a banner or lock site during updates</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLiveConfig(prev => ({ ...prev, maintenance: { ...prev.maintenance, enabled: !prev.maintenance.enabled } }))}
                          className="shrink-0 transition-colors"
                          aria-label="Toggle maintenance mode"
                        >
                          {liveConfig.maintenance.enabled
                            ? <ToggleRight className="size-8 text-amber-500" />
                            : <ToggleLeft className="size-8 text-slate-400 dark:text-slate-600" />}
                        </button>
                      </div>

                      <div className={`p-5 space-y-4 transition-opacity duration-200 ${liveConfig.maintenance.enabled ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                        {/* Level Selector */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">Alert Level</label>
                          <div className="flex gap-2">
                            {(['banner_only', 'strict_lock'] as const).map((level) => (
                              <button
                                key={level}
                                type="button"
                                onClick={() => setLiveConfig(prev => ({ ...prev, maintenance: { ...prev.maintenance, level } }))}
                                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all border ${
                                  liveConfig.maintenance.level === level
                                    ? level === 'strict_lock'
                                      ? 'bg-rose-500 text-white border-rose-500'
                                      : 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                              >
                                {level === 'banner_only' ? 'Banner Only' : 'Strict Lock'}
                              </button>
                            ))}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                            {liveConfig.maintenance.level === 'strict_lock'
                              ? 'Strict Lock: Blocks tool usage and shows a full-page warning.'
                              : 'Banner Only: Shows a warning bar, tools remain accessible.'}
                          </p>
                          {liveConfig.maintenance.level === 'strict_lock' && (
                            <div className="mt-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-400 flex items-start gap-2 text-xs">
                              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-rose-500" />
                              <div>
                                <span className="font-bold">Caution: Strict Lockout Active</span>
                                <p className="mt-0.5 leading-relaxed text-[11px]">
                                  All public audit requests, crawlers, and tool features will be blocked site-wide until maintenance mode is turned off.
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Title */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">Notice Title</label>
                          <input
                            type="text"
                            value={liveConfig.maintenance.title}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, maintenance: { ...prev.maintenance, title: e.target.value } }))}
                            placeholder="Scheduled Platform Maintenance"
                            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                          />
                        </div>

                        {/* Message */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">Message Body</label>
                          <textarea
                            value={liveConfig.maintenance.message}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, maintenance: { ...prev.maintenance, message: e.target.value } }))}
                            rows={3}
                            placeholder="We are currently performing routine infrastructure optimization..."
                            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none resize-none"
                          />
                        </div>

                        {/* Expected Completion */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">Est. Completion Time (optional)</label>
                          <input
                            type="text"
                            value={liveConfig.maintenance.expectedCompletion}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, maintenance: { ...prev.maintenance, expectedCompletion: e.target.value } }))}
                            placeholder="e.g. Today at 3:00 PM UTC"
                            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Live Preview */}
                      {liveConfig.maintenance.enabled && (
                        <div className={`mx-5 mb-5 p-3 rounded-xl border text-xs font-medium ${
                          liveConfig.maintenance.level === 'strict_lock'
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-300'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300'
                        }`}>
                          <div className="flex items-center gap-2 mb-1">
                            <AlertTriangle className="size-3.5 shrink-0" />
                            <span className="font-bold uppercase text-[10px] tracking-wider">{liveConfig.maintenance.title || 'Notice'}</span>
                          </div>
                          <p className="leading-relaxed">{liveConfig.maintenance.message || '(No message set)'}</p>
                          {liveConfig.maintenance.expectedCompletion && (
                            <p className="mt-1 flex items-center gap-1 font-semibold">
                              <Clock className="size-3" /> Est: {liveConfig.maintenance.expectedCompletion}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* === CARD 2: ANNOUNCEMENT BANNER === */}
                    <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                      <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Megaphone className="size-4 text-emerald-500" />
                          <div>
                            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Top Announcement Banner</h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Full-site announcement bar above navbar</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, enabled: !prev.announcement.enabled } }))}
                          className="shrink-0 transition-colors"
                          aria-label="Toggle announcement banner"
                        >
                          {liveConfig.announcement.enabled
                            ? <ToggleRight className="size-8 text-emerald-500" />
                            : <ToggleLeft className="size-8 text-slate-400 dark:text-slate-600" />}
                        </button>
                      </div>

                      <div className={`p-5 space-y-4 transition-opacity duration-200 ${liveConfig.announcement.enabled ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                        {/* Variant */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">Color Variant</label>
                          <div className="flex gap-2 flex-wrap">
                            {(['info', 'promotion', 'warning', 'success'] as const).map((v) => {
                              const colors: Record<string, string> = {
                                info: 'bg-sky-500 text-white border-sky-500',
                                promotion: 'bg-indigo-500 text-white border-indigo-500',
                                warning: 'bg-amber-500 text-white border-amber-500',
                                success: 'bg-emerald-500 text-white border-emerald-500',
                              };
                              return (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, variant: v } }))}
                                  className={`py-1.5 px-3 rounded-lg text-xs font-bold capitalize transition-all border ${
                                    liveConfig.announcement.variant === v
                                      ? colors[v]
                                      : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                  }`}
                                >
                                  {v}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Badge */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">Badge Label</label>
                          <input
                            type="text"
                            value={liveConfig.announcement.badge}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, badge: e.target.value } }))}
                            placeholder="e.g. Public Beta, New Feature, Launch Offer"
                            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                          />
                        </div>

                        {/* Text */}
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">Announcement Text</label>
                          <input
                            type="text"
                            value={liveConfig.announcement.text}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, text: e.target.value } }))}
                            placeholder="e.g. Analyze up to 5 competitors simultaneously with live SERP data."
                            className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                          />
                        </div>

                        {/* Link */}
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">CTA Button Text</label>
                            <input
                              type="text"
                              value={liveConfig.announcement.linkText}
                              onChange={(e) => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, linkText: e.target.value } }))}
                              placeholder="Start Free Audit"
                              className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 block">CTA URL</label>
                            <input
                              type="text"
                              value={liveConfig.announcement.linkUrl}
                              onChange={(e) => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, linkUrl: e.target.value } }))}
                              placeholder="/audit"
                              className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* Dismissable */}
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <button
                            type="button"
                            onClick={() => setLiveConfig(prev => ({ ...prev, announcement: { ...prev.announcement, dismissable: !prev.announcement.dismissable } }))}
                          >
                            {liveConfig.announcement.dismissable
                              ? <ToggleRight className="size-6 text-emerald-500" />
                              : <ToggleLeft className="size-6 text-slate-400 dark:text-slate-600" />}
                          </button>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Dismissable by user</span>
                        </label>
                      </div>

                      {/* Live Preview */}
                      {liveConfig.announcement.enabled && (
                        <div className={`mx-5 mb-5 p-3 rounded-xl border text-xs font-medium flex items-center gap-3 ${
                          liveConfig.announcement.variant === 'promotion' ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/40 text-indigo-800 dark:text-indigo-300' :
                          liveConfig.announcement.variant === 'warning' ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300' :
                          liveConfig.announcement.variant === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300' :
                          'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/40 text-sky-800 dark:text-sky-300'
                        }`}>
                          {liveConfig.announcement.badge && (
                            <span className="px-2 py-0.5 rounded-full border border-current text-[10px] font-bold uppercase tracking-wider bg-white/60 dark:bg-black/30 shrink-0">
                              {liveConfig.announcement.badge}
                            </span>
                          )}
                          <span className="truncate text-slate-800 dark:text-slate-200 font-medium flex-1">{liveConfig.announcement.text || '(No text set)'}</span>
                          {liveConfig.announcement.linkText && (
                            <span className="font-semibold underline shrink-0">{liveConfig.announcement.linkText}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* === CARD 3: DEFAULT DAILY CREDITS === */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                    <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center gap-2.5">
                      <Zap className="size-4 text-emerald-500" />
                      <div>
                        <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Default Daily AI Credit Limits</h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Adjust quota for new sign-ups and optionally apply to all existing free users</p>
                      </div>
                    </div>

                    <div className="p-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">
                            Free User Daily Limit
                            <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-bold">{liveConfig.credits.freeUserDailyCredits} credits/day</span>
                          </label>
                          <input
                            type="range"
                            min={1}
                            max={100}
                            step={1}
                            value={liveConfig.credits.freeUserDailyCredits}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, freeUserDailyCredits: Number(e.target.value) } }))}
                            className="w-full accent-emerald-500"
                          />
                          <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            <span>1</span><span>25</span><span>50</span><span>75</span><span>100</span>
                          </div>
                          <div className="flex gap-2 mt-3">
                            {[5, 10, 20, 50].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, freeUserDailyCredits: n } }))}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                  liveConfig.credits.freeUserDailyCredits === n
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">
                            Pro User Daily Limit
                            <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-bold">{liveConfig.credits.proUserDailyCredits} credits/day</span>
                          </label>
                          <input
                            type="range"
                            min={10}
                            max={500}
                            step={10}
                            value={liveConfig.credits.proUserDailyCredits}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, proUserDailyCredits: Number(e.target.value) } }))}
                            className="w-full accent-emerald-500"
                          />
                          <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            <span>10</span><span>100</span><span>250</span><span>500</span>
                          </div>
                          <div className="flex gap-2 mt-3">
                            {[50, 100, 200, 500].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, proUserDailyCredits: n } }))}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                  liveConfig.credits.proUserDailyCredits === n
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Default Daily Keyword Search Limits (SERP API) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-6 pt-5 border-t border-slate-200/70 dark:border-white/[0.06]">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">
                            Free User Keyword Searches
                            <span className="ml-2 text-violet-600 dark:text-violet-400 font-bold">{liveConfig.credits.freeUserDailySerpCredits ?? 5} searches/day</span>
                          </label>
                          <input
                            type="range"
                            min={1}
                            max={100}
                            step={1}
                            value={liveConfig.credits.freeUserDailySerpCredits ?? 5}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, freeUserDailySerpCredits: Number(e.target.value) } }))}
                            className="w-full accent-violet-500"
                          />
                          <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            <span>1</span><span>25</span><span>50</span><span>75</span><span>100</span>
                          </div>
                          <div className="flex gap-2 mt-3">
                            {[5, 10, 20, 50].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, freeUserDailySerpCredits: n } }))}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                  (liveConfig.credits.freeUserDailySerpCredits ?? 5) === n
                                    ? 'bg-violet-600 text-white border-violet-600'
                                    : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 block">
                            Pro User Keyword Searches
                            <span className="ml-2 text-violet-600 dark:text-violet-400 font-bold">{liveConfig.credits.proUserDailySerpCredits ?? 50} searches/day</span>
                          </label>
                          <input
                            type="range"
                            min={10}
                            max={500}
                            step={10}
                            value={liveConfig.credits.proUserDailySerpCredits ?? 50}
                            onChange={(e) => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, proUserDailySerpCredits: Number(e.target.value) } }))}
                            className="w-full accent-violet-500"
                          />
                          <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                            <span>10</span><span>100</span><span>250</span><span>500</span>
                          </div>
                          <div className="flex gap-2 mt-3">
                            {[25, 50, 100, 250].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setLiveConfig(prev => ({ ...prev, credits: { ...prev.credits, proUserDailySerpCredits: n } }))}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                  (liveConfig.credits.proUserDailySerpCredits ?? 50) === n
                                    ? 'bg-violet-600 text-white border-violet-600'
                                    : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Apply to existing free users toggle */}
                      <div className="mt-5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/30">
                        <label className="flex items-start gap-3 cursor-pointer">
                          <div className="pt-0.5">
                            <button
                              type="button"
                              onClick={() => setApplyToExistingFreeUsers((prev) => !prev)}
                            >
                              {applyToExistingFreeUsers
                                ? <ToggleRight className="size-6 text-amber-600" />
                                : <ToggleLeft className="size-6 text-slate-400 dark:text-slate-600" />}
                            </button>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">Apply to All Existing Free Users</p>
                            <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80 mt-0.5">
                              Also update the daily limit for <strong>{adminData.summary.freeUsersCount || 0}</strong> already-registered free accounts. Without this, only new sign-ups get the updated limit.
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* === CARD 4: AI BUDGET CAPS & FEATURE KILL-SWITCHES === */}
                  {(() => {
                    const todayReqs = adminData?.dailyGlobalAiUsage?.todayRequests ?? 0;
                    const todayToks = adminData?.dailyGlobalAiUsage?.todayTokens ?? 0;
                    const reqCap = liveConfig.aiControls?.dailyGlobalRequestCap ?? 0;
                    const tokCap = liveConfig.aiControls?.dailyGlobalTokenCap ?? 0;
                    const reqPct = reqCap > 0 ? Math.min(100, Math.round((todayReqs / reqCap) * 100)) : 0;
                    const tokPct = tokCap > 0 ? Math.min(100, Math.round((todayToks / tokCap) * 100)) : 0;

                    const aiFeatureItems: { key: AiFeatureKey; label: string; desc: string }[] = [
                      { key: 'metaRewrite', label: 'Meta CTR Rewrite', desc: 'Title & description suggestions' },
                      { key: 'fixRecommendation', label: 'Developer Fix Code', desc: 'HTML/JSON-LD issue fixes' },
                      { key: 'contentTools', label: 'Content & Readability', desc: 'Section writer, snippet bait, scratchpad' },
                      { key: 'strategyRoadmaps', label: 'Strategy & Roadmaps', desc: 'Internal links, topical gap & sprints' },
                      { key: 'indexingDiagnosis', label: 'GSC AI Index Fix', desc: 'Non-indexed URL root-cause advisor' },
                      { key: 'blogAiSeo', label: 'Blog Studio AI SEO', desc: 'Admin meta & H2 outline generator' },
                    ];

                    return (
                      <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <Cpu className="size-4 text-emerald-500" />
                            <div>
                              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                Global AI Budget Caps &amp; Kill-Switches
                              </h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Protect your Google AI Studio quota with global daily caps or pause individual AI generators instantly
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setLiveConfig((prev) => ({
                                ...prev,
                                aiControls: {
                                  ...prev.aiControls,
                                  globalAiEnabled: !prev.aiControls.globalAiEnabled,
                                },
                              }))
                            }
                            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer transition-colors"
                            aria-label="Toggle Global AI Engine"
                          >
                            <span className="text-slate-700 dark:text-slate-200">
                              Master AI Engine: {liveConfig.aiControls.globalAiEnabled ? 'Active' : 'Paused'}
                            </span>
                            {liveConfig.aiControls.globalAiEnabled ? (
                              <ToggleRight className="size-6 text-emerald-500" />
                            ) : (
                              <ToggleLeft className="size-6 text-rose-500" />
                            )}
                          </button>
                        </div>

                        <div className="p-5 space-y-5">
                          {!liveConfig.aiControls.globalAiEnabled && (
                            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-center gap-2.5 text-xs">
                              <ShieldAlert className="size-4 shrink-0 text-rose-500" />
                              <span>
                                <strong>Master AI Kill-Switch is OFF.</strong> All user AI tools and Blog Studio AI requests are paused without affecting SEO URL audits.
                              </span>
                            </div>
                          )}

                          {/* Global Daily Caps + Live Consumption Meter */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06] space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  Daily Global Request Cap
                                </label>
                                <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                                  Today: <strong>{todayReqs.toLocaleString()}</strong>
                                  {reqCap > 0 ? ` / ${reqCap.toLocaleString()} (${reqPct}%)` : ' (Unlimited)'}
                                </span>
                              </div>
                              {reqCap > 0 && (
                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                  <div
                                    className={`h-full transition-all ${
                                      reqPct >= 90 ? 'bg-rose-500' : reqPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
                                    }`}
                                    style={{ width: `${reqPct}%` }}
                                  />
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={10}
                                  value={reqCap}
                                  onChange={(e) =>
                                    setLiveConfig((prev) => ({
                                      ...prev,
                                      aiControls: {
                                        ...prev.aiControls,
                                        dailyGlobalRequestCap: Math.max(0, parseInt(e.target.value, 10) || 0),
                                      },
                                    }))
                                  }
                                  className="w-28 px-3 py-1.5 rounded-lg glass-input text-xs font-mono font-semibold focus:outline-none"
                                />
                                {[0, 100, 250, 500, 1000].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setLiveConfig((prev) => ({
                                        ...prev,
                                        aiControls: { ...prev.aiControls, dailyGlobalRequestCap: preset },
                                      }))
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                      reqCap === preset
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-transparent text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5'
                                    }`}
                                  >
                                    {preset === 0 ? 'Unlimited' : preset}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06] space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                  Daily Global Token Cap
                                </label>
                                <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                                  Today: <strong>{todayToks.toLocaleString()}</strong>
                                  {tokCap > 0 ? ` / ${tokCap.toLocaleString()} (${tokPct}%)` : ' (Unlimited)'}
                                </span>
                              </div>
                              {tokCap > 0 && (
                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                  <div
                                    className={`h-full transition-all ${
                                      tokPct >= 90 ? 'bg-rose-500' : tokPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
                                    }`}
                                    style={{ width: `${tokPct}%` }}
                                  />
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  step={10000}
                                  value={tokCap}
                                  onChange={(e) =>
                                    setLiveConfig((prev) => ({
                                      ...prev,
                                      aiControls: {
                                        ...prev.aiControls,
                                        dailyGlobalTokenCap: Math.max(0, parseInt(e.target.value, 10) || 0),
                                      },
                                    }))
                                  }
                                  className="w-32 px-3 py-1.5 rounded-lg glass-input text-xs font-mono font-semibold focus:outline-none"
                                />
                                {[
                                  { label: 'Unlimited', val: 0 },
                                  { label: '100K', val: 100000 },
                                  { label: '250K', val: 250000 },
                                  { label: '500K', val: 500000 },
                                  { label: '1M', val: 1000000 },
                                ].map((preset) => (
                                  <button
                                    key={preset.val}
                                    type="button"
                                    onClick={() =>
                                      setLiveConfig((prev) => ({
                                        ...prev,
                                        aiControls: { ...prev.aiControls, dailyGlobalTokenCap: preset.val },
                                      }))
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                                      tokCap === preset.val
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-transparent text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Custom Pause / Cap Message */}
                          <div>
                            <label className="text-xs font-semibold text-slate-800 dark:text-slate-100 mb-1.5 block">
                              Pause / Quota Exhausted Notice Shown to Users
                            </label>
                            <input
                              type="text"
                              value={liveConfig.aiControls.disabledMessage}
                              onChange={(e) =>
                                setLiveConfig((prev) => ({
                                  ...prev,
                                  aiControls: { ...prev.aiControls, disabledMessage: e.target.value },
                                }))
                              }
                              placeholder="AI generation is temporarily paused by the administrator..."
                              className="w-full px-3 py-2 rounded-xl glass-input text-xs font-medium focus:outline-none"
                            />
                          </div>

                          {/* Per-Feature AI Kill-Switches */}
                          <div className="space-y-2.5">
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 block">
                              Per-Feature AI Kill-Switches
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              {aiFeatureItems.map((item) => {
                                const enabled = liveConfig.aiControls.features[item.key];
                                return (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() =>
                                      setLiveConfig((prev) => ({
                                        ...prev,
                                        aiControls: {
                                          ...prev.aiControls,
                                          features: {
                                            ...prev.aiControls.features,
                                            [item.key]: !enabled,
                                          },
                                        },
                                      }))
                                    }
                                    className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                      enabled
                                        ? 'bg-emerald-500/[0.06] border-emerald-500/25 hover:bg-emerald-500/10'
                                        : 'bg-slate-100/70 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 opacity-75'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                        {item.label}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {item.desc}
                                      </div>
                                    </div>
                                    {enabled ? (
                                      <ToggleRight className="size-6 text-emerald-500 shrink-0" />
                                    ) : (
                                      <ToggleLeft className="size-6 text-slate-400 dark:text-slate-600 shrink-0" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* === CARD 5: PLATFORM MODULE FEATURE FLAGS === */}
                  <div className="glass-panel rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden shadow-sm">
                    <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center gap-2.5">
                      <Layers className="size-4 text-emerald-500" />
                      <div>
                        <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                          Module-Level Feature Flags
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Independently enable or pause major diagnostic modules without locking the whole website
                        </p>
                      </div>
                    </div>

                    <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(
                        [
                          {
                            key: 'gscIntegration',
                            label: 'Google Search Console',
                            desc: 'OAuth metrics, sitemaps & coverage scans',
                          },
                          {
                            key: 'siteCrawler',
                            label: 'Deep Site Crawler',
                            desc: 'Multi-page internal crawl engine (/api/crawl)',
                          },
                          {
                            key: 'pageSpeedAudit',
                            label: 'PageSpeed & Core Web Vitals',
                            desc: 'Google Lighthouse API performance tests',
                          },
                          {
                            key: 'pdfExport',
                            label: 'White-Label PDF Export',
                            desc: 'Agency branded PDF report generator',
                          },
                          {
                            key: 'bulkCompetitorAudit',
                            label: 'Multi-URL Competitor Audit',
                            desc: 'Simultaneous 2-5 URL SERP comparisons',
                          },
                        ] as { key: keyof FeatureFlagsConfig; label: string; desc: string }[]
                      ).map((mod) => {
                        const enabled = liveConfig.featureFlags?.[mod.key] ?? true;
                        return (
                          <button
                            key={mod.key}
                            type="button"
                            onClick={() =>
                              setLiveConfig((prev) => ({
                                ...prev,
                                featureFlags: {
                                  ...prev.featureFlags,
                                  [mod.key]: !enabled,
                                },
                              }))
                            }
                            className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              enabled
                                ? 'bg-slate-50/80 dark:bg-white/[0.02] border-slate-200/80 dark:border-white/10 hover:border-emerald-500/40'
                                : 'bg-rose-500/[0.06] border-rose-500/30'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {mod.label}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                {mod.desc}
                              </div>
                            </div>
                            {enabled ? (
                              <ToggleRight className="size-6 text-emerald-500 shrink-0" />
                            ) : (
                              <ToggleLeft className="size-6 text-rose-500 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Save Button */}
                  <div className="flex items-center justify-end gap-3 pt-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Changes apply instantly site-wide — no redeployment needed.</p>
                    <button
                      type="button"
                      onClick={handleSaveSiteConfig}
                      disabled={isSavingConfig}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold shadow-sm shadow-emerald-600/30 transition-all cursor-pointer"
                    >
                      {isSavingConfig ? (
                        <RefreshCw className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      <span>{isSavingConfig ? 'Saving...' : 'Save All Changes'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      )}

        {/* Feedback / Contact Internal Note Modal */}
        {noteModalFeedback && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div
              className="fixed inset-0"
              onClick={() => triagingFeedbackId === null && setNoteModalFeedback(null)}
            />
            <div className="relative w-full max-w-md p-6 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 shadow-2xl space-y-4 z-10 bg-white dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Internal Triage Note (#{noteModalFeedback.id})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[300px]">
                    {noteModalFeedback.email || noteModalFeedback.user_type}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNoteModalFeedback(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <textarea
                rows={4}
                value={feedbackNoteInput}
                onChange={(e) => setFeedbackNoteInput(e.target.value)}
                placeholder="Add internal resolution note (e.g., Replied via Gmail, Bug fixed in commit...)..."
                className="w-full px-3 py-2 rounded-xl glass-input text-xs focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNoteModalFeedback(null)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={triagingFeedbackId !== null}
                  onClick={async () => {
                    await handleTriageFeedback(noteModalFeedback.id, { adminNote: feedbackNoteInput });
                    setNoteModalFeedback(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  Save Note
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Custom Quota Allocation Modal (Daily AI + Daily Audit Limits) */}
        {creditModalUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div
              className="fixed inset-0"
              onClick={() => !isSubmittingCreditModal && setCreditModalUser(null)}
            />
            <div className="relative w-full max-w-md p-6 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 z-10 bg-white dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <SlidersHorizontal className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Adjust Daily AI, Audit &amp; Keyword Limits
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                      {creditModalUser.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCreditModalUser(null)}
                  disabled={isSubmittingCreditModal}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Daily AI Limit */}
                <div className="space-y-2 p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-800 dark:text-slate-100">
                      Daily AI Credits Limit
                    </label>
                    <span className="font-mono text-[11px] text-slate-500">
                      Current: {creditModalUser.currentAiLimit}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={1}
                      value={customLimitInput}
                      onChange={(e) => setCustomLimitInput(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full px-3.5 py-2 rounded-xl glass-input text-sm font-mono font-bold focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                      AI / day
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[5, 10, 25, 50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCustomLimitInput(preset)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-all border cursor-pointer ${
                          customLimitInput === preset
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Daily Audit Limit */}
                <div className="space-y-2 p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-800 dark:text-slate-100">
                      Daily URL Audit Limit
                    </label>
                    <span className="font-mono text-[11px] text-slate-500">
                      Current: {creditModalUser.currentAuditLimit}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={1}
                      value={customAuditLimitInput}
                      onChange={(e) => setCustomAuditLimitInput(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full px-3.5 py-2 rounded-xl glass-input text-sm font-mono font-bold focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                      audits / day
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[20, 50, 100, 200, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCustomAuditLimitInput(preset)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-all border cursor-pointer ${
                          customAuditLimitInput === preset
                            ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Daily SERP Keyword Search Limit */}
                <div className="space-y-2 p-3.5 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-800 dark:text-slate-100">
                      Daily Keyword Search Limit
                    </label>
                    <span className="font-mono text-[11px] text-slate-500">
                      Current: {creditModalUser.currentSerpLimit}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={1}
                      value={customSerpLimitInput}
                      onChange={(e) => setCustomSerpLimitInput(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full px-3.5 py-2 rounded-xl glass-input text-sm font-mono font-bold focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                      searches / day
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[5, 10, 25, 50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCustomSerpLimitInput(preset)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-all border cursor-pointer ${
                          customSerpLimitInput === preset
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-white/5">
                <button
                  type="button"
                  onClick={() => setCreditModalUser(null)}
                  disabled={isSubmittingCreditModal}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmittingCreditModal}
                  onClick={async () => {
                    setIsSubmittingCreditModal(true);
                    try {
                      if (customLimitInput !== creditModalUser.currentAiLimit) {
                        await executeUserAction(creditModalUser.email, 'ADJUST_CREDITS', customLimitInput);
                      }
                      if (customAuditLimitInput !== creditModalUser.currentAuditLimit) {
                        await executeUserAction(creditModalUser.email, 'ADJUST_AUDIT_CREDITS', customAuditLimitInput);
                      }
                      if (customSerpLimitInput !== creditModalUser.currentSerpLimit) {
                        await executeUserAction(creditModalUser.email, 'ADJUST_SERP_CREDITS', customSerpLimitInput);
                      }
                      setCreditModalUser(null);
                    } finally {
                      setIsSubmittingCreditModal(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingCreditModal && <RefreshCw className="size-3 animate-spin" />}
                  <span>Save Limits</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
