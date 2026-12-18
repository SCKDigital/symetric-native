import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * "People I can call": her own contacts, shown above the helplines in Support
 * now (her clinic, a friend, a family member).
 *
 * Stored only on this phone, and the screen says so in those words (Privacy
 * guide). That sentence is true only while this file is the one place they are
 * kept: they are never sent to the server, never exported and never in a
 * report. A new phone starts with none.
 */

export interface MyPerson {
  id: string;
  name: string;
  /** As she typed it; shown as is. */
  number: string;
}

/** A short list, like the helplines. */
export const MY_PEOPLE_LIMIT = 5;

const key = (userId: string) => `symetric.myPeople.v1.${userId}`;

export async function loadMyPeople(userId: string): Promise<MyPerson[]> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    const saved = raw ? (JSON.parse(raw) as MyPerson[]) : [];
    return Array.isArray(saved) ? saved.filter(p => p && p.name && p.number) : [];
  } catch {
    return [];
  }
}

export async function saveMyPeople(userId: string, people: MyPerson[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(people.slice(0, MY_PEOPLE_LIMIT)));
    return true;
  } catch {
    return false;
  }
}

/** For deleting an account: nothing of hers is left on the phone. */
export async function clearMyPeople(userId: string): Promise<void> {
  await AsyncStorage.removeItem(key(userId)).catch(() => {});
}

/** What the phone dials: the digits, with a leading + kept. */
export function dialString(number: string): string {
  const trimmed = number.trim();
  return (trimmed.startsWith('+') ? '+' : '') + trimmed.replace(/[^0-9]/g, '');
}
