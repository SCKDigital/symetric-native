import { useState } from 'react';
import { Text } from 'react-native';

import { ConsentRow, FooterRow, Note, SetupScreen } from '@/components/setup/setup-kit';
import { makeThemeStyles } from '@/lib/accent-styles';
import { openPrivacyPolicy, openTermsOfUse } from '@/lib/legal-links';

interface MindConsentStepProps {
  mindNotHealthServiceAck: boolean;
  mindDataConsent: boolean;
  onUpdate: (updates: { mindNotHealthServiceAck?: boolean; mindDataConsent?: boolean }) => void;
  /** Records consent and finishes the gate. Throws with a sentence to show. */
  onNext: () => Promise<void>;
  onBack: () => void;
}

/**
 * The consent screen, and the last thing before the app opens.
 *
 * The two statements are the legal wording and are unchanged. Body and cycle
 * tracking used to be asked on a third screen after this one; they are now
 * offered on Today after the first check-in (lib/setup-offers.ts), so this
 * screen finishes the gate.
 */
export default function MindConsentStep({ mindNotHealthServiceAck, mindDataConsent, onUpdate, onNext, onBack }: MindConsentStepProps) {
  const styles = useStyles();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const canProceed = mindNotHealthServiceAck && mindDataConsent;

  const finish = async () => {
    if (!canProceed || saving) return;
    setSaving(true);
    setError('');
    try {
      await onNext();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That didn’t save. Your answers are still here. Try again.');
      setSaving(false);
    }
  };

  return (
    <SetupScreen
      title="Two things to confirm"
      lede="Then you choose what to track."
      footer={<FooterRow label="Continue" onPress={finish} disabled={!canProceed} busy={saving} onBack={saving ? undefined : onBack} />}>
      <ConsentRow checked={mindNotHealthServiceAck} onToggle={() => onUpdate({ mindNotHealthServiceAck: !mindNotHealthServiceAck })}>
        I understand symetric is not a mental health service, health device or diagnostic tool.
      </ConsentRow>
      <ConsentRow checked={mindDataConsent} onToggle={() => onUpdate({ mindDataConsent: !mindDataConsent })}>
        I consent to symetric collecting and storing information on mental domains I select, e.g. mood and anxiety, and any additional data, e.g. added context or events, I provide for the purposes of record keeping and finding patterns.
      </ConsentRow>

      <Text style={styles.legal}>
        By continuing, you agree to our{' '}
        <Text style={styles.legalLink} onPress={openPrivacyPolicy} accessibilityRole="link">Privacy Policy</Text> and{' '}
        <Text style={styles.legalLink} onPress={openTermsOfUse} accessibilityRole="link">Terms of Use</Text>.
      </Text>

      {error ? <Note>{error}</Note> : null}
    </SetupScreen>
  );
}

const useStyles = makeThemeStyles(th => ({
  legal: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(19) },
  legalLink: { color: th.colors.link, textDecorationLine: 'underline' },
}));
