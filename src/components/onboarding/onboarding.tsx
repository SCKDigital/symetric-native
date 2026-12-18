import { useEffect, useRef, useState } from 'react';

import AgeVerificationStep from '@/components/onboarding/age-verification-step';
import MindConsentStep from '@/components/onboarding/mind-consent-step';
import { useAuth } from '@/contexts/auth-context';
import { trackOnboardingAbandoned, trackOnboardingCompleted, trackOnboardingStarted, trackOnboardingStepCompleted } from '@/lib/analytics';
import { adoptNumbersForNewAccount } from '@/lib/check-in-style';
import { isOnline } from '@/lib/offline/connectivity';
import { startOffers } from '@/lib/setup-offers';
import { supabase } from '@/lib/supabase';

export type OnboardingData = {
  dateOfBirth: string;
  ageConfirmed: boolean;
  mindNotHealthServiceAck: boolean;
  mindDataConsent: boolean;
};

// The gate in front of the app: only what is required (first-run guide).
//
// Step map:
// 1 AgeVerification — DOB + 18+ confirmation, hard-blocks under 18
// 2 MindConsent — disclosure + data-collection consent, both required; also
//   performs the final save (sets profiles.onboarding_complete=true).
//
// What to track, when, and the first check-in follow as cards on Today
// (components/today/setup-cards.tsx). Body and cycle tracking were a third
// screen here until December 2026; they are now offered on Today after the
// first check-in, so this gate records both as off (lib/setup-offers.ts).

const STEP_NAMES: Record<number, string> = {
  1: 'age_verification',
  2: 'mind_consent',
};

export default function Onboarding() {
  const [currentStep, setCurrentStep] = useState(1);
  const [data, setData] = useState<OnboardingData>({
    dateOfBirth: '',
    ageConfirmed: false,
    mindNotHealthServiceAck: false,
    mindDataConsent: false,
  });
  const { user, refreshProfile } = useAuth();
  const [startedAt] = useState(() => Date.now());

  const completedRef = useRef(false);
  const currentStepRef = useRef(currentStep);
  useEffect(() => {
    currentStepRef.current = currentStep;
  }, [currentStep]);

  useEffect(() => {
    trackOnboardingStarted();
    return () => {
      if (!completedRef.current) {
        const step = currentStepRef.current;
        trackOnboardingAbandoned(step, STEP_NAMES[step] ?? `step_${step}`);
      }
    };
  }, []);

  const updateData = (updates: Partial<OnboardingData>) => {
    setData(prev => ({ ...prev, ...updates }));
  };

  const nextStep = () => {
    const step = currentStepRef.current;
    trackOnboardingStepCompleted(step, STEP_NAMES[step] ?? `step_${step}`);
    setCurrentStep(prev => prev + 1);
  };
  const prevStep = () => setCurrentStep(prev => prev - 1);

  const completeOnboarding = async () => {
    if (!user) throw new Error('You’ve been signed out. Sign in again to finish setup.');
    // Consent is recorded by the server (it stamps the request's IP), so it
    // can't be queued. The answers stay on screen for a retry.
    if (!isOnline()) {
      throw new Error('Unavailable offline. Finishing setup needs a connection; your answers are kept, so try again once you’re back online.');
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new Error('You’ve been signed out. Sign in again to finish setup.');

    // Routed through an edge function (rather than a direct profiles.update)
    // so the server can stamp consent_ip_address/consent_user_agent from the
    // request itself — a client-supplied IP can't be trusted, and this is the
    // only way to record it without adding a UI step.
    const { error: consentError } = await supabase.functions.invoke('record-consent', {
      body: {
        date_of_birth: data.dateOfBirth,
        age_confirmed_18: data.ageConfirmed,
        mind_not_health_service_ack: data.mindNotHealthServiceAck,
        mind_data_consent: data.mindDataConsent,
        body_tracking_enabled: false,
        cycle_tracking_enabled: false,
      },
    });

    if (consentError) {
      let message = consentError.message;
      try {
        const body = await (consentError as { context: Response }).context.json();
        message = body?.error ?? message;
      } catch {
        // fall back to consentError.message
      }
      console.error('[Onboarding] record-consent failed:', message);
      throw new Error('That didn’t save. Your answers are still here. Try again.');
    }

    completedRef.current = true;
    trackOnboardingStepCompleted(2, STEP_NAMES[2]);
    trackOnboardingCompleted(Math.round((Date.now() - startedAt) / 1000));

    // A new account gets the body and cycle offers later, and starts on the
    // Numbers check-in. Both are kept on the phone, so they are set before the
    // profile refresh swaps this screen for the app.
    await startOffers(user.id);
    adoptNumbersForNewAccount();

    await refreshProfile();
  };

  if (currentStep === 1) {
    return (
      <AgeVerificationStep
        dateOfBirth={data.dateOfBirth}
        ageConfirmed={data.ageConfirmed}
        onUpdate={updates => updateData(updates)}
        onNext={nextStep}
      />
    );
  }

  return (
    <MindConsentStep
      mindNotHealthServiceAck={data.mindNotHealthServiceAck}
      mindDataConsent={data.mindDataConsent}
      onUpdate={updates => updateData(updates)}
      onNext={completeOnboarding}
      onBack={prevStep}
    />
  );
}
