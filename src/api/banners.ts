import { apiRequest, type ApiResult } from './client';
import { currentDeviceInfo } from './device-info';

/**
 * Real welcome-screen banners — `POST /api/banners { banners, context }` →
 * `{ banners }` (agent server `api/banners.py`).
 *
 * The agent runs its `banners` extension checks (python/ and usr/extensions)
 * against the request's `context` and appends banner objects to the array the
 * client sent. Wire shape comes from the web UI consumer
 * (`webui/components/welcome/welcome-store.js` + `welcome-screen.html`):
 * `{ id, title, html, type, priority, dismissible, cta_text, cta_action }`.
 *
 * Nothing is mocked: every banner rendered is one the connected agent's
 * extensions produced. `html` bodies are reduced to their real plain text (the
 * app cannot render arbitrary HTML), and a CTA is honoured only when it is a
 * real `open-url:` action the app can perform.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** Alert kinds the welcome banner strip renders (`type` on the wire). */
export type ServerBannerKind = 'info' | 'warning' | 'error';

/** Types the web UI routes to hero/feature cards, not to the alert strip. */
const NON_ALERT_TYPES: ReadonlySet<string> = new Set(['hero', 'feature']);

export interface ServerBanner {
  id: string;
  title: string;
  /** Real plain text extracted from the banner's `html` body (may be empty). */
  body: string;
  kind: ServerBannerKind;
  /** Server-specified ordering (`higher = earlier` in the web UI). */
  priority: number;
  dismissible: boolean;
  /** Real `open-url:` CTA the app can perform; `null` for anything else. */
  cta: { label: string; url: string } | null;
}

function parseKind(type: string): ServerBannerKind {
  if (type === 'warning' || type === 'error') return type;
  return 'info';
}

/**
 * Decode the common named entities in banner HTML (`&` etc.). Written with
 * `\u0026` escapes so the entity literals are unambiguous in source.
 */
function decodeEntities(text: string): string {
  return text
    .replace(/\u0026nbsp;/g, ' ')
    .replace(/\u0026lt;/g, '<')
    .replace(/\u0026gt;/g, '>')
    .replace(/\u0026quot;/g, '"')
    .replace(/\u0026#39;/g, "'")
    .replace(/\u0026apos;/g, "'")
    .replace(/\u0026amp;/g, '&');
}

/** Strip markup from the real `html` body, keeping its text content. */
function htmlToText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseBanner(value: unknown): ServerBanner | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const id = typeof rec.id === 'string' ? rec.id : '';
  if (id === '') return null;
  const type = typeof rec.type === 'string' ? rec.type : 'info';
  if (NON_ALERT_TYPES.has(type)) return null;

  const html = typeof rec.html === 'string' ? rec.html : '';
  const ctaText = typeof rec.cta_text === 'string' ? rec.cta_text.trim() : '';
  const ctaAction = typeof rec.cta_action === 'string' ? rec.cta_action : '';
  const url = ctaAction.startsWith('open-url:') ? ctaAction.slice('open-url:'.length) : '';

  return {
    id,
    title: typeof rec.title === 'string' ? rec.title : '',
    body: htmlToText(html),
    kind: parseKind(type),
    priority: typeof rec.priority === 'number' && Number.isFinite(rec.priority) ? rec.priority : 0,
    dismissible: rec.dismissible !== false,
    cta: ctaText !== '' && url !== '' ? { label: ctaText, url } : null,
  };
}

function parseBanners(value: unknown): ServerBanner[] | null {
  const rec = asRecord(value);
  if (rec === null || !Array.isArray(rec.banners)) return null;
  const banners: ServerBanner[] = [];
  for (const row of rec.banners) {
    const banner = parseBanner(row);
    if (banner !== null) banners.push(banner);
  }
  return banners;
}

/** The real `context` sent to the agent's banner checks (web UI parity). */
export function bannerCheckContext(): Record<string, unknown> {
  return {
    timestamp: new Date().toISOString(),
    client: 'yachaq-app',
    device: currentDeviceInfo(),
  };
}

/**
 * Ask the connected agent for its welcome banners. The client always sends an
 * empty `banners` array (the app runs no browser-only checks); extensions
 * append the real banners to the response.
 */
export function fetchBanners(
  context: Record<string, unknown> = bannerCheckContext(),
): Promise<ApiResult<ServerBanner[]>> {
  return apiRequest<ServerBanner[]>('POST', '/api/banners', {
    body: { banners: [], context },
    parse: parseBanners,
  });
}
