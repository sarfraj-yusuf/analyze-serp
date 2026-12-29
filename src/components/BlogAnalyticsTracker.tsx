'use client';

import { useEffect, useRef } from 'react';

interface BlogAnalyticsTrackerProps {
  slug: string;
  disabled?: boolean;
}

function dispatchTrackEvent(slug: string, eventType: 'view' | 'read_complete') {
  const payload = JSON.stringify({ slug, eventType });
  if (eventType === 'read_complete' && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const blob = new Blob([payload], { type: 'application/json' });
    const sent = navigator.sendBeacon('/api/blog/track', blob);
    if (sent) return;
  }
  fetch('/api/blog/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function BlogAnalyticsTracker({ slug, disabled = false }: BlogAnalyticsTrackerProps) {
  const readSentRef = useRef(false);

  useEffect(() => {
    if (disabled || !slug || typeof window === 'undefined') return;

    const viewKey = `analyzeserp_blog_view_${slug}`;
    const readKey = `analyzeserp_blog_read_${slug}`;

    // 1. Record view once per tab session after 800ms to filter instant bounces
    const viewTimer = window.setTimeout(() => {
      try {
        if (sessionStorage.getItem(viewKey)) return;
        sessionStorage.setItem(viewKey, '1');
      } catch {
        // Proceed if sessionStorage is unavailable
      }
      dispatchTrackEvent(slug, 'view');
    }, 800);

    // 2. Record read completion once user stays >= 8s AND scrolls >= 70%
    try {
      if (sessionStorage.getItem(readKey)) {
        readSentRef.current = true;
      }
    } catch {}

    const mountedAt = Date.now();
    let maxScrollPct = 0;
    let ticking = false;

    const tryMarkReadComplete = () => {
      if (readSentRef.current) return;
      if (maxScrollPct >= 70 && Date.now() - mountedAt >= 8000) {
        readSentRef.current = true;
        try {
          sessionStorage.setItem(readKey, '1');
        } catch {}
        dispatchTrackEvent(slug, 'read_complete');
      }
    };

    const handleScroll = () => {
      if (readSentRef.current || ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const scrollableHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        if (scrollableHeight > 0) {
          const pct = (window.scrollY / scrollableHeight) * 100;
          if (pct > maxScrollPct) maxScrollPct = pct;
        } else {
          maxScrollPct = 100;
        }
        tryMarkReadComplete();
        ticking = false;
      });
    };

    const readDelayTimer = window.setTimeout(() => {
      handleScroll();
    }, 8500);

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.clearTimeout(viewTimer);
      window.clearTimeout(readDelayTimer);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [slug, disabled]);

  return null;
}
