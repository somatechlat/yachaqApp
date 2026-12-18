/**
 * JSON vocabulary shared by the integrations API: `JsonObject` and the
 * honest coercion helpers (`asRecord`, `asString`, `asBool`, `asNumber`,
 * `asStringList`) plus `pickExtra` — the settings keys the app does not
 * edit, preserved verbatim on save (nothing is dropped). Pure: no I/O.
 * Split out of `api/integrations.ts` (`docs/code/api.md`) under the
 * 650-line rule.
 */
export type JsonObject = Record<string, unknown>;
export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function asBool(value: unknown): boolean {
  return value === true;
}

export function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') out.push(item);
    else if (typeof item === 'number' && Number.isFinite(item)) out.push(String(item));
  }
  return out;
}

/** Everything in `settings` except the keys listed (preserved verbatim on save). */
export function pickExtra(settings: JsonObject, curated: string[]): JsonObject {
  const extra: JsonObject = {};
  for (const [key, value] of Object.entries(settings)) {
    if (!curated.includes(key)) extra[key] = value;
  }
  return extra;
}
