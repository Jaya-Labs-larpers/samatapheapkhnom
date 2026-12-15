/**
 * Interface strings added by the redesign (header, menus, footer, homepage).
 *
 * Khmer is written by SKO staff, never machine-translated. Every key without a
 * Khmer value below is a TODO(km): `t()` shows the English string and
 * `tLang()` reports it so the element can carry lang="en".
 */
export const redesignEn = {
  footerAbout:
    'Samatapheap Khnom Organization (SKO) is a non-profit\nthat has helped vulnerable families in Phnom Penh\nthrough family care, child protection, and community\ndevelopment. Since 2007, SKO has been registered\nwith the Ministry of Interior under Permit No. 457.',

  // --- Footer social labels -------------------------------------------------
  menuFacebookLabel: 'SKO on Facebook',
  menuTelegramLabel: 'SKO on Telegram',
  menuInstagramLabel: 'SKO on Instagram',
  menuYoutubeLabel: 'SKO on YouTube',

  // --- Homepage hero --------------------------------------------------------
  homeHeroTitle: 'Protecting Children, Strengthening Homes',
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
  supportHeading: 'Ways to support our work',
  supportLead:
    "Give, volunteer or partner with us. Tell us how you'd like to help and we'll reply with the next steps.",
  supportGive: 'Give to our work',
  supportVolunteer: 'Volunteer with us',
  supportPartner: 'Partner or fund our work',
  supportAsk: 'Ask us a question',
  mapTapToUse: 'Tap to use the map',
  mapWhereWorkHeading: 'Where we work',
  mapCoverageTitle: '5 Districts · 25 Communes',
  mapCoverageBody:
    'SKO works in the urban poor communities of Phnom Penh, Cambodia, across 5 target districts and 25 communes.',
  mapLegendTarget: 'Target districts',
  mapLegendActive: 'Active communes',
  supportGiveBody: 'Help fund family support, child protection and community work.',
  supportVolunteerBody: 'Offer your time or skills, or join us as an intern.',
  supportPartnerBody: 'Work with us as a funder, agency or organisation.',
  supportAskBody: 'Questions about our programs or reports? We read every message.',
  supportEyebrow: 'Get involved',
  homeCtaBody: 'Talk to us about partnering, volunteering or our work with families.',
  formMessageHintDonate: "Tell us how you'd like to support or fund our work with families.",
  formMessageHintVolunteer:
    'Tell us about your skills, availability, or interest in volunteering or interning with us.',
  formMessageHintPartner:
    "Tell us about your organisation and how you'd like to partner with or fund our work.",
  formMessageHintQuestion: 'Ask us anything about our programs, reports, or how we work.',
  formMessageHintMedia:
    'Tell us about your story, research, or interview request and any deadline.',
  formMessageHintConcern:
    'Share your concern with as much detail as you feel comfortable providing.',
} as const;

export const redesignKm: Partial<Record<keyof typeof redesignEn, string>> = {
  // TODO(km): every redesign string above needs a Khmer value from SKO staff.
  donate: 'បរិច្ចាគ',
  readTheStory: 'អានរឿងទាំងស្រុង',
  mapWhereWorkHeading: 'កន្លែងដែលយើងធ្វើការ',
  mapCoverageTitle: '៥ ខណ្ឌ · ២៥ សង្កាត់',
  mapCoverageBody:
    'SKO ធ្វើការនៅសហគមន៍ក្រីក្រតាមទីក្រុងក្នុងរាជធានីភ្នំពេញ គ្របដណ្តប់ ៥ ខណ្ឌ និង ២៥ សង្កាត់។',
};
