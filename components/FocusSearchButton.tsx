'use client';

import { Button } from '@/components/Button';

export function FocusSearchButton() {
  return (
    <Button
      size="lg"
      arrow
      onClick={() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        window.dispatchEvent(new Event('moving:focus-search'));
      }}
    >
      Investigate a coin
    </Button>
  );
}
