'use client';

import { useEffect, useRef } from 'react';

interface UseFocusTrapOptions {
  isOpen: boolean;
  onClose: () => void;
  autoFocus?: boolean;
}

// Tracks stacked open modals in LIFO order so pressing Escape closes only the topmost dialog.
const activeModalStack: symbol[] = [];

/**
 * Accessible Focus Trap Hook for WCAG 2.2 AA Compliance
 * - Traps Tab & Shift+Tab within modal container
 * - Dismisses only the topmost active dialog on Escape key
 * - Restores focus to the trigger element upon modal close
 */
export function useFocusTrap<T extends HTMLElement = HTMLDivElement>({
  isOpen,
  onClose,
  autoFocus = true,
}: UseFocusTrapOptions) {
  const containerRef = useRef<T>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const trapToken = Symbol('focus-trap');
    activeModalStack.push(trapToken);

    // Save previously focused element to restore upon close
    if (typeof document !== 'undefined') {
      previousActiveElement.current = document.activeElement as HTMLElement;
    }

    const container = containerRef.current;
    if (!container) {
      const idx = activeModalStack.lastIndexOf(trapToken);
      if (idx !== -1) activeModalStack.splice(idx, 1);
      return;
    }

    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])';

    // Auto-focus first focusable element or container
    if (autoFocus) {
      const focusable = container.querySelectorAll<HTMLElement>(focusableSelector);
      if (focusable.length > 0) {
        requestAnimationFrame(() => {
          focusable[0]?.focus();
        });
      } else {
        container.setAttribute('tabindex', '-1');
        container.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeModalStack[activeModalStack.length - 1] !== trapToken) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      if (e.key !== 'Tab') return;

      const focusableElements = Array.from(
        container.querySelectorAll<HTMLElement>(focusableSelector)
      ).filter((el) => el.offsetParent !== null); // Visible elements only

      if (focusableElements.length === 0) {
        e.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        // Shift + Tab: Wrap around from first to last element
        if (document.activeElement === firstElement || document.activeElement === container) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab: Wrap around from last to first element
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const idx = activeModalStack.lastIndexOf(trapToken);
      if (idx !== -1) activeModalStack.splice(idx, 1);

      // Restore focus to original trigger element
      if (previousActiveElement.current && typeof previousActiveElement.current.focus === 'function') {
        previousActiveElement.current.focus();
      }
    };
  }, [isOpen, onClose, autoFocus]);

  return containerRef;
}
