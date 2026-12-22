'use client';

import { Analytics } from '@vercel/analytics/next';

/** Cookie-free page counts. What was searched is cut from the address before it is sent. */
export function SiteAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split(/[?#]/)[0].replace(/\/s\/.+$/, '/s') })} />;
}
