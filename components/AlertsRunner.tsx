'use client';

import { useEffect, useRef } from 'react';

import { alerts, dismissToast, toast, useAlerts, useToasts } from '@/components/stores';
import { dueAlerts, pendingKeys } from '@/lib/alerts';
import { formatPrice } from '@/lib/format';
import type { WatchResponse } from '@/types';

const POLL_MS = 60_000;
/** A forgotten tab must not use up the data plan, so it checks far less often. */
const HIDDEN_POLL_MS = 15 * 60_000;

/**
 * Checks price alerts while a MOVING tab is open, and shows the toasts.
 * Prices come from /api/watch, the same cached endpoint the watchlist uses, so
 * an alert is judged on the same quote the dossier shows. There is no server
 * behind this: close every tab and nothing is checked, and the page says so.
 */
export function AlertsRunner() {
  const list = useAlerts();
  const busy = useRef(false);
  const checkedAt = useRef(0);
  const waiting = pendingKeys(list).join(',');

  useEffect(() => {
    if (!waiting) return;

    async function check() {
      if (busy.current) return;
      if (document.visibilityState !== 'visible' && Date.now() - checkedAt.current < HIDDEN_POLL_MS) return;
      busy.current = true;
      checkedAt.current = Date.now();
      try {
        const res = await fetch(`/api/watch?keys=${encodeURIComponent(waiting)}`);
        if (!res.ok) return;
        const body = (await res.json()) as WatchResponse;
        const prices: Record<string, number | null> = {};
        for (const r of body.readings) prices[r.key] = r.price;
        const due = dueAlerts(alerts.list(), prices);
        if (due.length === 0) return;
        alerts.markDue(due, prices);
        for (const a of due) {
          const text = `${a.symbol} reached ${formatPrice(a.level)} (${a.label.toLowerCase()}, ${a.direction === 'above' ? 'moving up' : 'moving down'}). Last price ${formatPrice(prices[a.key])}.`;
          toast(text);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification(`${a.symbol} alert`, { body: text, tag: a.id });
            } catch {
              /* Notifications can be blocked at the OS level; the toast already showed. */
            }
          }
        }
      } catch {
        /* Offline or provider down: try again next tick. */
      } finally {
        busy.current = false;
      }
    }

    void check();
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [waiting]);

  return <Toasts />;
}

function Toasts() {
  const toasts = useToasts();
  if (toasts.length === 0) return null;
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 sm:bottom-4">
      {toasts.map((t) => (
        <div key={t.id} className="pop pointer-events-auto flex w-full max-w-[460px] items-start gap-3 rounded-[8px] border border-line-strong bg-overlay p-4 text-14 text-ink shadow-toast">
          <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />
          <p className="min-w-0 flex-1">{t.text}</p>
          <button type="button" onClick={() => dismissToast(t.id)} className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] text-ink-3 hover:text-ink" aria-label="Dismiss alert">
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ))}
    </div>
  );
}
