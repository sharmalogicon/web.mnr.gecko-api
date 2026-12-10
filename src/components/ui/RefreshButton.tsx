"use client";
import React, { useState } from 'react';
import { useErrorToast } from '@/lib/api/error-ui';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';

// Ported verbatim from TOS sibling repo (web.tos.gecko-api) — Phase 7.1 design parity.

type Variant = 'ghost' | 'outline' | 'primary';

interface RefreshButtonProps {
  /** Button label. Default "Refresh". */
  label?: string;
  /** Resource being refreshed — appears in the toast (e.g. "Bookings"). */
  resource?: string;
  variant?: Variant;
  /** Icon size in px. Default 14. */
  iconSize?: number;
  className?: string;
  style?: React.CSSProperties;
  /** Optional callback fired before the toast — use to trigger real refetch. */
  onRefresh?: () => void;
  /** Real refetch: no toast, the button is disabled while it runs. */
  onRefetch?: () => Promise<unknown> | void;
}

/**
 * Standard "Refresh" button. Fires an info toast confirming the action.
 * When the data layer exists, swap the toast call for the real refetch
 * trigger — every page using <RefreshButton> updates automatically.
 */
export function RefreshButton({
  label = 'Refresh',
  resource,
  variant = 'outline',
  iconSize = 14,
  className = '',
  style,
  onRefresh,
  onRefetch,
}: RefreshButtonProps) {
  const { toast } = useToast();
  const showError = useErrorToast();
  const [busy, setBusy] = useState(false);

  const refetch = async (run: () => Promise<unknown> | void) => {
    setBusy(true);
    try {
      await run();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleClick = () => {
    if (onRefetch) {
      void refetch(onRefetch);
      return;
    }
    onRefresh?.();
    toast({
      variant: 'info',
      title: 'Refreshed',
      message: resource
        ? `${resource} reloaded with the latest data.`
        : 'Latest data loaded.',
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={`gecko-btn gecko-btn-${variant} gecko-btn-sm ${className}`.trim()}
      style={style}
    >
      <Icon name="refreshCcw" size={iconSize} /> {label}
    </button>
  );
}
