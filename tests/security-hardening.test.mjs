import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const compile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
const dataUrl = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;

const contactSrc = compile(
  await readFile(new URL('../functions/api/contact.ts', import.meta.url), 'utf8'),
).replace(/from ['"]zod['"]/, `from '${import.meta.resolve('zod')}'`);
const { onRequest } = await import(dataUrl(contactSrc));

const scheduledSrc = compile(
  await readFile(new URL('../worker/scheduled.ts', import.meta.url), 'utf8'),
).replace(
  /from ['"]\.\.\/scripts\/([\w-]+\.mjs)['"]/g,
  (_, file) => `from '${new URL(`../scripts/${file}`, import.meta.url)}'`,
);
const workerSrc = compile(
  await readFile(new URL('../worker/index.ts', import.meta.url), 'utf8'),
)
  .replace(/from ['"]\.\.\/functions\/api\/contact(?:\.ts|\.js)?['"]/, `from '${dataUrl(contactSrc)}'`)
  .replace(/from ['"]\.\/scheduled(?:\.ts|\.js)?['"]/, `from '${dataUrl(scheduledSrc)}'`);
const { default: worker } = await import(dataUrl(workerSrc));

const safeHrefSrc = compile(
  await readFile(new URL('../src/lib/safe-href.ts', import.meta.url), 'utf8'),
);
const { safeHref } = await import(dataUrl(safeHrefSrc));

const validBody = JSON.stringify({
  formType: 'general',
  name: 'Sokha Chan',
  email: 'sokha@example.com',
  message: 'Hello, I would like to learn about volunteering with SKO.',
  'cf-turnstile-response': 'token-123',
});

const productionEnv = {
  PUBLIC_DEPLOYMENT_ENV: 'production',
  TURNSTILE_SECRET_KEY: '0x-test-secret-for-unit-test',
  RATE_LIMIT_SECRET: 'separate-hmac-secret',
  RESEND_API_KEY: 're_unit_test',
  MAIL_FROM: 'SKO <website@ngo.org>',
  CONTACT_TO_EMAIL: 'info@ngo.org',
  PARTNER_TO_EMAIL: 'partners@ngo.org',
  RATE_LIMIT_KV: { get: async () => '0', put: async () => {} },
  SITE_URL: 'https://www.ngo.org',
};

test('rejects Sec-Fetch-Site: cross-site before reading body or calling services', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    assert.fail('cross-site request must not reach outbound services');
  });
  const req = new Request('https://www.ngo.org/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://www.ngo.org',
      'Sec-Fetch-Site': 'cross-site',
    },
    body: validBody,
  });
  const res = await onRequest({ request: req, env: productionEnv });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, 'forbidden_origin');
  assert.equal(req.bodyUsed, false);
  assert.match(res.headers.get('Vary') ?? '', /Sec-Fetch-Site/);
});

test('production rejects POST /api/contact with missing Origin header', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    assert.fail('missing-origin request must not reach outbound services');
  });
  const req = new Request('https://www.ngo.org/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: validBody,
  });
  const res = await onRequest({ request: req, env: productionEnv });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, 'forbidden_origin');
});

test('atomic RATE_LIMITER binding blocks bursts before Turnstile or Resend', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    assert.fail('rate-limited request must not call Turnstile or Resend');
  });
  let receivedKey = '';
  const req = new Request('https://www.ngo.org/api/contact', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://www.ngo.org',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: validBody,
  });
  const res = await onRequest({
    request: req,
    env: {
      ...productionEnv,
      RATE_LIMITER: {
        limit: async ({ key }) => {
          receivedKey = key;
          return { success: false };
        },
      },
    },
  });
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error, 'rate_limited');
  assert.match(receivedKey, /^[0-9a-f]{24}$/);
});

test('/api/csp-report enforces method, size cap, and returns 204 for valid reports', async () => {
  const assets = { fetch: async () => new Response('asset') };
  const getRes = await worker.fetch(new Request('https://www.ngo.org/api/csp-report'), { ASSETS: assets });
  assert.equal(getRes.status, 405);

  const bigRes = await worker.fetch(
    new Request('https://www.ngo.org/api/csp-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/csp-report' },
      body: 'x'.repeat(9000),
    }),
    { ASSETS: assets },
  );
  assert.equal(bigRes.status, 413);

  const okRes = await worker.fetch(
    new Request('https://www.ngo.org/api/csp-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/reports+json' },
      body: JSON.stringify([
        {
          type: 'csp-violation',
          body: {
            effectiveDirective: 'script-src',
            documentURL: 'https://www.ngo.org/contact/?token=secret',
            blockedURL: 'https://evil.example/x.js?k=1',
            sample: 'alert(1)',
          },
        },
      ]),
    }),
    { ASSETS: assets },
  );
  assert.equal(okRes.status, 204);
});

test('safeHref blocks adversarial XSS and open-redirect payloads', () => {
  for (const payload of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    '\x00javascript:alert(1)',
    '\tjavascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    '//evil.example/phish',
    '/\\evil.example/phish',
    'https://evil.example\\@ngo.org',
  ]) {
    assert.equal(safeHref(payload), null, `expected null for ${JSON.stringify(payload)}`);
  }
});

test('public/_headers carries full isolation, HSTS preload, and Trusted Types report-only', async () => {
  const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(headers, /Cross-Origin-Resource-Policy:\s*same-origin/);
  assert.match(headers, /Strict-Transport-Security:\s*max-age=31536000; includeSubDomains; preload/);
  assert.match(headers, /X-Permitted-Cross-Domain-Policies:\s*none/);
  assert.match(headers, /Reporting-Endpoints:\s*csp-endpoint="\/api\/csp-report"/);
  assert.match(headers, /Content-Security-Policy-Report-Only:\s*require-trusted-types-for 'script'/);
});
