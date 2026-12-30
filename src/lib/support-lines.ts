// The helplines shown under "Get support now". This is the one place the numbers
// are written: no screen types a number of its own.
//
// Source: docs/design-system/guides/01-support.md, which records them as
// checked against government sources on 16 December 2026 and again,
// from the services' own sites, on 19 December 2026 before the 2.0.0 build. The guide asks for
// them to be checked again every three months and before every release, by
// ringing or from the service's own site. Change them here and nowhere else.
//
// Five, Australia, in this order. The guide caps the list at five.

export interface SupportLine {
  name: string;
  /** As it is read and shown: "13 11 14". */
  number: string;
  /** What the phone dials: digits only. */
  dial: string;
  /** What the service does and when, leading with what it does. */
  about: string;
}

export const SUPPORT_LINES: SupportLine[] = [
  { name: 'Emergency', number: '000', dial: '000', about: 'If a life is in danger.' },
  { name: 'Lifeline', number: '13 11 14', dial: '131114', about: 'Crisis support, any time. Or text 0477 13 11 14.' },
  { name: '13YARN', number: '13 92 76', dial: '139276', about: 'For Aboriginal and Torres Strait Islander people, any time.' },
  { name: 'Suicide Call Back Service', number: '1300 659 467', dial: '1300659467', about: 'Phone and online counselling, any time, ages 15 and over.' },
  { name: 'Kids Helpline', number: '1800 55 1800', dial: '1800551800', about: 'Counselling for ages 5 to 25, any time.' },
];

/** Said the same way everywhere it appears. */
export const NOT_A_CRISIS_SERVICE = 'symetric keeps a record. It isn’t a crisis service, and nobody is watching your entries.';

/** The numbers above are Australian. */
export const OUTSIDE_AUSTRALIA = 'These are Australian services. Anywhere else, call your local emergency number.';
