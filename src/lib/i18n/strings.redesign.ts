/**
 * Interface strings added by the redesign (header, menus, footer, homepage).
 *
 * Khmer is written by SKO staff, never machine-translated. Every key without a
 * Khmer value below is a TODO(km): `t()` shows the English string and
 * `tLang()` reports it so the element can carry lang="en".
 */
export const redesignEn = {
  footerAbout:
    'Samatapheap Khnom Organization (SKO) is a non-profit that has helped vulnerable families in Phnom Penh through family care, child protection, and community development. Since 2007, SKO has been registered with the Ministry of Interior under Permit No. 457.',

  // --- Footer social labels -------------------------------------------------
  menuFacebookLabel: 'SKO on Facebook',
  menuTelegramLabel: 'SKO on Telegram',
  menuInstagramLabel: 'SKO on Instagram',
  menuYoutubeLabel: 'SKO on YouTube',

  // --- Homepage hero --------------------------------------------------------
  heroSubtitle:
    "Since 2007, we've supported vulnerable families in Phnom Penh to build safer, healthier homes for their children.",
  heroVolunteer: 'Volunteer with SKO',
  donate: 'Donate',
  donateBack: 'Back to the website',
  heroRegistered: 'Registered NGO · Permit No. 457',
  heroAnnualReports: 'Annual reports',

  // --- Homepage sections ----------------------------------------------------
  allProgramsLink: 'All our family support programs',
  trustedByPartners: 'Trusted by our partners and funders',
  storiesHeading: 'Families leading their own change',
  storiesPrevious: 'Previous story',
  storiesNext: 'Next story',
  readTheStory: 'Read the full story',
  impactHeadline: 'Nearly 2,000 families supported across Phnom Penh',
  explainersHeading: 'Understand the issues',
  typeExplainer: 'Explainer',
  typeFacts: 'Facts',
  typeEvent: 'Event',
  typeAnnouncement: 'Announcement',
  typeStory: 'Story',
  typeNews: 'News',
  homeCtaBody: 'Talk to us about partnering, volunteering or our work with families.',
} as const;

export const redesignKm: Partial<Record<keyof typeof redesignEn, string>> = {
  // TODO(km): every redesign string above needs a Khmer value from SKO staff.
  donate: 'បរិច្ចាគ',
  readTheStory: 'អានរឿងទាំងស្រុង',
};
