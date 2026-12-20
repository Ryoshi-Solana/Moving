'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Tabs with a sliding indicator. WAI-ARIA tabs pattern: one tab stop, arrow
 * keys (and Home/End) move and select, the indicator slides with transform.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  idPrefix,
  renderLabel
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** When set, tabs get ids `${idPrefix}-tab-${option}` and control `${idPrefix}-panel`. */
  idPrefix?: string;
  renderLabel?: (option: T) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const active = ref.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
      if (active) setPill({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    // Re-measure once fonts settle and on resize, so the pill never drifts.
    void document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [value]);

  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      className="seg"
      onKeyDown={(event) => {
        const i = options.indexOf(value);
        let next = -1;
        if (event.key === 'ArrowRight') next = (i + 1) % options.length;
        else if (event.key === 'ArrowLeft') next = (i - 1 + options.length) % options.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = options.length - 1;
        if (next < 0 || disabled) return;
        event.preventDefault();
        onChange(options[next]);
        ref.current?.querySelector<HTMLButtonElement>(`[data-value="${options[next]}"]`)?.focus();
      }}
    >
      <span aria-hidden="true" className="seg-pill" style={pill ? { width: pill.width, transform: `translateX(${pill.left}px)` } : { opacity: 0 }} />
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="tab"
          data-value={option}
          id={idPrefix ? `${idPrefix}-tab-${option}` : undefined}
          aria-controls={idPrefix ? `${idPrefix}-panel` : undefined}
          aria-selected={option === value}
          tabIndex={option === value ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(option)}
          className="seg-btn whitespace-nowrap disabled:cursor-not-allowed"
        >
          {renderLabel ? renderLabel(option) : option}
        </button>
      ))}
    </div>
  );
}
