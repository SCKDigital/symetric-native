import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OnboardingCheckbox, OnboardingPrimaryButton } from '@/components/onboarding/onboarding-controls';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { calculateAge, dateToString, parseDateString } from '@/lib/date-utils';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS } from '@/theme/tokens.generated';

interface AgeVerificationStepProps {
  dateOfBirth: string;
  ageConfirmed: boolean;
  onUpdate: (updates: { dateOfBirth?: string; ageConfirmed?: boolean }) => void;
  onNext: () => void;
}

const MAX_AGE = 120;

// Ported from the web app's AgeVerificationStep.tsx. The one real mechanic
// swap: a raw <input type="date"> has no RN equivalent, so this uses
// @react-native-community/datetimepicker — a legal age gate is worth a
// proper native picker over freeform day/month/year text entry.
export default function AgeVerificationStep({ dateOfBirth, ageConfirmed, onUpdate, onNext }: AgeVerificationStepProps) {
  const styles = useStyles();
  const [showPicker, setShowPicker] = useState(false);

  const age = dateOfBirth ? calculateAge(dateOfBirth) : null;
  const isFutureOrInvalid = dateOfBirth ? parseDateString(dateOfBirth) > new Date() : false;
  const isTooOld = age !== null && age > MAX_AGE;
  const isUnder18 = age !== null && age < 18 && !isFutureOrInvalid;
  const canProceed = !!dateOfBirth && ageConfirmed && age !== null && age >= 18 && !isFutureOrInvalid && !isTooOld;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <Text style={styles.heading}>When were you born?</Text>
        <Text style={styles.subheading}>Symetric is for adults only.</Text>

        <Pressable onPress={() => setShowPicker(true)} style={styles.dateInput}>
          <Text style={dateOfBirth ? styles.dateInputText : styles.dateInputPlaceholder}>
            {dateOfBirth || 'Select date of birth'}
          </Text>
        </Pressable>

        {showPicker && (
          <PlatformPicker
            style={styles.pickerWrap}
            mode="date"
            value={dateOfBirth ? parseDateString(dateOfBirth) : new Date(2000, 0, 1)}
            maximumDate={new Date()}
            onPick={selected => onUpdate({ dateOfBirth: dateToString(selected) })}
            onClose={() => setShowPicker(false)}
          />
        )}

        {isUnder18 && <Text style={styles.errorText}>You must be 18 or older to use Symetric.</Text>}
        {isTooOld && <Text style={styles.errorText}>Please double-check the date you entered.</Text>}

        <View style={styles.checkboxSpacing}>
          <OnboardingCheckbox checked={ageConfirmed} onToggle={() => onUpdate({ ageConfirmed: !ageConfirmed })}>
            I confirm I am 18 years or older.
          </OnboardingCheckbox>
        </View>

        <OnboardingPrimaryButton label="Continue" onPress={onNext} disabled={!canProceed} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { flex: 1, backgroundColor: th.colors.surface },
  content: { flex: 1, maxWidth: 480, width: '100%', alignSelf: 'center', paddingHorizontal: 24, paddingTop: 40 },
  heading: { fontSize: 24, fontWeight: '300', color: th.colors.ink, marginBottom: 16 },
  subheading: { fontSize: 15, color: th.colors.inkMuted, lineHeight: 24, marginBottom: 28 },
  dateInput: { padding: 14, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field, marginBottom: 16 },
  dateInputText: { fontSize: 15, color: th.colors.ink },
  dateInputPlaceholder: { fontSize: 15, color: th.colors.inkMuted },
  pickerWrap: { marginBottom: 16, backgroundColor: th.colors.surface },
  errorText: { fontSize: 13, color: th.colors.danger, marginBottom: 16, lineHeight: 19 },
  checkboxSpacing: { marginBottom: 28 },
}));
