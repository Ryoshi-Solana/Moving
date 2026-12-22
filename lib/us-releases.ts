/**
 * The three scheduled US releases that move markets the most.
 *
 * Inflation and jobs dates: the White House schedule of principal economic
 * indicators, with 2025 and 2026 corrected to the days they really came out
 * after the government shutdowns. Fed dates: the Federal Reserve's own FOMC
 * calendar (last day of each meeting; October 2027 is a strategy meeting with
 * no scheduled decision, so it is left out). Extend it every autumn, when the next
 * year is published; without a date the page simply makes no claim.
 */

export type ReleaseKind = 'cpi' | 'jobs' | 'fed';

export const RELEASE_LABEL: Record<ReleaseKind, string> = {
  cpi: 'US inflation report (CPI)',
  jobs: 'US jobs report',
  fed: 'Federal Reserve rate decision'
};

const DATES: Record<ReleaseKind, string[]> = {
  cpi: [
    '2024-01-11', '2024-02-13', '2024-03-12', '2024-04-10', '2024-05-15', '2024-06-12', '2024-07-11', '2024-08-14', '2024-09-11', '2024-10-10', '2024-11-13', '2024-12-11',
    '2025-01-15', '2025-02-12', '2025-03-12', '2025-04-10', '2025-05-13', '2025-06-11', '2025-07-15', '2025-08-12', '2025-09-11', '2025-10-24', '2025-12-18',
    '2026-01-13', '2026-02-13', '2026-03-11', '2026-04-10', '2026-05-12', '2026-06-10', '2026-07-14', '2026-08-12', '2026-09-11', '2026-10-14', '2026-11-10', '2026-12-10',
    '2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'
  ],
  jobs: [
    '2024-01-05', '2024-02-02', '2024-03-08', '2024-04-05', '2024-05-03', '2024-06-07', '2024-07-05', '2024-08-02', '2024-09-06', '2024-10-04', '2024-11-01', '2024-12-06',
    '2025-01-10', '2025-02-07', '2025-03-07', '2025-04-04', '2025-05-02', '2025-06-06', '2025-07-03', '2025-08-01', '2025-09-05', '2025-11-20', '2025-12-16',
    '2026-01-09', '2026-02-11', '2026-03-06', '2026-04-03', '2026-05-08', '2026-06-05', '2026-07-02', '2026-08-07', '2026-09-04', '2026-10-02', '2026-11-06', '2026-12-04',
    '2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'
  ],
  fed: [
    '2024-01-31', '2024-03-20', '2024-05-01', '2024-06-12', '2024-07-31', '2024-09-18', '2024-11-07', '2024-12-18',
    '2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-10-29', '2025-12-10',
    '2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09',
    '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17'
  ]
};

/** New York clock time of each release, in minutes after midnight. */
const CLOCK: Record<ReleaseKind, number> = { cpi: 510, jobs: 510, fed: 840 };

/** The date of the nth Sunday of a month, UTC. */
function sunday(year: number, month: number, nth: number): number {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return Date.UTC(year, month, 1 + ((7 - first) % 7) + (nth - 1) * 7);
}

/** Unix seconds for a New York clock time. US summer time: second Sunday of March to first of November. */
export function newYork(date: string, minutes: number): number {
  const day = Date.parse(`${date}T00:00:00Z`);
  const year = Number(date.slice(0, 4));
  const summer = day >= sunday(year, 2, 2) && day < sunday(year, 10, 1);
  return day / 1000 + minutes * 60 + (summer ? 4 : 5) * 3600;
}

export interface Release {
  kind: ReleaseKind;
  t: number;
}

export const RELEASES: Release[] = (Object.keys(DATES) as ReleaseKind[])
  .flatMap((kind) => DATES[kind].map((date) => ({ kind, t: newYork(date, CLOCK[kind]) })))
  .sort((a, b) => a.t - b.t);

/** A move that starts this close after a release (seconds) counts as timed with it. */
export const RELEASE_BEFORE = 300;
export const RELEASE_AFTER = 1200;

/** The release a move starting at `start` lines up with. */
export function releaseAt(start: number, releases = RELEASES): Release | null {
  return releases.find((r) => start >= r.t - RELEASE_BEFORE && start <= r.t + RELEASE_AFTER) ?? null;
}
