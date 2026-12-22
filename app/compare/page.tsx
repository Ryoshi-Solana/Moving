import type { Metadata } from 'next';

import { Footer } from '@/components/Chrome';
import { Compare } from '@/components/Compare';
import { Masthead } from '@/components/Masthead';

export const metadata: Metadata = {
  title: 'Compare coins · MOVING',
  description: 'Up to four coins side by side: the same figures, the same rules, and the differences in how each was measured.',
  alternates: { canonical: '/compare' }
};

export default function ComparePage() {
  return (
    <>
      <Masthead />
      <main id="main" className="min-h-[calc(100svh-64px)]">
        <Compare />
      </main>
      <Footer />
    </>
  );
}
