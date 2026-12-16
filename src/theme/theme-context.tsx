import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { useComfort } from '@/hooks/use-comfort';
import { saveProfile } from '@/lib/offline/queued-writes';

import {
  DEFAULT_BASE_THEME,
  THEMES,
  resolveThemeName,
  toBaseThemeName,
  type BaseThemeName,
  type Theme,
} from './theme';

/**
 * Which theme the app is wearing, for everything inside the tree.
 *
 * A context for the same reason the accent was one: the optimistic write.
 * Choosing a theme in Settings has to repaint the whole app on the tap, not
 * after the round trip to Supabase, and one shared piece of state is what
 * makes the tab bar, the cards and the picker move together.
 */
interface ThemeContextValue {
  theme: Theme;
  /** What the person chose in Settings: Tidepool or Shoreline. Not always
   *  what is showing, because Comfort mode wins while it is on. */
  base: BaseThemeName;
  setBase: (name: BaseThemeName) => Promise<void>;
  /** Set when the last write failed; the optimistic value has been rolled
   *  back and the app is wearing whatever the profile still says. */
  error: string | null;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: THEMES[DEFAULT_BASE_THEME],
  base: DEFAULT_BASE_THEME,
  setBase: async () => {},
  error: null,
});

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const { user, profile, refreshProfile } = useAuth();
  const comfort = useComfort();
  const [override, setOverride] = useState<BaseThemeName | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Stamped per write so a slow round trip cannot clear an override that a
  // later tap has already replaced. Only touched inside setBase, never during
  // render: the React Compiler rejects ref writes in a render body.
  const writeSeqRef = useRef(0);

  // Before the profile resolves (the auth screen, the loader) this is the
  // default, Tidepool. Those screens have nothing personal on them.
  const base = override ?? toBaseThemeName(profile?.theme);
  const theme = THEMES[resolveThemeName(base, comfort.active)];

  const setBase = useCallback(
    async (next: BaseThemeName) => {
      if (!user) return;
      const seq = ++writeSeqRef.current;
      setError(null);
      setOverride(next);

      const { error: writeError } = await saveProfile(user.id, { theme: next });

      const isLatest = () => seq === writeSeqRef.current;
      if (writeError) {
        if (isLatest()) {
          setOverride(null);
          setError('That didn’t save. Try again.');
        }
        return;
      }

      await refreshProfile();
      // Only clear if nothing newer has been chosen in the meantime, or the
      // app would snap back to the profile's value part-way through a second tap.
      if (isLatest()) setOverride(null);
    },
    [user, refreshProfile],
  );

  const value = useMemo(() => ({ theme, base, setBase, error }), [theme, base, setBase, error]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** The theme that is on. Use this for every colour, in styles and in SVG. */
export function useTheme(): Theme {
  return useContext(ThemeContext).theme;
}

/** The Settings picker's half of the context. */
export function useThemeChoice(): Pick<ThemeContextValue, 'base' | 'setBase' | 'error'> {
  const { base, setBase, error } = useContext(ThemeContext);
  return { base, setBase, error };
}
