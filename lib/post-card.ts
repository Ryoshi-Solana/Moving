/** Draws the square card for a story. Browser only, so it costs the server nothing. */
import { postFacts } from '@/lib/post';
import type { Story } from '@/types';

export const CARD_SIZE = 1080;
const SCALE = 2;
const INK = '#071428';
const PAPER = '#eef4fc';

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (ctx.measureText(next).width <= width || !lines[lines.length - 1]) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  return lines;
}

export function drawCard(canvas: HTMLCanvasElement, story: Story, asOf: number, mark: HTMLImageElement | null, font: string) {
  canvas.width = canvas.height = CARD_SIZE * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(SCALE, SCALE);
  const facts = postFacts(story, asOf);
  const set = (size: number, weight = 700) => {
    ctx.font = `${weight} ${size}px ${font}`;
  };
  /** Shrinks the type until the text fits on one line. */
  const fit = (text: string, size: number, width: number) => {
    for (set(size); ctx.measureText(text).width > width && size > 24; set((size -= 2)));
  };

  ctx.fillStyle = '#09111f';
  ctx.fillRect(0, 0, CARD_SIZE, CARD_SIZE);
  ctx.textBaseline = 'alphabetic';
  if (mark) ctx.drawImage(mark, 64, 60, 56, 56);
  ctx.fillStyle = PAPER;
  set(34);
  ctx.fillText('MOVING', 136, 100);

  fit(story.name, 92, 952);
  ctx.fillText(story.name, 64, 236);
  ctx.fillStyle = '#b8c7dd';
  set(32, 400);
  ctx.fillText(`$${story.symbol} · ${facts.when}`, 64, 290);

  const top = 336;
  const height = 632;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(64, top, 952, height, 44);
  ctx.clip();
  ctx.fillStyle = facts.up ? '#7cc0ff' : '#ff927c';
  ctx.fillRect(64, top, 952, height);

  ctx.fillStyle = INK;
  set(150);
  ctx.fillText(facts.pct, 104, top + 170);
  const after = 104 + ctx.measureText(facts.pct).width + 24;
  fit(facts.window, 38, 976 - after);
  ctx.fillText(facts.window, after, top + 170);

  set(44);
  const headline = wrap(ctx, story.headline, 872).slice(0, 2);
  headline.forEach((line, i) => ctx.fillText(line, 104, top + 250 + i * 52));
  if (facts.market) {
    set(30, 400);
    ctx.fillText(`Typical large coin in the same stretch: ${facts.market}`, 104, top + 254 + headline.length * 52);
  }

  const { line } = story;
  const low = Math.min(...line);
  const range = Math.max(...line) - low || 1;
  const bottom = top + height;
  const x = (i: number) => 64 + (i / Math.max(line.length - 1, 1)) * 952;
  const y = (v: number) => bottom - 30 - ((v - low) / range) * 180;
  if (story.move) {
    const at = (t: number) => 64 + Math.min(1, Math.max(0, (t - (asOf - 86_400)) / 86_400)) * 952;
    ctx.fillStyle = 'rgba(7,20,40,.12)';
    ctx.fillRect(at(story.move.start), bottom - 230, Math.max(6, at(story.move.end) - at(story.move.start)), 230);
  }
  ctx.beginPath();
  line.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineTo(x(line.length - 1), bottom);
  ctx.lineTo(x(0), bottom);
  ctx.fillStyle = 'rgba(7,20,40,.12)';
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = PAPER;
  set(38);
  ctx.fillText('whymoving.fun', 64, 1030);
  ctx.fillStyle = '#b8c7dd';
  set(24, 400);
  ctx.textAlign = 'right';
  ctx.fillText('Coinbase prices. Not financial advice.', 1016, 1028);
  ctx.textAlign = 'left';
}
