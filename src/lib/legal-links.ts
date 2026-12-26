import * as WebBrowser from 'expo-web-browser';

// The published policy pages on the marketing site. Both documents promise
// they are "always available in the app", and onboarding asks people to agree
// to them, so the consent screen and Settings both open them from here.

export const PRIVACY_POLICY_URL = 'https://symetric.app/privacy';
export const TERMS_OF_USE_URL = 'https://symetric.app/terms';
/** The privacy policy's own section on usage analytics (section 14). The
 *  anchor is the heading's slug, so renaming or renumbering that heading on
 *  the website breaks this link. */
export const ANALYTICS_POLICY_URL = 'https://symetric.app/privacy#14-analytics';

/** The sample report page: a made-up person's three months, no sign-up. The
 *  first screen's "Read the sample report" opens it. */
export const SAMPLE_REPORT_URL = 'https://symetric.app/report';

/** The website's Help page: questions and answers, the step-by-step how-to
 *  pages, and the contact form. Settings opens it from "Help and contact". */
export const HELP_URL = 'https://symetric.app/help';

export function openHelp() {
  return WebBrowser.openBrowserAsync(HELP_URL);
}

export function openSampleReport() {
  return WebBrowser.openBrowserAsync(SAMPLE_REPORT_URL);
}

export function openPrivacyPolicy() {
  return WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL);
}

export function openTermsOfUse() {
  return WebBrowser.openBrowserAsync(TERMS_OF_USE_URL);
}

export function openAnalyticsPolicy() {
  return WebBrowser.openBrowserAsync(ANALYTICS_POLICY_URL);
}
