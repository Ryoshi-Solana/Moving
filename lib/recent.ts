/** Recent investigations, kept in this browser. `query` reopens the asset, `label` is what is shown. */
export interface RecentQuery {
  query: string;
  label: string;
}

export const RECENT_MAX = 6;
const TEXT_MAX = 64;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= TEXT_MAX;

/** Earlier versions stored plain strings; those still load. */
export function parseRecent(raw: string | null): RecentQuery[] {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: RecentQuery[] = [];
  for (const item of data) {
    if (isText(item)) out.push({ query: item, label: item });
    else if (item && typeof item === 'object' && isText(item.query) && isText(item.label)) out.push({ query: item.query, label: item.label });
  }
  return out.slice(0, RECENT_MAX);
}

/** Newest first, one entry per label. */
export function addRecent(list: RecentQuery[], entry: RecentQuery): RecentQuery[] {
  const label = entry.label.toUpperCase();
  return [entry, ...list.filter((r) => r.label.toUpperCase() !== label)].slice(0, RECENT_MAX);
}
