import type { ServerBanner } from '@/api/banners';

/**
 * Where a real server banner belongs in the app, decided only from the
 * banner's own real fields — its real `id`, `title` and real `type` (the
 * parsed `kind`). Shared by the notifications centre and Ajustes → Sistema.
 *
 * - System status/info banners — the agent's own "System Resources"-style
 *   checks (identified by their real id/title: system, resources, CPU, RAM,
 *   disk…) — belong to Ajustes → Sistema ("Estado del servidor").
 * - Everything else (the alerts and notices: `warning` / `error` / `info`)
 *   belongs to the notifications centre ("centro de avisos"). Warnings and
 *   errors always land there, never in the system section.
 *
 * A banner is never rewritten, invented or dropped from one place without a
 * home in the other — only routed.
 */

const SYSTEM_MARKERS = /\b(system|systems|resource|resources|cpu|ram|gpu|disk|hardware|sistema|recursos)\b/i;

/** True for the real "system resources / server status" style banners. */
export function isSystemStatusBanner(banner: ServerBanner): boolean {
  return banner.kind === 'info' && SYSTEM_MARKERS.test(`${banner.id} ${banner.title}`);
}
