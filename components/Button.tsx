import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

import { ArrowRightIcon, SpinnerIcon } from '@/components/icons';

export type ButtonVariant = 'primary' | 'ink' | 'outline' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

/** Class recipe shared by every button-like element. Styles live in globals.css (.btn). */
// Literal class names, not template strings: Tailwind only emits component
// classes it can find verbatim in source, so building `btn-${size}` would
// silently drop the styles from the production CSS.
const VARIANT: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  ink: 'btn-ink',
  outline: 'btn-outline',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost'
};
const SIZE: Record<ButtonSize, string> = { sm: 'btn-sm', md: 'btn-md', lg: 'btn-lg' };

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className = ''): string {
  return `btn ${VARIANT[variant]} ${SIZE[size]} ${className}`.trim();
}

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon. Replaced by a spinner while loading. */
  icon?: ReactNode;
  /** Adds an arrow that nudges right on hover. */
  arrow?: boolean;
  loading?: boolean;
  children: ReactNode;
  className?: string;
}

function Inner({ icon, arrow, loading, children }: Pick<BaseProps, 'icon' | 'arrow' | 'loading' | 'children'>) {
  return (
    <>
      {loading ? <SpinnerIcon className="h-4 w-4 shrink-0" /> : icon}
      <span>{children}</span>
      {arrow && !loading ? <ArrowRightIcon className="btn-arrow h-3.5 w-3.5 shrink-0" /> : null}
    </>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  arrow,
  loading,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: BaseProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      className={buttonClass(variant, size, className)}
    >
      <Inner icon={icon} arrow={arrow} loading={loading}>
        {children}
      </Inner>
    </button>
  );
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  icon,
  arrow,
  children,
  className,
  href,
  ...rest
}: Omit<BaseProps, 'loading'> & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string }) {
  const external = /^https?:\/\//.test(href);
  const classes = buttonClass(variant, size, className);
  const content = (
    <Inner icon={icon} arrow={arrow}>
      {children}
    </Inner>
  );

  return external ? (
    <a {...rest} href={href} target="_blank" rel="noreferrer noopener" className={classes}>
      {content}
    </a>
  ) : (
    <Link {...rest} href={href} className={classes}>
      {content}
    </Link>
  );
}
