import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * Things the app says once and then stays out of the way about: a privacy
 * note at the first export, the card that greets someone back after a gap.
 *
 * Kept on the phone. Losing it (a reinstall) means at worst being told once
 * more, and nothing about it needs to sync.
 */

const key = (name: string) => `symetric.seenOnce.v1.${name}`;

export async function readSeen(name: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key(name));
  } catch {
    return null;
  }
}

export async function writeSeen(name: string, value = '1'): Promise<void> {
  try {
    await AsyncStorage.setItem(key(name), value);
  } catch {
    // Unwritable storage means it is said again next time, which is harmless.
  }
}

/**
 * Whether something has been seen, and a way to say it now has.
 * `seen` is null until storage has been read, so nothing flashes in and out.
 */
export function useSeenOnce(name: string): { seen: boolean | null; markSeen: () => void } {
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    readSeen(name).then(value => { if (!cancelled) setSeen(value !== null); });
    return () => { cancelled = true; };
  }, [name]);
  const markSeen = useCallback(() => {
    setSeen(true);
    writeSeen(name);
  }, [name]);
  return { seen, markSeen };
}
