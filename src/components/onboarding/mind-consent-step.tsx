import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OnboardingBackButton, OnboardingCheckbox, OnboardingPrimaryButton } from '@/components/onboarding/onboarding-controls';
import { makeAccentStyles } from '@/lib/accent-styles';
import { openPrivacyPolicy, openTermsOfUse } from '@/lib/legal-links';

interface MindConsentStepProps {
  mindNotHealthServiceAck: boolean;
  mindDataConsent: boolean;
  onUpdate: (updates: { mindNotHealthServiceAck?: boolean; mindDataConsent?: boolean }) => void;
  onNext: () => void;
  onBack: () => void;
}

// Ported from the web app's MindConsentStep.tsx — straight layout/primitive
// port, no native-only mechanics involved, except that the Privacy Policy and
// Terms links now open the published pages (they were dead on the web).
export default function MindConsentStep({
  mindNotHealthServiceAck,
  mindDataConsent,
  onUpdate,
  onNext,
  onBack,
}: MindConsentStepProps) {
  const styles = useStyles();
  const canProceed = mindNotHealthServiceAck && mindDataConsent;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <Text style={styles.heading}>Symetric Mind</Text>
        <Text style={styles.subheading}>Before we get started, please read and confirm the following.</Text>

        <View style={styles.checkboxGroup}>
          <OnboardingCheckbox
            checked={mindNotHealthServiceAck}
            onToggle={() => onUpdate({ mindNotHealthServiceAck: !mindNotHealthServiceAck })}>
            I understand Symetric is not a mental health service, health device or diagnostic tool.
          </OnboardingCheckbox>
          <OnboardingCheckbox checked={mindDataConsent} onToggle={() => onUpdate({ mindDataConsent: !mindDataConsent })}>
            I consent to Symetric collecting and storing information on mental domains I select, e.g. mood and
            anxiety, and any additional data, e.g. added context or events, I provide for the purposes of record
            keeping and finding patterns.
          </OnboardingCheckbox>
        </View>

        <Text style={styles.legal}>
          By continuing, you agree to our{' '}
          <Text style={styles.legalLink} onPress={openPrivacyPolicy} accessibilityRole="link">Privacy Policy</Text> and{' '}
          <Text style={styles.legalLink} onPress={openTermsOfUse} accessibilityRole="link">Terms of Use</Text>.
        </Text>

        <View style={styles.buttonRow}>
          <OnboardingBackButton onPress={onBack} />
          <View style={styles.primaryButtonFlex}>
            <OnboardingPrimaryButton label="Continue" onPress={onNext} disabled={!canProceed} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { flex: 1, backgroundColor: th.colors.surface },
  content: { flex: 1, maxWidth: 480, width: '100%', alignSelf: 'center', paddingHorizontal: 24, paddingTop: 40 },
  heading: { fontSize: 24, fontWeight: '300', color: th.colors.ink, marginBottom: 16 },
  subheading: { fontSize: 15, color: th.colors.inkMuted, lineHeight: 24, marginBottom: 28 },
  checkboxGroup: { gap: 12, marginBottom: 28 },
  legal: { fontSize: 12, color: th.colors.inkMuted, lineHeight: 18, marginBottom: 28 },
  legalLink: { color: b.text, textDecorationLine: 'underline' },
  buttonRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  primaryButtonFlex: { flex: 1 },
}));
