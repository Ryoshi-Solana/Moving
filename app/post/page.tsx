import type { Metadata } from 'next';

import { Footer } from '@/components/Chrome';
import { Masthead } from '@/components/Masthead';
import { PostKit } from '@/components/PostKit';
import { pageMeta } from '@/lib/site';

export const metadata: Metadata = {
  ...pageMeta({ title: 'Post a move · MOVING', description: "Today's largest moves as a picture and a caption.", path: '/post' }),
  robots: { index: false, follow: true }
};

export default function PostPage() {
  return (
    <>
      <Masthead />
      <main id="main" className="mx-auto min-h-[calc(100svh-64px)] max-w-shell px-4 py-8 min-[360px]:px-5 sm:px-8">
        <h1 className="display text-44">Post a move</h1>
        <p className="mb-6 mt-2 max-w-[60ch] text-16 text-ink-2">Pick a coin, save the picture, copy the caption.</p>
        <PostKit />
      </main>
      <Footer />
    </>
  );
}
