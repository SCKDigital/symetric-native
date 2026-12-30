import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, TextInput, View } from 'react-native';

import PrimaryButton from '@/components/shared/primary-button';
import { useAuth } from '@/contexts/auth-context';
import { makeThemeStyles } from '@/lib/accent-styles';
import { dialString, loadMyPeople, MY_PEOPLE_LIMIT, saveMyPeople, type MyPerson } from '@/lib/my-people';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * "People I can call": her own contacts, above the helplines in Get support now
 * (the design system's SupportNow component and Support guide).
 *
 * Added by her, never required, and kept only on this phone, which the screen
 * says in those words. Each row is one tap to call, the same as a helpline.
 * Nothing here reads what she has logged.
 */
export function MyPeople() {
  const th = useTheme();
  const styles = useStyles();
  const { user } = useAuth();
  const [people, setPeople] = useState<MyPerson[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    loadMyPeople(user.id).then(saved => { if (!cancelled) setPeople(saved); });
    return () => { cancelled = true; };
  }, [user]);

  if (!user || people === null) return null;

  const store = async (next: MyPerson[]) => {
    const ok = await saveMyPeople(user.id, next);
    if (ok) setPeople(next);
    else setError('That didn’t save. Try again.');
    return ok;
  };

  const add = async () => {
    const cleanName = name.trim();
    const cleanNumber = number.trim();
    if (!cleanName || dialString(cleanNumber).length < 3) return;
    setError('');
    // The id only has to be unique on this phone.
    const person: MyPerson = { id: `${Date.now()}-${people.length}`, name: cleanName, number: cleanNumber };
    if (await store([...people, person])) {
      setName('');
      setNumber('');
      setAdding(false);
    }
  };

  const canAdd = name.trim().length > 0 && dialString(number).length >= 3;
  const full = people.length >= MY_PEOPLE_LIMIT;

  return (
    <View style={styles.block}>
      <Text style={styles.heading} accessibilityRole="header">People I can call</Text>

      {people.length > 0 && (
        <View style={styles.list}>
          {people.map((person, index) => (
            <Pressable
              key={person.id}
              onPress={() => {
                if (removing) store(people.filter(p => p.id !== person.id));
                else Linking.openURL(`tel:${dialString(person.number)}`).catch(() => {});
              }}
              accessibilityRole="button"
              accessibilityLabel={removing ? `Remove ${person.name}` : `Call ${person.name}, ${person.number}`}
              style={({ pressed }) => [styles.row, index > 0 && styles.rowDivided, pressed && styles.pressed]}>
              <View style={styles.rowHead}>
                <Text style={styles.rowName}>{person.name}</Text>
                <Text style={[styles.rowName, styles.rowNumber]}>{person.number}</Text>
              </View>
              <Text style={styles.rowAction}>{removing ? 'Remove' : 'Call'}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {adding ? (
        <View style={styles.form}>
          <TextInput
            value={name}
            onChangeText={t => setName(t.slice(0, 40))}
            placeholder="Name"
            placeholderTextColor={th.colors.inkMuted}
            accessibilityLabel="Name"
            autoFocus
            style={styles.input}
          />
          <TextInput
            value={number}
            onChangeText={t => setNumber(t.slice(0, 20))}
            placeholder="Phone number"
            placeholderTextColor={th.colors.inkMuted}
            accessibilityLabel="Phone number"
            keyboardType="phone-pad"
            style={styles.input}
          />
          <Text style={styles.note}>Stored only on this phone.</Text>
          {error ? <Text style={styles.note} accessibilityRole="alert">{error}</Text> : null}
          <View style={styles.formActions}>
            <PrimaryButton label="Add" onPress={add} disabled={!canAdd} />
            <Pressable onPress={() => { setAdding(false); setError(''); }} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
              <Text style={styles.textActionText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          {!full && !removing && (
            <Pressable onPress={() => setAdding(true)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
              <Text style={styles.textActionText}>{people.length ? 'Add someone else' : 'Add someone: a clinic, a friend, family'}</Text>
            </Pressable>
          )}
          {people.length > 0 && (
            <Pressable onPress={() => setRemoving(r => !r)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
              <Text style={styles.textActionText}>{removing ? 'Done' : 'Remove someone'}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  block: { marginBottom: 20, gap: 4 },
  heading: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink, marginBottom: 4 },
  list: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, paddingHorizontal: 16 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivided: { borderTopWidth: 1, borderTopColor: th.colors.line },
  rowHead: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  rowName: { fontSize: th.fs(16), lineHeight: th.fs(22), fontWeight: '700', color: th.colors.ink },
  rowNumber: { fontVariant: ['tabular-nums'] },
  rowAction: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center' },
  textActionText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  form: { gap: 10, marginTop: 4 },
  input: { minHeight: SIZE.control, paddingHorizontal: 14, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, color: th.colors.ink, fontSize: th.fs(15) },
  note: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.inkMuted },
  formActions: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  pressed: { opacity: 0.6 },
}));
