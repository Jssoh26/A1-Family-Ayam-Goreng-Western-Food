/**
 * Everything the public site keeps in a visitor's own browser, by name. The Privacy Policy lists these (app/[lang]/privacy/page.tsx),
 * and tests/unit/privacy.test.ts fails if the code starts to keep something that the policy does not mention.
 * Two more live next to the code they belong to: LOCALE_COOKIE (i18n/config.ts) and MOTION_KEY (lib/motion-pref.ts).
 */
/** localStorage: the answer about anonymous statistics, "granted" or "denied". */
export const CONSENT_KEY = "a1_analytics_consent";
/** sessionStorage, only after "granted": a random number for this browser tab. */
export const VISIT_KEY = "a1_vid";
/** sessionStorage, only after "granted": when a dish was last opened in this tab (the dish's id follows), so that it is not counted twice. */
export const OPENED_PREFIX = "a1_open:";
