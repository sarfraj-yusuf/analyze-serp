import { NextResponse } from 'next/server';
import {
  getUserByEmail,
  adminUpdateUser,
  banIp,
  unbanIp,
  getBannedIps,
  updateSiteConfigurations,
  getSiteConfigurations,
  grantProToWaitlistEmail,
  updateFeedbackTriage,
  deleteFeedbackEntry,
  DbUser,
  SiteConfigurations,
} from '@/lib/db';

import { verifyAdminSession, recordAdminAudit } from '@/lib/auth-admin';
import { verifySameOrigin } from '@/lib/csrf';

async function applyAdminUserAction(
  user: DbUser,
  action: string,
  value: unknown,
  siteConfig?: SiteConfigurations
): Promise<
  | { ok: true; updatedUser: DbUser | null; message: string }
  | { ok: false; status: number; error: string }
> {
  const email = user.email;
  let success = false;
  let message = '';

  switch (action) {
    case 'ADJUST_CREDITS': {
      const newLimit = Math.floor(Number(value));
      if (!Number.isFinite(newLimit) || newLimit < 0 || newLimit > 100000) {
        return { ok: false, status: 400, error: 'Valid AI credit limit (0-100,000) is required.' };
      }
      success = await adminUpdateUser(email, { daily_ai_credits_limit: newLimit });
      message = `Daily AI credit limit for ${email} adjusted to ${newLimit}.`;
      break;
    }

    case 'ADJUST_AUDIT_CREDITS': {
      const newAuditLimit = Math.floor(Number(value));
      if (!Number.isFinite(newAuditLimit) || newAuditLimit < 0 || newAuditLimit > 100000) {
        return { ok: false, status: 400, error: 'Valid daily audit limit (0-100,000) is required.' };
      }
      success = await adminUpdateUser(email, { daily_audit_credits_limit: newAuditLimit });
      message = `Daily audit limit for ${email} adjusted to ${newAuditLimit}.`;
      break;
    }

    case 'ADJUST_SERP_CREDITS': {
      const newSerpLimit = Math.floor(Number(value));
      if (!Number.isFinite(newSerpLimit) || newSerpLimit < 0 || newSerpLimit > 100000) {
        return { ok: false, status: 400, error: 'Valid daily keyword search limit (0-100,000) is required.' };
      }
      success = await adminUpdateUser(email, { daily_serp_credits_limit: newSerpLimit });
      message = `Daily keyword search limit for ${email} adjusted to ${newSerpLimit}.`;
      break;
    }

    case 'ADD_BONUS_SERP_CREDITS': {
      const bonus = Math.floor(Number(value) || 5);
      if (!Number.isFinite(bonus) || bonus < 1 || bonus > 10000) {
        return { ok: false, status: 400, error: 'Valid positive bonus keyword search count required.' };
      }
      const newLimit = (user.daily_serp_credits_limit ?? 5) + bonus;
      success = await adminUpdateUser(email, { daily_serp_credits_limit: newLimit });
      message = `Added +${bonus} daily keyword searches to ${email}. New limit: ${newLimit}/day.`;
      break;
    }

    case 'ADD_BONUS_CREDITS': {
      const bonus = Math.floor(Number(value) || 10);
      if (!Number.isFinite(bonus) || bonus < 1 || bonus > 10000) {
        return { ok: false, status: 400, error: 'Valid positive bonus credit count required.' };
      }
      const newLimit = (user.daily_ai_credits_limit || 5) + bonus;
      success = await adminUpdateUser(email, { daily_ai_credits_limit: newLimit });
      message = `Added +${bonus} AI credits to ${email}. New daily limit: ${newLimit}.`;
      break;
    }

    case 'RESET_USAGE': {
      success = await adminUpdateUser(email, {
        daily_ai_credits_used: 0,
        daily_audit_credits_used: 0,
        daily_serp_credits_used: 0,
      });
      message = `Reset today's AI, audit, and keyword search usage for ${email} to 0.`;
      break;
    }

    case 'UPDATE_ROLE':
    case 'TOGGLE_ROLE': {
      const allowedRoles: ('user' | 'pro' | 'admin')[] = ['user', 'pro', 'admin'];
      const newRole: 'user' | 'pro' | 'admin' = allowedRoles.includes(value as any)
        ? (value as 'user' | 'pro' | 'admin')
        : value === 'pro'
        ? 'pro'
        : 'user';
      const defaultFreeAi = siteConfig?.credits?.freeUserDailyCredits || 5;
      const defaultProAi = Math.max(50, siteConfig?.credits?.proUserDailyCredits || 50);
      const defaultFreeSerp = siteConfig?.credits?.freeUserDailySerpCredits ?? 5;
      const defaultProSerp = Math.max(20, siteConfig?.credits?.proUserDailySerpCredits ?? 50);
      const newAiLimit =
        newRole === 'admin'
          ? Math.max(100, user.daily_ai_credits_limit || 100)
          : newRole === 'pro'
          ? Math.max(defaultProAi, user.daily_ai_credits_limit || defaultProAi)
          : defaultFreeAi;
      const newAuditLimit =
        newRole === 'admin'
          ? Math.max(1000, user.daily_audit_credits_limit || 1000)
          : newRole === 'pro'
          ? Math.max(200, user.daily_audit_credits_limit || 200)
          : 20;
      const newSerpLimit =
        newRole === 'admin'
          ? Math.max(100, user.daily_serp_credits_limit ?? 100)
          : newRole === 'pro'
          ? Math.max(defaultProSerp, user.daily_serp_credits_limit ?? defaultProSerp)
          : defaultFreeSerp;
      success = await adminUpdateUser(email, {
        role: newRole,
        daily_ai_credits_limit: newAiLimit,
        daily_audit_credits_limit: newAuditLimit,
        daily_serp_credits_limit: newSerpLimit,
      });
      message = `User ${email} role updated to ${newRole.toUpperCase()} (AI: ${newAiLimit}/day, Audits: ${newAuditLimit}/day, SERP: ${newSerpLimit}/day).`;
      break;
    }

    case 'TOGGLE_STATUS': {
      const newStatus = value === 'suspended' ? 'suspended' : 'active';
      success = await adminUpdateUser(email, { status: newStatus });
      message = `Account status for ${email} updated to ${newStatus.toUpperCase()}.`;
      break;
    }

    default:
      return { ok: false, status: 400, error: `Unknown admin action: ${action}` };
  }

  if (!success) {
    return { ok: false, status: 500, error: 'Database update failed.' };
  }

  const updatedUser = await getUserByEmail(email);
  return { ok: true, updatedUser, message };
}

export async function POST(req: Request) {
  try {
    // 1. CSRF / ORIGIN PROTECTION
    const originCheck = verifySameOrigin(req);
    if (!originCheck.valid) {
      return NextResponse.json(
        { error: originCheck.reason || 'Forbidden: Cross-site request rejected.' },
        { status: 403 }
      );
    }

    // 2. ADMIN AUTHENTICATION
    const authResult = await verifyAdminSession(req, '/api/admin/users/action');
    if (!authResult.authorized) {
      return NextResponse.json(
        { error: authResult.error || 'Unauthorized Admin Access.' },
        { status: authResult.status || 401 }
      );
    }

    // 3. PAYLOAD LIMIT & PARSING
    const contentLength = req.headers.get('content-length');
    if (contentLength && Number(contentLength) > 100 * 1024) {
      return NextResponse.json(
        { error: 'Payload too large (maximum 100 KB).' },
        { status: 413 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request payload.' },
        { status: 400 }
      );
    }

    const { action, email, emails, bulkAction, ip, reason, value, siteConfig, applyToExistingFreeUsers, feedbackId, triageStatus, adminNote } = body;

    // 1. IP Blacklist Security Actions
    if (action === 'BAN_IP') {
      if (!ip || typeof ip !== 'string') {
        return NextResponse.json({ error: 'Target IP address is required.' }, { status: 400 });
      }
      const ok = await banIp(ip, reason || 'Manual Admin Block', authResult.adminEmail || 'admin');
      const updatedBannedIps = await getBannedIps();
      if (ok) {
        recordAdminAudit(req, authResult.adminEmail, 'BAN_IP', 'ip', ip, `Banned IP ${ip}: ${reason || 'Manual Admin Block'}`);
      }
      return NextResponse.json({
        success: ok,
        message: `IP ${ip} has been added to blacklist.`,
        bannedIps: updatedBannedIps,
      });
    }

    if (action === 'UNBAN_IP') {
      if (!ip || typeof ip !== 'string') {
        return NextResponse.json({ error: 'Target IP address is required.' }, { status: 400 });
      }
      const ok = await unbanIp(ip);
      const updatedBannedIps = await getBannedIps();
      if (ok) {
        recordAdminAudit(req, authResult.adminEmail, 'UNBAN_IP', 'ip', ip, `Removed IP ${ip} from blacklist`);
      }
      return NextResponse.json({
        success: ok,
        message: `IP ${ip} has been removed from blacklist.`,
        bannedIps: updatedBannedIps,
      });
    }

    // 2. Live Site Controls & Announcements
    if (action === 'UPDATE_SITE_CONFIG') {
      if (!siteConfig || typeof siteConfig !== 'object') {
        return NextResponse.json({ error: 'Valid siteConfig object is required.' }, { status: 400 });
      }

      const updated = await updateSiteConfigurations(siteConfig, Boolean(applyToExistingFreeUsers));
      recordAdminAudit(
        req,
        authResult.adminEmail,
        'UPDATE_SITE_CONFIG',
        'site_config',
        'global',
        `Updated site controls (AI Master: ${updated.aiControls.globalAiEnabled ? 'ON' : 'OFF'}, ReqCap: ${updated.aiControls.dailyGlobalRequestCap}, TokCap: ${updated.aiControls.dailyGlobalTokenCap}, Maintenance: ${updated.maintenance.enabled ? updated.maintenance.level : 'OFF'}${applyToExistingFreeUsers ? ', applied free limits to existing users' : ''})`
      );
      return NextResponse.json({
        success: true,
        message: 'Live site configuration updated successfully.',
        siteConfig: updated,
      });
    }

    // 2.5 Grant Pro Access from Waitlist
    if (action === 'GRANT_WAITLIST_PRO') {
      if (!email || typeof email !== 'string' || !email.includes('@')) {
        return NextResponse.json({ error: 'Valid waitlist email is required.' }, { status: 400 });
      }
      const result = await grantProToWaitlistEmail(email);
      if (!result.success) {
        return NextResponse.json({ error: 'Failed to grant Pro access for waitlist email.' }, { status: 500 });
      }
      const normalized = email.trim().toLowerCase();
      recordAdminAudit(
        req,
        authResult.adminEmail,
        'GRANT_WAITLIST_PRO',
        'waitlist',
        normalized,
        result.upgradedExistingUser ? `Granted Pro & upgraded registered user ${normalized}` : `Pre-approved ${normalized} for Pro on signup`
      );
      return NextResponse.json({
        success: true,
        email: normalized,
        waitlistStatus: 'pro_granted',
        upgradedExistingUser: result.upgradedExistingUser,
        user: result.user,
        message: result.upgradedExistingUser
          ? `${normalized} upgraded to PRO immediately and marked Pro Granted.`
          : `${normalized} marked Pro Granted — will activate PRO automatically on first sign-in.`,
      });
    }

    // 2.6 Feedback & Inquiry Triage Actions
    if (action === 'TRIAGE_FEEDBACK') {
      const idNum = Number(feedbackId);
      if (!Number.isInteger(idNum) || idNum <= 0) {
        return NextResponse.json({ error: 'Valid feedbackId is required.' }, { status: 400 });
      }
      const updatedFeedback = await updateFeedbackTriage(idNum, {
        triage_status: triageStatus,
        admin_note: adminNote,
      });
      if (!updatedFeedback) {
        return NextResponse.json({ error: 'Feedback item not found.' }, { status: 404 });
      }
      recordAdminAudit(
        req,
        authResult.adminEmail,
        'TRIAGE_FEEDBACK',
        'feedback',
        idNum,
        `Status -> ${updatedFeedback.triage_status}${updatedFeedback.admin_note ? ` (Note: ${updatedFeedback.admin_note.slice(0, 80)})` : ''}`
      );
      return NextResponse.json({
        success: true,
        feedback: updatedFeedback,
        message: `Inquiry #${idNum} marked as ${updatedFeedback.triage_status?.toUpperCase() || 'UPDATED'}.`,
      });
    }

    if (action === 'DELETE_FEEDBACK') {
      const idNum = Number(feedbackId);
      if (!Number.isInteger(idNum) || idNum <= 0) {
        return NextResponse.json({ error: 'Valid feedbackId is required.' }, { status: 400 });
      }
      const deleted = await deleteFeedbackEntry(idNum);
      if (!deleted) {
        return NextResponse.json({ error: 'Feedback item not found.' }, { status: 404 });
      }
      recordAdminAudit(
        req,
        authResult.adminEmail,
        'DELETE_FEEDBACK',
        'feedback',
        idNum,
        `Deleted feedback/inquiry entry #${idNum}`
      );
      return NextResponse.json({
        success: true,
        deletedId: idNum,
        message: `Inquiry #${idNum} deleted.`,
      });
    }

    // 2.7 Bulk User Operations
    if (action === 'BULK_USER_ACTION') {
      if (!Array.isArray(emails) || emails.length === 0) {
        return NextResponse.json({ error: 'At least one user email is required for bulk actions.' }, { status: 400 });
      }
      if (!bulkAction || typeof bulkAction !== 'string') {
        return NextResponse.json({ error: 'bulkAction parameter is required.' }, { status: 400 });
      }

      const uniqueEmails = Array.from(
        new Set(emails.map((e: unknown) => (typeof e === 'string' ? e.trim() : '')).filter(Boolean))
      ).slice(0, 100);

      const currentSiteConfig = await getSiteConfigurations();
      const updatedUsers: DbUser[] = [];
      let skippedCount = 0;

      for (const targetEmail of uniqueEmails) {
        const targetUser = await getUserByEmail(targetEmail);
        if (!targetUser) {
          skippedCount += 1;
          continue;
        }
        const outcome = await applyAdminUserAction(targetUser, bulkAction, value, currentSiteConfig);
        if (outcome.ok && outcome.updatedUser) {
          updatedUsers.push(outcome.updatedUser);
        } else {
          if (!outcome.ok && outcome.status === 400) {
            return NextResponse.json({ error: outcome.error }, { status: 400 });
          }
          skippedCount += 1;
        }
      }

      recordAdminAudit(
        req,
        authResult.adminEmail,
        `BULK_${bulkAction}`,
        'users_batch',
        `${updatedUsers.length}_users`,
        `Applied ${bulkAction}${value !== undefined ? ` (${value})` : ''} to: ${updatedUsers.map((u) => u.email).slice(0, 10).join(', ')}${updatedUsers.length > 10 ? '...' : ''}`
      );

      return NextResponse.json({
        success: true,
        updatedUsers,
        skippedCount,
        message: `Bulk ${bulkAction} applied to ${updatedUsers.length} user${updatedUsers.length === 1 ? '' : 's'}${skippedCount > 0 ? ` (${skippedCount} skipped)` : ''}.`,
      });
    }

    // 3. Single User Management Actions
    if (!email) {
      return NextResponse.json(
        { error: 'Target user email is required.' },
        { status: 400 }
      );
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return NextResponse.json(
        { error: `User with email ${email} not found in database.` },
        { status: 404 }
      );
    }

    const currentSiteConfig = await getSiteConfigurations();
    const outcome = await applyAdminUserAction(user, action, value, currentSiteConfig);
    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    recordAdminAudit(
      req,
      authResult.adminEmail,
      action,
      'user',
      user.email,
      outcome.message
    );

    return NextResponse.json({
      success: true,
      message: outcome.message,
      user: outcome.updatedUser,
    });
  } catch (error: any) {
    console.error('[Admin User Action Error]:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error executing admin action.' },
      { status: 500 }
    );
  }
}
