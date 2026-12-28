'use client';

import React, { useState, useEffect } from 'react';
import { FloatingFeedbackButton } from './FloatingFeedbackButton';
import { FeedbackModal } from './FeedbackModal';

export const ClientFeedbackWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [hasCompletedAudit, setHasCompletedAudit] = useState(false);

  useEffect(() => {
    // Only display the floating feedback widget if the user has performed at least one audit
    if (localStorage.getItem('has_completed_audit') === 'true') {
      setHasCompletedAudit(true);
    }

    let promptTimer: ReturnType<typeof setTimeout> | null = null;

    const handleToolExecuted = () => {
      localStorage.setItem('has_completed_audit', 'true');
      setHasCompletedAudit(true);

      const hasSubmitted = localStorage.getItem('has_submitted_feedback') === 'true';
      const hasPromptedOnce = sessionStorage.getItem('analyzeserp_feedback_prompted') === 'true';
      if (!hasSubmitted && !hasPromptedOnce) {
        if (promptTimer) clearTimeout(promptTimer);
        // Wait 18s so users can read results first, and skip auto-open if another dialog is open
        promptTimer = setTimeout(() => {
          const activeDialog = document.querySelector('[role="dialog"]');
          if (!activeDialog) {
            sessionStorage.setItem('analyzeserp_feedback_prompted', 'true');
            setIsFeedbackOpen(true);
          }
        }, 18000);
      }
    };

    window.addEventListener('tool_executed', handleToolExecuted);
    return () => {
      window.removeEventListener('tool_executed', handleToolExecuted);
      if (promptTimer) clearTimeout(promptTimer);
    };
  }, []);

  return (
    <>
      {children}
      {hasCompletedAudit && (
        <FloatingFeedbackButton onOpenFeedback={() => setIsFeedbackOpen(true)} />
      )}
      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} />
    </>
  );
};
