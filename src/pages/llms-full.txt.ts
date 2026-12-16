import type { APIRoute } from 'astro';
import {
  getActivities,
  getImpactStats,
  getPage,
  getPartners,
  getPrograms,
  getReports,
  getSiteSettings,
} from '~/lib/content';
import { uiEn } from '~/lib/i18n/strings';
import { text } from '~/lib/i18n/utils';
import { stripInlineLinks } from '~/lib/inline-links';
import { blocksToPlainText } from '~/lib/portable-text';

const clean = (value: string | null | undefined): string =>
  stripInlineLinks(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();

export const GET: APIRoute = async ({ site }) => {
  const base = site ?? new URL('http://localhost:4321');
  const [settings, about, faq, impact, safeguarding, programs, stats, activities, reports, partners] =
    await Promise.all([
      getSiteSettings(),
      getPage('about'),
      getPage('faq'),
      getPage('impact'),
      getPage('safeguarding'),
      getPrograms(),
      getImpactStats(),
      getActivities(),
      getReports(),
      getPartners(),
    ]);

  const orgName = clean(text(settings.orgName, 'en')) || 'Samatapheap Khnom Organization';
  const khmerName = clean(text(settings.orgName, 'km')) || 'អង្គការសមត្ថភាពខ្ញុំ';
  const shortName = settings.orgShortName?.trim() || 'SKO';
  const tagline = clean(text(settings.tagline, 'en'));
  const registration = clean(text(settings.registration, 'en'));
  const address = clean(text(settings.address, 'en'));

  const orderedStats = stats.toSorted((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const orderedPartners = partners.toSorted((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const sections: string[] = [
    `# ${orgName} (${shortName}) — Full Knowledge Dossier`,
    '',
    `> ${tagline || clean(uiEn.homeHeroIntro)}`,
    '',
    '## Organization Profile',
    '',
    `- **Legal name (English):** ${orgName}`,
    `- **Legal name (Khmer):** ${khmerName}`,
    `- **Acronym:** ${shortName}`,
    '- **Founded:** April 20, 2007',
    ...(registration ? [`- **Registration:** ${registration}`] : []),
    '- **Location & Service Area:** Phnom Penh, Cambodia (urban poor communities across target khans and sangkats)',
    ...(settings.email ? [`- **Email:** ${settings.email}`] : []),
    ...(settings.phone ? [`- **Phone:** ${settings.phone}`] : []),
    ...(address ? [`- **Office Address:** ${address}`] : []),
    `- **Website (English):** ${new URL('/', base).href}`,
    `- **Website (Khmer):** ${new URL('/km/', base).href}`,
    `- **Summary index:** ${new URL('/llms.txt', base).href}`,
    '',
    '## About SKO',
    '',
    clean(text(about?.intro, 'en')) || clean(uiEn.homeHeroIntro),
    '',
    ...(about?.body?.en ? [blocksToPlainText(about.body.en), ''] : []),
    '## Impact & Reach',
    '',
    ...(impact?.intro ? [clean(text(impact.intro, 'en')), ''] : []),
    ...orderedStats.map((stat) => {
      const value = stat.displayValue || `${stat.value}${stat.suffix ?? ''}`;
      const label = clean(text(stat.label, 'en'));
      const context = clean(text(stat.context, 'en'));
      return `- **${value}** — ${label}${context ? ` (${context})` : ''}`;
    }),
    '',
    '## Core Programmes',
    '',
    ...programs.flatMap((program) => {
      const title = clean(text(program.title, 'en'));
      const summary = clean(text(program.summary, 'en'));
      const body = program.body?.en ? blocksToPlainText(program.body.en) : '';
      const url = new URL(`/programs/${program.slug}/`, base).href;
      return [
        `### ${title}`,
        `URL: ${url}`,
        '',
        ...(summary ? [summary, ''] : []),
        ...(body ? [body.slice(0, 1200), ''] : []),
      ];
    }),
    '## Safeguarding & Accountability',
    '',
    ...(safeguarding?.intro ? [clean(text(safeguarding.intro, 'en')), ''] : []),
    ...(safeguarding?.body?.en ? [blocksToPlainText(safeguarding.body.en).slice(0, 1500), ''] : []),
    '## Recent Activities & Stories',
    '',
    ...activities.slice(0, 10).map((activity) => {
      const title = clean(text(activity.title, 'en'));
      const excerpt = clean(text(activity.excerpt, 'en'));
      const url = new URL(`/activities/${activity.slug}/`, base).href;
      const date = activity.publishedAt ? ` (${activity.publishedAt.slice(0, 10)})` : '';
      return `- [${title}](${url})${date}${excerpt ? `: ${excerpt}` : ''}`;
    }),
    '',
    '## Published Reports & Policies',
    '',
    ...reports.map((report) => {
      const title = clean(text(report.title, 'en'));
      const summary = clean(text(report.summary, 'en'));
      const href = report.file?.url ?? new URL('/reports/', base).href;
      const year = report.year ? ` (${report.year})` : '';
      return `- [${title}](${href})${year}${summary ? `: ${summary}` : ''}`;
    }),
    '',
    '## Partners & Funders',
    '',
    ...orderedPartners.map((partner) => {
      const name = clean(partner.name);
      return partner.url ? `- [${name}](${partner.url})` : `- ${name}`;
    }),
    '',
    '## Frequently Asked Questions',
    '',
    ...(faq?.intro ? [clean(text(faq.intro, 'en')), ''] : []),
    ...(faq?.body?.en ? [blocksToPlainText(faq.body.en).slice(0, 3000), ''] : []),
    `Full FAQ page: ${new URL('/faq/', base).href}`,
    '',
  ];

  return new Response(sections.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
