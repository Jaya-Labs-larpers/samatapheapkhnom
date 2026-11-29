# SKO website: structure audit

Read-only audit against the NGO site structure checklist. Date: 2026-11-27.

Sources:

- Deployed preview `https://website-redesigned-sko-website.kimchhun.workers.dev/`, fetched with plain HTTP (robots.txt disallows crawlers). 49 routes reached by following every internal link from `/` and `/km/`, plus direct checks of `/donate/`, a missing URL, and the placeholder routes.
- Repo on branch `website_redesigned` at `5c4a973`: `src/pages`, `src/page-templates`, `src/components`, `src/lib/nav.ts`, `src/lib/i18n/strings*.ts`, `src/config/donation.ts`, `src/lib/sanity/queries.ts`, `studio/schemas`.
- The working tree has uncommitted edits to `Header.astro`, `Footer.astro`, `LanguageToggle.astro`, `menu.ts` and others. The preview doesn't include them, so header and footer findings describe the deployed version.
- `SEO-TEMPLATE.md` isn't in the repo. Git history shows it was removed in "Prepare the repository for open source". This audit still treats the constraints the brief lists as fixed: impact statistics, the Sok Vanny story, the registration line, the safeguarding contact block, the programme and home H1s, and `/privacy/`. Where one of them looks misplaced, it is marked **FLAG (human decision)** and no change is recommended.

---

## 1. Summary

### Score

73 checklist rows. Each row is scored separately for English and Khmer.

| | PASS | PARTIAL | MISSING | MISPLACED |
|---|---|---|---|---|
| English | 29 | 34 | 9 | 1 |
| Khmer | 24 | 37 | 11 | 1 |

### Five most important fixes, ranked by how much they help visitors understand, trust and act

1. **There is no working way to give or get involved.** Every Donate button goes to `/contact/?topic=donate`, because production builds leave `/donate/` out while `src/config/donation.ts` still has `placeholder: true`. The contact form doesn't recognise `donate` as a topic (`TOPICS = ['general','partner','volunteer','media']`, `ContactForm.astro:442`), so a donor lands on a general form. The site has no Get Involved page, no volunteer information, and no amounts tied to outcomes. Needs content first: the real KHQR image and bank details.
2. **Safeguarding reporting contradicts itself (FLAG, human decision).** `/safeguarding/` says to report concerns to the named Senior Team Leader "rather than using the form below", but that page has no form. Meanwhile the general form on `/contact/` offers "Report a concern" as a topic, and `/contact/` has no separate safeguarding contact. The safeguarding phone number is also the general office line. The safeguarding block is a hard constraint, so a human needs to decide how `/contact/` and the form should handle concerns.
3. **Khmer visitors hit dead ends.** `/about/approach/`, `/about/partnerships/` and `/impact/projects/` exist only in English. On those three pages the language switch sends Khmer readers to a 404. Khmer pages also show English headings and labels, for example "Families leading their own change", "How it works", "Leadership", "Field teams", "Where / Method" and "Nearly ~2000". `/km/programs/` has an empty `<h2>`.
4. **Placeholder and indexing problems before launch.** `src/pages/[...slug].astro` builds 69 "Structure-only placeholder" routes in each language. They copy another charity's site map (`/kenya/`, `/zakat/`, `/rural-us/`, `/crypto/`, `/financials/`, `/privacy-policy/` and others), are live on the preview, and have no production guard. Separately, every page template passes `noindex` hard-coded, not only through `preventIndexing`, so a production build would also be hidden from search engines.
5. **Trust details that don't hold up.**
   - **FLAG (human decision):** `/privacy/` says the site "sets no cookies" and uses Cloudflare Web Analytics, but the footer cookie panel offers optional Google Analytics cookies.
   - Three of the four footer social icons link to `#`.
   - About's closing CTA says "Our annual and audit reports are published in full" but doesn't link to `/reports/`.
   - The two report entries open Google Drive folders, not PDFs.
   - Impact figures have no year or period.

---

## 2. Page inventory

Content source key:

- **T** is the page template in `src/page-templates/`.
- **S** is a Sanity document type, read through `src/lib/content` with `fixtures.ts` as the fallback.
- **str** is `src/lib/i18n/strings.ts` or `strings.redesign.ts`.

| Route (EN) | Route (KM) | Content source | Maps to checklist |
|---|---|---|---|
| `/` | `/km/` | T `skeleton/SkeletonHome.astro`; S `siteSettings`, `impactStat`, `directorMessage`, `program`, `partner`, `story`; str | Home |
| `/about/` | `/km/about/` | T `sko/About.astro`; S `page` (about body, sections picked by `lib/about-groups.ts`), `siteSettings`, `directorMessage` | About |
| `/about/approach/` | **none (404)** | same as above, sections 3 and 4 | About / Our Work (strategic areas) |
| `/about/partnerships/` | **none (404)** | same as above, sections 5 and 6 | About / Get Involved: Partner |
| `/about/leadership/` | `/km/about/leadership/` | same, plus S `orgChart` | About: governance |
| `/team/` | `/km/team/` | T `sko/Team.astro`; S `teamMember` | About: team |
| `/faq/` | `/km/faq/` | T `sko/Faq.astro`; S FAQ items | About (support) |
| `/partners/` | `/km/partners/` | T `sko/Partners.astro`; S `partner` | About: partners / Get Involved: Partner |
| `/reports/` | `/km/reports/` | T `sko/Reports.astro`; S `report` | About: transparency |
| `/programs/` | `/km/programs/` | T `sko/Programs.astro`; S `program`; str | Our Work: index |
| `/programs/housing-and-living-conditions-hali/` | `/km/programs/…` | T `sko/Program.astro`; S `program` | Our Work: programme |
| `/programs/childrens-active-citizenship/` | `/km/programs/…` | same | Our Work: programme |
| `/programs/childrens-education-and-health/` | `/km/programs/…` | same | Our Work: programme |
| `/programs/resilient-city-and-migration/` | `/km/programs/…` | same | Our Work: programme |
| `/impact/` | `/km/impact/` | T `sko/Impact.astro`; S `impactStat`, `program`, `story` | Impact |
| `/impact/projects/` | **none (404)** | same with `projects` prop; `lib/impact-pages.ts` | Impact: per-project results |
| `/stories/story-1/` | `/km/stories/story-1/` | T `sko/Story.astro`; S `story` | Impact / Stories |
| (no stories index: `/stories/` returns 404) | (404) | — | Impact / Stories |
| `/activities/` (+ `/activities/page/N/` when there are more posts than `PER_PAGE`) | `/km/activities/` | T `sko/Activities.astro`; S `activity` | News |
| `/activities/every-child-deserves-a-chance-to-learn/` | `/km/activities/…` | T `sko/Activity.astro`; S `activity` | News item |
| `/activities/welcome-to-the-new-sko-website/` | `/km/activities/…` | same | News item |
| `/contact/` (also `?topic=partner`, `?topic=donate`) | `/km/contact/` | T `sko/Contact.astro`, `forms/ContactForm.astro`; S `siteSettings` | Contact; also the de facto Get Involved route |
| `/donate/`: dev builds only. Production omits it and the preview redirects it to `/contact/` | `/km/donate/` (same) | T `sko/Donate.astro`; `src/config/donation.ts` (placeholder) | Get Involved: Donate |
| `/volunteer/`: 301 redirect to `/contact/?topic=volunteer` (`public/_redirects:22`) | — | — | Get Involved: Volunteer |
| `/privacy/` | `/km/privacy/` | T `sko/Policy.astro`; S `page` slug `privacy` | Trust: privacy |
| `/safeguarding/` | `/km/safeguarding/` | T `sko/Policy.astro` + `DocumentList`; S `page` slug `safeguarding`, `report` (type `policy`) | Trust: safeguarding |
| 404 (`404.astro`) | `/km/404` | T `NotFoundPage.astro` | Trust: 404 |
| `/lab/` | `/km/lab/` | T `lab/Lab.astro` (interactive experiments) | None. Not in nav |
| 69 placeholder routes: `/values`, `/how-it-works`, `/kenya`, `/zakat`, `/rural-us`, `/crypto`, `/blog`, `/blog/post-1…6`, `/financials`, `/privacy-policy`, `/terms-of-use` and more | `/km/…` (same 69) | `src/lib/skeleton-pages.ts` → `skeleton/SkeletonPage.astro` ("Structure-only placeholder page.") | None. Not SKO content (see fix 4) |
| `/llms.txt`, `/robots.txt`, `/sitemap-index.xml` | — | `src/pages/*.ts`, Astro sitemap | Not pages |

---

## 3. Checklist results

### 3.1 Global (every page)

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Logo links home | PASS | PASS | `Header.astro` | — | |
| Main nav: About, Our Work, Impact/Stories, Get Involved, News, Contact | PARTIAL | PARTIAL | `src/lib/nav.ts` `mainNav`: About, Our work, Impact. News ("Activities") is nested under Impact. Contact is only the header pill. | Top-level News, Get Involved and Contact (`nav.ts`, `Header.astro`) | Visitors can't see from the nav how to help or where news lives. |
| Donate button visually separate from nav | PARTIAL | PARTIAL | Desktop pill is "Contact us" → `/contact/?topic=partner` (`Header.astro:170`). Donate appears only in the menu panel. | A separate Donate pill in the header | The Donate target isn't live yet. [CONTENT NEEDED] KHQR and bank details. |
| EN/KM switch goes to the same page | PARTIAL | PASS | `LanguageToggle.astro` always links to the `/km/` twin | Fall back to the nearest existing KM page, or add the KM pages | 404s from `/about/approach/`, `/about/partnerships/` and `/impact/projects/`. KM → EN works everywhere. |
| Footer: newsletter signup | MISSING | MISSING | — (`/email-sign-up` is a placeholder skeleton route) | `Footer.astro` | [CONTENT NEEDED] Whether SKO runs a newsletter, and on which service. |
| Footer: contact details and address | PASS | PASS | `Footer.astro`, from `siteSettings` | — | |
| Footer: registration number | MISSING | MISSING | On the About glance bar and the Impact stat context, not in the footer | **FLAG (human decision)** | The registration line is a hard constraint. A human should decide whether it also belongs in the footer. |
| Footer: social links | PARTIAL | PARTIAL | `Footer.astro:19-29`: Facebook is real. Telegram, Instagram and YouTube link to `#`. | `siteSettings.socials` in Sanity | [CONTENT NEEDED] Real URLs, or confirmation that those accounts don't exist. |
| Footer: annual reports / financials link | PASS | PASS | Footer "Our work" → `/reports/` | — | |
| Footer: privacy and safeguarding links | PASS | PASS | Footer | — | |
| One clear primary CTA per page, suited to it | PARTIAL | PARTIAL | Almost every page ends with the same `ctaActions()` pair, "Contact us" + "Partner with us" (`lib/skeleton-content.ts`) | Per-page CTAs: Donate on programmes, Volunteer or Partner on About, and so on | Same CTA on every page. Nothing tied to what the page is about. |
| Breadcrumbs on second-level pages | PARTIAL | PARTIAL | Present on About, programmes, impact, activities, team, FAQ, reports, partners, privacy, safeguarding | Add to `/contact/` (`sko/Contact.astro`) and `/stories/[slug]` (`sko/Story.astro`) | |
| Each page links to ≥2 related internal pages (outside header and footer) | PARTIAL | PARTIAL | `/faq/` links only to Home (breadcrumb). `/km/reports/` links only to Home. `/team/` links only to Contact. | Add related links (`Faq.astro`, `Reports.astro`, `Team.astro`) | |
| One H1, logical heading order | PARTIAL | PARTIAL | One H1 on every page checked. But `/km/programs/` has an empty `<h2>`; the home feature banner repeats the HALI title as an `<h2>`; on `/activities/` the first post is an `<h2>` and the next an `<h3>`. | `Programs.astro` (KM heading string), `SkeletonHome.astro`, `Activities.astro` | The H1 texts are constraints and aren't affected. |

### 3.2 Home

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| 1. Hero: mission sentence, real photo, primary CTA, secondary "See our work" | PARTIAL | PARTIAL | `SkHero` holds the tagline H1 (a constraint) and a real photo (`home-hero-community`). The primary CTA is Donate → contact form. The secondary is "Partner with us". | Secondary CTA → `/programs/` (`heroActions()` in `lib/skeleton-content.ts`) | Donate isn't live. |
| 2. Who we are: 2–3 sentences, link to About, no long director letter above | PASS | PASS | `SkStoryText`, section 2: 1 sentence plus "Our approach to family preservation" → `/about/` | — | EN link label says "approach" but goes to `/about/`. |
| 3. What we do: 3–4 cards, each linking to its page | PASS | PASS | `SkPhotoCards`: 4 programmes → `/programs/<slug>/` | — | Comes after the story (see §4). |
| 4. Impact in numbers: 3–4 real figures | PARTIAL | PARTIAL | `SkMapProof`: "2007", "14 khans", "105 sangkats", "Nearly ~2000 families" | — | Only one of the four is an outcome, and none has a period. KM shows "Nearly" in English. Statistics are a constraint, so no figure changes are proposed. [CONTENT NEEDED] Period for the families figure. |
| 5. One real story with photo | MISPLACED | MISPLACED | `SkStorySlider` (Sok Vanny), section 3, before What we do and the numbers | **FLAG (human decision)**: the checklist puts it after the numbers | The Sok Vanny story is a constraint, so only its position is flagged. KM heading "Families leading their own change" is English (`strings.redesign.ts:43`). |
| 6. Get involved: donate, volunteer, partner | PARTIAL | PARTIAL | Closing `SkSplitCta` "Want to learn more about SKO?" → Contact + Partner | A get-involved block with Donate, Volunteer and Partner (`SkeletonHome.astro`) | No volunteer path. |
| 7. Partners and donors: logos | PASS | PASS | "Trusted by" marquee, `SkPartnerMarquee`, 16 logo images | — | |
| 8. Latest news: 2–3 newest items | MISSING | MISSING | — (`components/home/LatestActivities.astro` exists but isn't used) | New section in `SkeletonHome.astro` before the closing CTA | |

### 3.3 About

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Mission and vision | PASS | PASS | `/about/` "Our vision", "Our mission" | — | |
| History / founding story | PARTIAL | PARTIAL | `/about/` intro paragraph: founding date and registration only | A history section in the Sanity `page` (about) body | [CONTENT NEEDED] Founding narrative and milestones. |
| Team | PASS | PARTIAL | `/team/`, linked from the About chips | — | `/km/team/` headings "Leadership" and "Field teams" are English. |
| Board / governance | PARTIAL | MISSING | EN `/about/leadership/` "Governance and management" says SKO "is governed by a Board of Directors". No members are listed. KM `/km/about/leadership/` has only "Our team" and the CTA. | Leadership page; KM text in the Sanity `page` body | [CONTENT NEEDED] Board member list (EN and KM) and Khmer governance text. |
| Registration and legal status | PASS | PASS | `/about/` glance bar: "Registered with the Ministry of Interior · Permit No. 457 (សជណ) · 20 April 2007" | — | Constraint. Fine where it is. |
| Annual reports and financials | PARTIAL | PARTIAL | `/reports/` exists, but About links to it nowhere. The About CTA copy claims the reports "are published in full". | A link to `/reports/` in the About CTA and the leadership "Financial management" section (`About.astro`) | Report entries open Google Drive folders. [CONTENT NEEDED] Report PDFs. |
| Safeguarding policy link | PARTIAL | PARTIAL | EN leadership "Policies, safeguarding…" mentions it without a link. Otherwise it's only in the footer. | A link to `/safeguarding/` in that section | |
| Partners | PASS | PARTIAL | `/about/partnerships/` and `/partners/` | — | `/km/about/partnerships/` is a 404, and KM About doesn't link to `/km/partners/`. |
| CTA to Get Involved | PARTIAL | PARTIAL | `BandCta` → Contact + Partner | → a Get Involved page | There is no Get Involved page yet. |

### 3.4 Our Work

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Index listing every programme | PASS | PARTIAL | `/programs/`: FDP steps and 4 programmes | — | KM: the FDP block and its 3 steps are English, and the programme list `<h2>` is empty. |
| One page per programme | PASS | PASS | 4 pages per language | — | |
| The problem | PARTIAL | PARTIAL | Each page opens with an objective ("To enhance…"). Only RCMD has a context paragraph, and it sits inside the story block. | A problem section in the Sanity `program` body / `Program.astro` | [CONTENT NEEDED] A problem statement for HALI, CAC and CEH. |
| What we do | PASS | PARTIAL | "What we do" numbered activities | — | KM "How it works" and its steps are English. |
| Where | PASS | PARTIAL | "Where: Phnom Penh" | — | KM labels "Where" and "Method" and their values are English. |
| Who benefits | PARTIAL | PARTIAL | Implied in the objective text | An explicit "Who we work with" line in the Sanity `program` | [CONTENT NEEDED] Participant groups per programme. |
| Results with figures | PARTIAL | PARTIAL | HALI, CAC and CEH have "Results at a glance". RCMD's figures (1,289 participants, 31,172 indirect, 3,000+ sessions) sit under the "Story" kicker with no results heading. | RCMD: a results section (Sanity `program` RCMD / `Program.astro`) | Figures are constraints; only their placement is in question. |
| Story or quote | PARTIAL | PARTIAL | Only RCMD has one (Sok Vanny). | HALI, CAC, CEH | [CONTENT NEEDED] Consented stories or quotes for 3 programmes. |
| CTA: donate to or support this programme | PARTIAL | PARTIAL | "Ask about this program." → Contact + Partner | A support-this-programme CTA once Donate is live | |
| Links to related programmes and stories | PARTIAL | PARTIAL | "Other programs" on every page. EN links to `/activities/` (unfiltered). Only RCMD links a story. | Link related activities and stories by programme | KM programme pages have no link to `/km/activities/`. |

**Flag: programme-like content that has no page of its own** (not scored):

- `/about/approach/` lists 8 "strategic programme areas" as `<h3>` sections, from Family Development to Legal Documentation.
- `/impact/projects/` describes TFCF SKO1, TFCF SKO2, HALI and RCMD as project sections.

A human should decide whether any strategic area is a programme that deserves its own page. Both pages are English-only.

### 3.5 Impact / Stories

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Overall impact figures with year or period | PARTIAL | PARTIAL | `/impact/` "Results at a glance": the same 4 stats as home, with no period | — | Constraint: add a period label only. [CONTENT NEEDED] Period. `/km/impact/projects/` doesn't exist. |
| Stories with photos and consent-safe naming | PARTIAL | PARTIAL | One story, `/stories/story-1/`, with a photo. No stories index (`/stories/` is a 404). | `/stories/` index page | **FLAG (human decision)**: the story gives a full name and the exact community (Andoung 6, Sangkat Kouk Roka). It's a constraint, so a human should confirm consent is on file. The slug `story-1` isn't descriptive. |
| Each story links to its programme | PASS | PASS | Story → RCMD | — | |

### 3.6 Get Involved

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Get Involved page or section | MISSING | MISSING | — (`/get-involved/` is a 404) | New `/get-involved/` and `/km/get-involved/` | |
| Donate: payment methods from Cambodia and abroad | MISSING | MISSING | `sko/Donate.astro` (KHQR + USD/KHR bank transfer, "no cards") exists in dev only. Production omits it. | `/donate/` once `donation.placeholder` is false | [CONTENT NEEDED] Real KHQR image, bank and account details, and whether foreign donors can use SWIFT. |
| Donate: amounts linked to outcomes | MISSING | MISSING | — | `/donate/` | [CONTENT NEEDED] Cost-per-outcome figures from SKO. |
| Donate: how funds are used | PARTIAL | PARTIAL | `Donate.astro` lists supported programmes; `/reports/` | Funds-use statement on `/donate/` | [CONTENT NEEDED] Spending breakdown. |
| Donate: contact for questions | PARTIAL | PARTIAL | The live Donate button opens `/contact/?topic=donate`, and `topic=donate` isn't a recognised topic (`ContactForm.astro:442`), so the form shows "general" | Add `donate` to topics, or map it to "Funding" | |
| Volunteer: who can volunteer | MISSING | MISSING | — | `/get-involved/` or a volunteer page | [CONTENT NEEDED] |
| Volunteer: roles | MISSING | MISSING | — | same | [CONTENT NEEDED] |
| Volunteer: how to apply | PARTIAL | PARTIAL | `/volunteer/` → 301 to `/contact/?topic=volunteer`; "Volunteer" form option | same | |
| Partner: who we partner with | PASS | PASS | `/partners/` (grouped by type), `/about/partnerships/` | — | |
| Partner: what partners get | PASS | MISSING | `/about/partnerships/` "Why partner with SKO?" and "Our partnership commitment" | — | KM page is a 404. [CONTENT NEEDED] Khmer text. |
| Partner: how to get in touch | PASS | PASS | `/contact/?topic=partner` linked on every page | — | |

### 3.7 News (Activities)

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Newest first | PASS | PASS | `/activities/`: 4 Nov 2026, then 2 Aug 2026 | — | |
| Dated | PASS | PASS | Card meta and article meta | — | |
| Linked to a programme where relevant | PASS | PASS | "Every child deserves…" → Children's Active Citizenship | — | The website announcement has no programme, which is correct. |
| Author or source shown | PARTIAL | PARTIAL | "SKO Communications" on one post. None on "Our new website is live". | Sanity `activity` author | KM list shows the English title "Every child deserves a chance to learn". |

### 3.8 Contact

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Address | PASS | PASS | `/contact/` "Visit" | — | |
| Map or directions | PASS | PASS | "Open in Google Maps" link | — | Link only, no embedded map. |
| Email | PASS | PASS | info@ address | — | |
| Phone | PASS | PASS | +855 12 781 203 | — | |
| Opening hours | PASS | PASS | Mon–Fri 8:00–17:00 | — | |
| Contact form | PASS | PASS | `ContactForm.astro` | — | |
| Social links | PARTIAL | PARTIAL | Footer only; 3 of 4 are `#` | `/contact/` aside | [CONTENT NEEDED] URLs. |
| Safeguarding contact separate from general contact | MISSING | MISSING | Not on `/contact/`. The general form offers "Report a concern". The block on `/safeguarding/` uses the general phone line. | **FLAG (human decision)** | See fix 2. The safeguarding block is a constraint. [CONTENT NEEDED] Whether a separate safeguarding phone line exists. |

### 3.9 Trust and legal pages

| Item | EN | KM | Where it is now | Where it should go | Note |
|---|---|---|---|---|---|
| Privacy policy | PARTIAL | PARTIAL | `/privacy/` | **FLAG (human decision)** | It says "sets no cookies… Cloudflare Web Analytics", but the footer cookie panel offers Google Analytics cookies. `/privacy/` is a constraint. Someone needs to confirm which analytics actually runs. |
| Safeguarding / child protection policy | PARTIAL | PARTIAL | `/safeguarding/`: reporting contact, then the policy → Google Drive folder ("until the PDF is uploaded here") | — | "Rather than using the form below" refers to a form that isn't on the page. The EN "under Reports & policies" isn't linked. [CONTENT NEEDED] Policy PDF. |
| 404 links back to the main sections | PARTIAL | PARTIAL | `NotFoundPage.astro`: only "Go to the homepage" | Add About, Our Work, Impact, News and Contact links | |

### 3.10 Structured data (check only)

| Item | EN | KM | Where it is now | Note for the SEO plan |
|---|---|---|---|---|
| NGO schema on home and About | PASS | PASS | `SeoHead.astro`, site-wide `@id …/#organization` | Present on every page, not only home and About. |
| Matching name, logo, address, sameAs | PARTIAL | PARTIAL | Same node everywhere | `logo` is missing because `siteSettings.logo` is empty. `name` and `streetAddress` change with the locale under the same `@id`. `sameAs` has Facebook only. |
| BreadcrumbList on second-level pages | PARTIAL | PARTIAL | Present on most | Missing on `/contact/` and `/stories/story-1/`. |

Other notes for the SEO plan:

- Every SKO page template passes `noindex` hard-coded (27 places in `src/page-templates`, `src/layouts`), separately from `preventIndexing` in `src/lib/config.ts:43`.
- The home "Read more" link under the director's message points to `/about#director/`, but no element on `/about/` has `id="director"`.

---

## 4. Home section order

| # | Checklist | Ours (`SkeletonHome.astro`, EN and KM identical) |
|---|---|---|
| 1 | Hero: mission, photo, Donate + See our work | Hero: tagline H1, photo, Donate + Partner with us |
| 2 | Who we are + link to About | About: 1 sentence + link |
| 3 | What we do: programme cards | **Story slider (Sok Vanny)** |
| 4 | Impact in numbers | What we do: 4 programme cards |
| 5 | One real story | Impact numbers (map proof, 4 stats) |
| 6 | Get involved: donate, volunteer, partner | **Message from the Director** (not in checklist) |
| 7 | Partners and donors logos | Trusted by: partner logos |
| 8 | Latest news | **Feature banner: HALI** (not in checklist; repeats a programme card) |
| 9 | Footer | Closing CTA: Contact + Partner (stands in for Get involved), then the footer |

Latest news is missing. The story is 2 places early. The director's message and HALI banner are extras.

---

## 5. [CONTENT NEEDED]

### SKO staff

- **Donations**
  - KHQR image and real USD/KHR bank details for `src/config/donation.ts`.
  - Whether international transfers or SWIFT details can be published.
  - Amounts linked to outcomes.
  - A statement on how funds are used.
- **Volunteering:** who can volunteer, which roles exist, and how to apply.
- **Newsletter:** whether there is one, and the signup service.
- **Social media:** Telegram, Instagram and YouTube URLs, or confirmation they don't exist.
- **Logo:** a logo file for `siteSettings.logo`, used by the schema `logo`.
- **About**
  - Board member list.
  - Founding story and history milestones.
- **Programmes**
  - A problem statement and "who benefits" for each programme.
  - Consented stories or quotes for HALI, Children's Active Citizenship and Children's Education & Health.
- **Consent:** confirmation that consent covers Sok Vanny's full name and community location.
- **Impact:** the period for "Nearly ~2000 families" and the other impact stats.
- **Documents**
  - Safeguarding policy PDF.
  - Annual and audit report PDFs (currently Google Drive folders).
- **Safeguarding phone:** whether a dedicated line exists, separate from +855 12 781 203.
- **News:** an author or source for "Our new website is live".
- **Analytics:** which analytics actually runs (Cloudflare or Google), to settle the privacy text.
- **Khmer text**
  - Pages: `/km/about/approach/`, `/km/about/partnerships/`, `/km/impact/projects/`.
  - KM leadership: governance sections.
  - Interface labels: all `TODO(km)` keys in `src/lib/i18n/strings.redesign.ts`, including "Families leading their own change", "Nearly", FDP block, "How it works", "Visit at home / Set goals together / Connect to services", "Where", "Method", "Leadership", "Field teams".
  - Activity title: "Every child deserves a chance to learn".

### Dev team

- What the language switch should do when no KM page exists.
- A production guard for, or removal of, the 69 placeholder skeleton routes per language.
- Removing the hard-coded `noindex` before launch.
- Adding `donate` to `TOPICS` in `ContactForm.astro`.
- `id="director"` on About, or a corrected home link.
- A heading string for the empty `<h2>` on `/km/programs/`.

---

## 6. Proposed changes (not made)

### (a) Move existing content

| Change | Files |
|---|---|
| Move "Activities" to a top-level "News" item and add "Contact" to the main nav | `src/lib/nav.ts`, `src/components/layout/Header.astro`, `src/lib/i18n/strings.redesign.ts` |
| Make the header pill Donate, kept separate from the nav. Keep Contact as a nav link. | `Header.astro:170` |
| Hero secondary CTA → `/programs/` ("See our work") | `src/lib/skeleton-content.ts` (`heroActions`) |
| **FLAG (human decision):** move the story slider after the impact numbers | `src/page-templates/skeleton/SkeletonHome.astro` |
| RCMD: move the result figures from the "Story" block into a results section | Sanity `program` (RCMD) body; `src/page-templates/sko/Program.astro` |
| Link `/reports/` from the About CTA and leadership finance section; link `/safeguarding/` from leadership policies | `src/page-templates/sko/About.astro`, Sanity `page` (about) |
| **FLAG (human decision):** take "Report a concern" out of the general form, or route it to the safeguarding contact | `src/components/forms/ContactForm.astro` |

### (b) New sections on existing pages

| Change | Files |
|---|---|
| Home: latest 2–3 news items | `SkeletonHome.astro` (reuse `components/home/LatestActivities.astro` or `SkPosts`) |
| Home: get-involved block (Donate, Volunteer, Partner) | `SkeletonHome.astro`, strings |
| Footer: newsletter signup; real social URLs; **FLAG** registration line | `Footer.astro`, Sanity `siteSettings` |
| Contact: separate safeguarding contact (**FLAG**: reuse the existing block as written); social links | `sko/Contact.astro` |
| Contact and Story: breadcrumbs + BreadcrumbList | `sko/Contact.astro`, `sko/Story.astro`, `src/lib/breadcrumbs.ts` |
| Programme pages: problem, who benefits, story/quote slot, programme-specific CTA, related activities | `sko/Program.astro`, `studio/schemas/documents.ts` (`program`) |
| About: history section, board list | Sanity `page` (about), `About.astro` |
| Impact stats: period label | Sanity `impactStat`, `studio/schemas/documents.ts` |
| 404: links to the main sections | `src/page-templates/NotFoundPage.astro` |
| FAQ, Team, Reports: related links | `sko/Faq.astro`, `sko/Team.astro`, `sko/Reports.astro` |
| **Done 2026-11-27.** About, programme and impact body sections: each section's title now sits large above its content (butterfly mark, sentence case) instead of a small pinned label that scrolled beside the text. Sections alternate paper and tint instead of hairlines. Long "### " sections become two-column chapters. Numbered rows lose their mono index. | `src/components/content/SectionedBody.astro`, `src/lib/content/sections.ts` (`splitChapters`), `tests/sections.test.mjs` |

### (c) New pages

| Change | Files |
|---|---|
| `/get-involved/` + `/km/get-involved/` (donate, volunteer, partner) | `src/pages/get-involved.astro`, `src/pages/km/get-involved.astro`, new template; `public/_redirects` (`/volunteer/`) |
| `/donate/` live | `src/config/donation.ts` (needs content), `sko/Donate.astro` |
| `/stories/` index (EN, KM) | `src/pages/stories/index.astro`, `src/pages/km/stories/index.astro`, new template |
| Khmer counterparts: `/km/about/approach/`, `/km/about/partnerships/`, `/km/impact/projects/` | Sanity `page` (about, KM body), `src/lib/about-groups.ts`, `src/lib/impact-pages.ts` |
| Optional, **human decision**: pages for strategic areas that are programmes | `src/pages/programs/[slug].astro` (via new Sanity `program` docs) |

**Outside the three groups:** remove or production-guard the placeholder skeleton routes (`src/pages/[...slug].astro`, `src/pages/km/[...slug].astro`, `src/lib/skeleton-pages.ts`) and the hard-coded `noindex` props in `src/page-templates/**`.
