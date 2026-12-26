'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/Button';
import { useStories } from '@/components/useStories';
import { postCaption, postFacts, worthPosting } from '@/lib/post';
import { drawCard } from '@/lib/post-card';
import { SITE_URL } from '@/lib/site';
import type { StoriesResponse, Story } from '@/types';

/** Today's largest moves, each as a picture and a caption ready to post. */
export function PostKit() {
  const state = useStories();

  if (state.status === 'loading') return <div className="tile skeleton min-h-[640px]" role="status" aria-label="Loading today's moves" />;
  const stories = state.status === 'done' ? state.data.stories.filter(worthPosting) : [];
  if (state.status === 'error' || !stories.length) {
    return (
      <p className="tile text-18 text-ink-2">
        {state.status === 'error' ? "Today's moves could not be read just now. Reload in a few minutes." : 'No coin has moved enough to post about yet. Reload later.'}
      </p>
    );
  }
  return <Picker stories={stories} asOf={(state as { data: StoriesResponse }).data.asOf} />;
}

function Picker({ stories, asOf }: { stories: Story[]; asOf: number }) {
  const [symbol, setSymbol] = useState(stories[0].symbol);
  const story = stories.find((s) => s.symbol === symbol) ?? stories[0];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState(() => postCaption(story, asOf, SITE_URL));
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    setFile(null);
    setNote('');
    setCaption(postCaption(story, asOf, SITE_URL));
    const mark = new Image();
    const loaded = new Promise<HTMLImageElement | null>((done) => {
      mark.onload = () => done(mark);
      mark.onerror = () => done(null);
      mark.src = '/moving-mark.svg';
    });
    const font = getComputedStyle(document.body).fontFamily;
    Promise.all([loaded, document.fonts.load(`700 40px ${font}`).catch(() => []), document.fonts.load(`400 40px ${font}`).catch(() => [])]).then(([image]) => {
      const target = canvas.current;
      if (!alive || !target) return;
      drawCard(target, story, asOf, image, font);
      // Made ahead of the tap: phones only share files during the tap itself.
      target.toBlob((blob) => {
        if (alive && blob) setFile(new File([blob], `moving-${story.symbol.toLowerCase()}.png`, { type: 'image/png' }));
      }, 'image/png');
    });
    return () => {
      alive = false;
    };
  }, [story, asOf]);

  const copy = () =>
    navigator.clipboard?.writeText(caption).then(
      () => setNote('Caption copied'),
      () => setNote('Copying was blocked. Select the caption and copy it.')
    );

  const save = () => {
    if (!file) return;
    if (navigator.canShare?.({ files: [file] })) {
      // The share sheet on a phone also offers "Save Image".
      navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const facts = postFacts(story, asOf);
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
      <div className="tile lg:col-span-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Coin">
          {stories.map((s) => (
            <Button key={s.symbol} variant={s.symbol === story.symbol ? 'ink' : 'secondary'} size="md" aria-pressed={s.symbol === story.symbol} onClick={() => setSymbol(s.symbol)}>
              <span className="num">
                {s.symbol} {postFacts(s, asOf).pct}
              </span>
            </Button>
          ))}
        </div>
      </div>
      <div className="tile">
        <canvas ref={canvas} className="aspect-square w-full rounded-2xl bg-raised" role="img" aria-label={`Card: ${story.name} ${facts.pct} ${facts.window}. ${story.headline}.`} />
        <Button className="mt-4 w-full" onClick={save} disabled={!file}>
          Save image
        </Button>
      </div>
      <div className="tile flex flex-col">
        <label htmlFor="caption" className="text-18 font-semibold">
          Caption
        </label>
        <textarea id="caption" value={caption} onChange={(e) => setCaption(e.target.value)} rows={11} className="mt-3 w-full flex-1 resize-y rounded-2xl bg-raised p-4 text-16 text-ink" />
        <Button className="mt-4 w-full" onClick={copy}>
          Copy caption
        </Button>
        <p role="status" className="mt-2 min-h-[20px] text-14 text-ink-2">
          {note}
        </p>
        <p className="mt-2 text-13 text-ink-3">The figures are from the moment this page loaded. Post soon, or reload for new ones.</p>
      </div>
    </div>
  );
}
