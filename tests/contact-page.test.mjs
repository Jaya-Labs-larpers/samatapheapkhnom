import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const page = await read('src/page-templates/sko/Contact.astro');
const css = await read('src/styles/forms.css');
const strings =
  (await read('src/lib/i18n/strings.ts')) + (await read('src/lib/i18n/strings.redesign.ts'));

test('the contact page omits the footer so it stays a one-pager', () => {
  assert.match(page, /\bnoFooter\b/);
});

test('every kept piece of contact content is still rendered', () => {
  for (const needle of [
    'settings.email',
    'settings.phone',
    'officeHours',
    '<OfficeMap',
    '<ContactForm',
  ]) {
    assert.ok(page.includes(needle), `${needle} missing from Contact.astro`);
  }
  assert.doesNotMatch(page, /contactVisit|contact-info__address|viewOnGoogleMaps/);
});

test('no safeguarding panel, topic cards or picture placeholders', async () => {
  const form = await read('src/components/forms/ContactForm.astro');
  assert.doesNotMatch(page, /safeguarding|media-placeholder/);
  assert.doesNotMatch(form, /TopicCards|safeguarding/);
  assert.doesNotMatch(css, /\.topic-card|\.safeguarding-panel|\.media-placeholder/);
});

test('?topic= still picks the topic the message is filed under', async () => {
  const form = await read('src/components/forms/ContactForm.astro');
  assert.match(form, /<input type="hidden" name="formType" value="general"/);
  assert.match(form, /URLSearchParams\(window\.location\.search\)\.get\('topic'\)/);
});

test('the form shows both email and phone alongside country, with a dial-code toggle and balanced rows', async () => {
  const form = await read('src/components/forms/ContactForm.astro');
  const names = [...form.matchAll(/<(?:input|select|textarea)[^>]*\sname="([\w-]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(
    [...new Set(names)],
    ['formType', 'name', 'country', 'email', 'phone', 'helpWith', 'message', 'company_website'],
  );
  assert.doesNotMatch(form, /data-topic-fields|preferredContact|data-contact-field/);
  assert.doesNotMatch(css, /preferredContact|contact-field-slot/);
  assert.match(form, /data-dial-picker[^>]*data-default-dial="\+855"/);
  assert.match(form, /data-phone-code>\+855</);
  const [, firstPair, secondPair] = form.split('<div class="form-pair">');
  assert.ok(firstPair && secondPair);
  assert.match(firstPair, /name="name"[\s\S]*name="country"/);
  assert.match(secondPair, /name="email"[\s\S]*name="phone"[\s\S]*name="helpWith"/);
});

test('the Donate link shows only when the donate page is live', () => {
  assert.match(page, /donatePageLive\s*&&/);
  assert.match(page, /donateHref\(lang\)/);
});

test('the page invents no copy: every key it uses already exists', () => {
  const keys = [...page.matchAll(/tStrict\(lang, '(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(keys.length > 0);
  for (const key of keys) {
    assert.match(strings, new RegExp(`\\n  ${key}:`), `${key} is not an existing string`);
  }
});

test('no welcome title or intro; "Contact us" is the page heading', async () => {
  assert.doesNotMatch(page, /contactWelcome/);
  assert.doesNotMatch(strings, /contactWelcome/);
  assert.match(page, /<h1[^>]*>\s*\{tStrict\(lang, 'contactUs'\)\}/);
});

test('full-screen split: dark contact column left, form right, form before details on a phone', () => {
  assert.match(page, /contact-split__title[\s\S]*contact-split__form[\s\S]*contact-split__info/);
  assert.match(css, /\.contact-split \{[\s\S]*?min-height: calc\(100svh - var\(--header-h\)\)/);
  assert.match(css, /grid-template-areas:\s*'title form'\s*'info form'/);
  assert.doesNotMatch(css, /\.contact-layout|\.contact-card/);
});

test('each contact row is labelled with an existing string', () => {
  for (const key of ['contactEmail', 'contactCall']) {
    assert.match(page, new RegExp(`tStrict\\(lang, '${key}'\\)`));
  }
});

test('contact map extends into the freed space and preconnects for faster loading', async () => {
  const officeMap = await read('src/components/OfficeMap.astro');
  assert.match(page, /<Fragment slot="head">[\s\S]*rel="preconnect" href="https:\/\/www\.google\.com"/);
  assert.match(page, /rel="preconnect" href="https:\/\/maps\.gstatic\.com"/);
  assert.match(page, /rel="preconnect" href="https:\/\/maps\.googleapis\.com"/);
  assert.ok(
    officeMap.includes(
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d59283.467858678974!2d104.88808324467387!3d11.553267763972807!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3109514d50069089%3A0xa8e37f0fb3457f28!2sSamatapheap%20Khnom%20Organization%20(SKO)!5e0!3m2!1sen!2skh!4v1797150151250!5m2!1sen!2skh',
    ),
  );
  assert.match(officeMap, /\/maps\/sko-phnom-penh-static\.svg/);
  assert.match(officeMap, /width="100%"/);
  assert.match(officeMap, /height="100%"/);
  assert.match(css, /\.contact-split__map\s*\{[\s\S]*?overflow:\s*hidden/);
});

test('dark column is one flat colour and starts below the solid header', () => {
  const split = css.slice(css.indexOf('.contact-split {'), css.indexOf('.contact-info {'));
  assert.doesNotMatch(split, /gradient/);
  assert.doesNotMatch(split, /var\(--header-h\) \* -1/);
  assert.doesNotMatch(page, /data-nav-solid/);
});

test('header exposes the Contact CTA button pointing to /contact without duplicating Get involved', async () => {
  const nav = await read('src/lib/nav.ts');
  const header = await read('src/components/layout/Header.astro');
  const mainNav = nav.slice(
    nav.indexOf('export const mainNav'),
    nav.indexOf('export const mobileNav'),
  );
  assert.doesNotMatch(mainNav, /navGetInvolved/);
  assert.match(header, /href=\{localizePath\('\/contact', lang\)\}\s+class="hdr__pill"/);
});

test('switching pages swaps the header instantly so the old ink never ghosts over a dark hero', async () => {
  const globalCss = await read('src/styles/global.css');
  assert.match(globalCss, /header\.site-header\s*\{[\s\S]*?view-transition-name:\s*site-header/);
  assert.match(globalCss, /::view-transition-group\(site-header\)\s*\{[\s\S]*?animation:\s*none/);
});

test('"What can we help with?" offers the six agreed choices, each in both languages', async () => {
  const form = await read('src/components/forms/ContactForm.astro');
  const en = await read('src/lib/i18n/strings.ts');
  assert.match(form, /t\(lang, 'contactHelpTitle'\)/);
  assert.doesNotMatch(form + en, /formPartnershipType|partnership(Technical|Referrals|Corporate)/);
  const keys = [
    'helpPartnership',
    'helpFunding',
    'helpVolunteer',
    'helpConcern',
    'helpMedia',
    'helpOther',
  ];
  assert.match(form, new RegExp(keys.map((k) => `'${k}'`).join(',\\s*')));
  const labels = {
    helpPartnership: 'Partnership',
    helpFunding: 'Funding',
    helpVolunteer: 'Volunteer',
    helpConcern: 'Report a concern',
    helpMedia: 'Media',
    helpOther: 'Others',
  };
  for (const [key, label] of Object.entries(labels)) {
    assert.equal(
      en.match(new RegExp(`\\n  ${key}: '([^']+)'`, 'g'))?.length,
      2,
      `${key} in en and km`,
    );
    assert.match(en, new RegExp(`\\n  ${key}: '${label}',`));
  }
});

test('each of the three support cards links to a distinct contact goal and auto-fills the form', async () => {
  const support = await read('src/components/skeleton/SkSupport.astro');
  assert.match(support, /donateHref\(lang\)/);
  assert.match(support, /localizePath\('\/contact\?topic=volunteer', lang\)/);
  assert.match(support, /localizePath\('\/contact\?topic=partner', lang\)/);
  assert.doesNotMatch(support, /support__links/);

  const source = await read('src/lib/contact-topic.ts');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const { resolveContactTopic, resolveHelpWithSelection } = await import(
    `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
  );

  assert.deepEqual(resolveContactTopic(''), {
    formType: 'general',
    helpWith: '',
    messageHintKey: 'formMessageHint',
  });
  assert.deepEqual(resolveContactTopic('donate'), {
    formType: 'donate',
    helpWith: 'Funding',
    messageHintKey: 'formMessageHintDonate',
  });
  assert.deepEqual(resolveContactTopic('volunteer'), {
    formType: 'volunteer',
    helpWith: 'Volunteer',
    messageHintKey: 'formMessageHintVolunteer',
  });
  assert.deepEqual(resolveContactTopic('partner'), {
    formType: 'partner',
    helpWith: 'Partnership',
    messageHintKey: 'formMessageHintPartner',
  });
  assert.deepEqual(resolveContactTopic('partnership'), {
    formType: 'partner',
    helpWith: 'Partnership',
    messageHintKey: 'formMessageHintPartner',
  });
  assert.deepEqual(resolveContactTopic('question'), {
    formType: 'general',
    helpWith: 'Others',
    messageHintKey: 'formMessageHintQuestion',
  });
  assert.deepEqual(resolveContactTopic('media'), {
    formType: 'media',
    helpWith: 'Media',
    messageHintKey: 'formMessageHintMedia',
  });
  assert.deepEqual(resolveContactTopic('concern'), {
    formType: 'general',
    helpWith: 'Report a concern',
    messageHintKey: 'formMessageHintConcern',
  });

  assert.deepEqual(resolveHelpWithSelection('Partnership'), {
    formType: 'partner',
    messageHintKey: 'formMessageHintPartner',
  });
  assert.deepEqual(resolveHelpWithSelection('Funding'), {
    formType: 'donate',
    messageHintKey: 'formMessageHintDonate',
  });
  assert.deepEqual(resolveHelpWithSelection('Volunteer'), {
    formType: 'volunteer',
    messageHintKey: 'formMessageHintVolunteer',
  });
  assert.deepEqual(resolveHelpWithSelection('Others'), {
    formType: 'general',
    messageHintKey: 'formMessageHintQuestion',
  });
});
