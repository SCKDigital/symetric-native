import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { ConsentRow, Note, SetupScreen } from '@/components/setup/setup-kit';
import { PlatformPicker } from '@/components/shared/platform-picker';
import PrimaryButton from '@/components/shared/primary-button';
import { makeThemeStyles } from '@/lib/accent-styles';
import { calculateAge, dateToString, parseDateString } from '@/lib/date-utils';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface AgeVerificationStepProps {
  dateOfBirth: string;
  ageConfirmed: boolean;
  onUpdate: (updates: { dateOfBirth?: string; ageConfirmed?: boolean }) => void;
  onNext: () => void;
}

const MAX_AGE = 120;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "14 March 1994", built by hand: toLocaleDateString is not reliable on Hermes. */
function readableDate(dateStr: string): string {
  const d = parseDateString(dateStr);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * The age gate, on the same screen kit as the rest of setup. A native date
 * picker rather than typed day/month/year: a legal age gate is worth one.
 */
export default function AgeVerificationStep({ dateOfBirth, ageConfirmed, onUpdate, onNext }: AgeVerificationStepProps) {
  const styles = useStyles();
  const [showPicker, setShowPicker] = useState(false);

  const age = dateOfBirth ? calculateAge(dateOfBirth) : null;
  const isFutureOrInvalid = dateOfBirth ? parseDateString(dateOfBirth) > new Date() : false;
  const isTooOld = age !== null && age > MAX_AGE;
  const isUnder18 = age !== null && age < 18 && !isFutureOrInvalid;
  const canProceed = !!dateOfBirth && ageConfirmed && age !== null && age >= 18 && !isFutureOrInvalid && !isTooOld;

  return (
    <SetupScreen
      title="When were you born?"
      lede="symetric is for adults only."
      footer={<PrimaryButton large label="Continue" onPress={onNext} disabled={!canProceed} />}>
      <Pressable
        onPress={() => setShowPicker(true)}
        accessibilityRole="button"
        accessibilityLabel={dateOfBirth ? `Date of birth, ${readableDate(dateOfBirth)}` : 'Choose your date of birth'}
        style={({ pressed }) => [styles.dateInput, pressed && styles.pressed]}>
        <Text style={dateOfBirth ? styles.dateInputText : styles.dateInputPlaceholder}>
          {dateOfBirth ? readableDate(dateOfBirth) : 'Choose your date of birth'}
        </Text>
      </Pressable>

      {showPicker && (
        <PlatformPicker
          mode="date"
          value={dateOfBirth ? parseDateString(dateOfBirth) : new Date(2000, 0, 1)}
          maximumDate={new Date()}
          onPick={selected => onUpdate({ dateOfBirth: dateToString(selected) })}
          onClose={() => setShowPicker(false)}
        />
      )}

      {isUnder18 && <Note>symetric is only for people aged 18 or over.</Note>}
      {isTooOld && <Note>That date looks too far back. Check the year.</Note>}

      <ConsentRow checked={ageConfirmed} onToggle={() => onUpdate({ ageConfirmed: !ageConfirmed })}>
        I confirm I am 18 years or older.
      </ConsentRow>
    </SetupScreen>
  );
}

const useStyles = makeThemeStyles(th => ({
  dateInput: { minHeight: SIZE.control, justifyContent: 'center', paddingHorizontal: 16, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field },
  dateInputText: { fontSize: th.fs(15), color: th.colors.ink },
  dateInputPlaceholder: { fontSize: th.fs(15), color: th.colors.inkMuted },
  pressed: { opacity: 0.7 },
}));
