"use client";
import { Icon } from '@/components/ui/Icon';
import { describeError, splitFieldErrors } from '@/lib/api/error-ui';
import type { ApiError } from '@/lib/api/problem';

interface ApiErrorAlertProps {
  error: ApiError | null;
  /** Field paths the form shows messages beside (`lines[0].qty`); the rest is listed here. */
  fields?: readonly string[];
  /** Reloads the record. Offered on a stale version; until pressed the form keeps what the user typed. */
  onReload?: () => void;
}

/** Above a form: what the server answered to a save. */
export function ApiErrorAlert({ error, fields = [], onReload }: ApiErrorAlertProps) {
  if (!error || error.code === 'aborted') return null;
  const d = describeError(error);
  const form = splitFieldErrors(error, fields).form;
  return (
    <div className={`gecko-alert ${d.tone === 'danger' ? 'gecko-alert-error' : 'gecko-alert-warning'}`} role="alert">
      <div className="flex-1">
        <strong>{d.title}</strong>
        {d.message && <div>{d.message}</div>}
        {form.map((m) => (
          <div key={m}>{m}</div>
        ))}
        {error.reference && (
          <div className="flex items-center gap-2">
            <span className="gecko-text-mono">{error.reference}</span>
            <button
              type="button"
              className="gecko-btn gecko-btn-ghost gecko-btn-sm"
              onClick={() => void navigator.clipboard.writeText(error.reference ?? '')}
            >
              <Icon name="copy" size={14} /> Copy
            </button>
          </div>
        )}
      </div>
      {d.reload && onReload && (
        <button type="button" className="gecko-btn gecko-btn-outline gecko-btn-sm" onClick={onReload}>
          Reload
        </button>
      )}
    </div>
  );
}
