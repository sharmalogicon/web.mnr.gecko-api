"use client";
import React, { type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { describeError } from '@/lib/api/error-ui';
import { ApiError } from '@/lib/api/problem';

export interface ErrorStateProps {
  /** Friendly headline. Default: what the server said. */
  title?: string;
  /** One-paragraph description. Default: the server's detail. */
  description?: ReactNode;
  /** Retry handler — wires to the page's data-fetch trigger. */
  onRetry?: () => void;
  error?: ApiError | { code?: string; message?: string };
}

/** Shows only what the server sent: code and reference appear when they are present. */
export function ErrorState({ title, description, onRetry, error }: ErrorStateProps) {
  const api = error instanceof ApiError ? error : null;
  const described = api && describeError(api);
  // Status 0 / -1 codes are the client's own, not the server's.
  const code = api && api.status <= 0 ? null : error?.code;
  const reference = api?.reference;
  const message = api ? null : error?.message;

  const handleCopy = () => {
    const details = { status: api?.status, title: api?.title, detail: api?.detail, code, reference, message };
    void navigator.clipboard.writeText(JSON.stringify(details, (_, v) => v ?? undefined, 2));
  };

  return (
    <div>
      <EmptyState
        variant="error"
        icon="alertCircle"
        title={title ?? described?.title ?? 'Something went wrong.'}
        description={description ?? described?.message}
        primary={onRetry ? { label: 'Try again', onClick: onRetry } : undefined}
      />
      {(code || reference || message) && (
        <div className="flex justify-center">
          <details className="gecko-error-disclosure">
            <summary>Show details</summary>
            <div className="gecko-error-disclosure-body">
              {code && <div>Code <span className="ml-4">{code}</span></div>}
              {reference && <div>Reference <span className="ml-4">{reference}</span></div>}
              {message && <div>Message <span className="ml-4">{message}</span></div>}
              <button
                type="button"
                className="gecko-btn gecko-btn-outline gecko-btn-sm mt-3"
                onClick={handleCopy}
              >
                <Icon name="copy" size={14} /> Copy details
              </button>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
