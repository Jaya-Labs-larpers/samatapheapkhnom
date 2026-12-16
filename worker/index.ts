/**
 * The Worker in front of the static site.
 *
 * `assets.run_worker_first` sends only `/api/*` here. Every other request is
 * served straight from `dist/` without invoking this code, and requests for
 * missing pages fall through to the nearest `404.html`. Cron jobs are in
 * scheduled.ts.
 */

import { onRequest } from '../functions/api/contact';
import { scheduled } from './scheduled';

interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface RateLimiterLike {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  PUBLIC_DEPLOYMENT_ENV?: string;
  CONTACT_ENABLED?: string;
  TURNSTILE_SECRET_KEY?: string;
  RATE_LIMIT_SECRET?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  CONTACT_TO_EMAIL?: string;
  PARTNER_TO_EMAIL?: string;
  RATE_LIMIT_KV?: KVNamespaceLike;
  RATE_LIMITER?: RateLimiterLike;
  CF_VERSION_METADATA?: { id: string; tag: string; timestamp: string };
  SITE_URL?: string;
  SANITY_PROJECT_ID?: string;
  SANITY_DATASET?: string;
  SANITY_API_VERSION?: string;
  DEPLOY_HOOK_URL?: string;
  ALERT_TO_EMAIL?: string;
}

const API_SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Referrer-Policy': 'no-referrer',
  Vary: 'Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: {
      ...API_SECURITY_HEADERS,
      ...headers,
    },
  });
}

const MAX_CSP_REPORT_BYTES = 8 * 1024;

function stripUrlQuery(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  try {
    const parsed = new URL(value);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return value.split(/[?#]/)[0]?.slice(0, 120) ?? '';
  }
}

async function handleCspReport(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ ok: false, error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  }
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_CSP_REPORT_BYTES) {
    return json({ ok: false, error: 'payload_too_large' }, 413);
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_CSP_REPORT_BYTES) {
    return json({ ok: false, error: 'payload_too_large' }, 413);
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | Array<Record<string, unknown>>;
    const entries = Array.isArray(parsed)
      ? parsed.map((item) => (item?.body as Record<string, unknown>) ?? item)
      : [(parsed?.['csp-report'] as Record<string, unknown>) ?? parsed];
    for (const report of entries.slice(0, 5)) {
      if (!report || typeof report !== 'object') continue;
      console.warn(
        '[csp-report]',
        JSON.stringify({
          directive: String(report['effective-directive'] ?? report.effectiveDirective ?? '').slice(
            0,
            64,
          ),
          document: stripUrlQuery(report['document-uri'] ?? report.documentURL),
          blocked: stripUrlQuery(report['blocked-uri'] ?? report.blockedURL),
          sample: String(report['script-sample'] ?? report.sample ?? '').slice(0, 40),
        }),
      );
    }
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }
  return new Response(null, { status: 204, headers: API_SECURITY_HEADERS });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === '/api/contact' || pathname === '/api/contact/') {
      if (request.method !== 'POST') {
        return json({ ok: false, error: 'method_not_allowed' }, 405, {
          Allow: 'POST',
        });
      }
      // Runtime kill switch, independent of the build-time PUBLIC_CONTACT_ENABLED.
      // Rejects before the body is read or any service is contacted.
      if (env.CONTACT_ENABLED !== 'true') {
        return json({ ok: false, error: 'preview_disabled' }, 503);
      }
      return onRequest({ request, env });
    }

    if (pathname === '/api/csp-report' || pathname === '/api/csp-report/') {
      return handleCspReport(request);
    }

    if (pathname.startsWith('/api/')) {
      return json({ ok: false, error: 'not_found' }, 404);
    }

    return env.ASSETS.fetch(request);
  },

  scheduled,
};
