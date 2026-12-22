/** Reads headlines out of an RSS feed. Pure; services/why-report.ts fetches. */
import type { Headline } from '@/lib/why';

const CRYPTO = /\b(crypto\w*|bitcoin|ether(eum)?|digital assets?|stablecoins?|tokens?)\b/i;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex: string, code: string) => String.fromCodePoint(Math.min(parseInt(code, hex ? 16 : 10) || 32, 0x10ffff)))
    .replace(/&([a-z]+);/gi, (all, name: string) => ENTITIES[name.toLowerCase()] ?? all)
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseFeed(xml: string, source: string, host: string): Headline[] {
  const tag = (item: string, name: string) => decode(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(item)?.[1] ?? '');
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).slice(0, 60).flatMap((item) => {
    const title = tag(item, 'title').slice(0, 200);
    const link = tag(item, 'link');
    const t = Date.parse(tag(item, 'pubDate')) / 1000;
    const isPaid = /<category[^>]*>[^<]*(<!\[CDATA\[)?[^<\]]*(press release|sponsored)/i.test(item);
    let url: URL;
    try {
      url = new URL(link);
    } catch {
      return [];
    }
    return title && Number.isFinite(t) && !isPaid && url.protocol === 'https:' && url.hostname === host ? [{ title, url: url.href, source, t }] : [];
  });
}

/** Headlines that name the coin, plus regulator releases about crypto. */
export function relevant(list: Headline[], name: string): Headline[] {
  const word = name.trim().length >= 3 ? new RegExp(`\\b${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`) : null;
  return list.filter((h) => word?.test(h.title) || (h.source === 'the SEC' && CRYPTO.test(h.title)));
}
