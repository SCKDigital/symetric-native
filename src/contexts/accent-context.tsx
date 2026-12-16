import type { AccentTokens } from '@/constants/accents';
import { accentFor } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';

/**
 * The old accent roles (fill, text, border...), filled from the theme that is
 * on. See accentFor in lib/accent-styles.ts.
 *
 * This file used to hold a context: the accent was a choice of its own, with
 * an optimistic write so a tap in Settings repainted the whole app at once.
 * The choice is the theme now (theme/theme-context.tsx does the same job), so
 * what is left is this one hook, kept because the screens written against the
 * accent still call it. New code should read useTheme() instead.
 */
export function useAccent(): AccentTokens {
  return accentFor(useTheme());
}
