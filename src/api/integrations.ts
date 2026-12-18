import { apiRequest, type ApiResult } from './client';
import {
  type EmailHandlerConfig,
  emailHandlerSettings,
  type TelegramBotConfig,
  telegramBotSettings,
} from './integrations-channels';
import { type JsonObject, asRecord, asString } from './integrations-parse';

/**
 * Real channel-integration APIs — the paired Yachaq agent's plugin-config
 * management handler plus the `_whatsapp_integration`, `_telegram_integration`
 * and `_email_integration` plugin routes.
 *
 * Nothing here is mocked. Every call is the same handler the web UI uses
 * (over the device's proof-of-possession session) and every response is
 * validated at runtime (`parse*`) so a contract change fails loudly instead of
 * rendering an invented "connected" state. When the agent reports no account,
 * the UI shows an honest empty state.
 *
 * Endpoint map (agent server source of truth):
 *  - `api/plugins.py` (management actions, `POST /api/plugins`):
 *      `{ action: 'get_config', plugin_name }`
 *        → `{ ok: true, loaded_path, loaded_project_name, loaded_agent_profile, data }`
 *      `{ action: 'get_default_config', plugin_name }`
 *        → `{ ok: true, data }`
 *      `{ action: 'save_config', plugin_name, project_name, settings }`
 *        → `{ ok: true }`
 *        (the handler reads the config object from `settings` — NOT `config`)
 *      `{ action: 'toggle_plugin', plugin_name, enabled }`
 *        → `{ ok: true }`
 *      `{ action: 'get_toggle_status', plugin_name }`
 *        → `{ ok: true, status: 'enabled' | 'disabled' }`
 *  - `plugins/_whatsapp_integration/api/qr_code.py`:
 *      `POST /api/plugins/_whatsapp_integration/qr_code`
 *      → `{ status: 'connected'|'waiting_scan'|'waiting_qr'|'error', message, qr }`
 *      `qr` is a PNG **data URL** produced by the Baileys bridge
 *      (`QRCode.toDataURL`) — render it as an image, it is already a QR code.
 *      (side effect: the handler starts the bridge if it is not running)
 *  - `plugins/_whatsapp_integration/api/test_connection.py`:
 *      `POST /api/plugins/_whatsapp_integration/test_connection { config? }`
 *      → `{ success, results: [{ test, ok, message }] }` (read-only bridge health)
 *  - `plugins/_whatsapp_integration/api/disconnect.py`:
 *      `POST /api/plugins/_whatsapp_integration/disconnect`
 *      → `{ success, message }` (stops the bridge and deletes the session)
 *  - `plugins/_whatsapp_integration/api/start.py`:
 *      `POST /api/plugins/_whatsapp_integration/start`
 *      → `{ success, message }` (starts the bridge if needed)
 *  - `plugins/_telegram_integration/api/test_connection.py`:
 *      `POST /api/plugins/_telegram_integration/test_connection { bot }`
 *      → `{ success, results: [{ test, ok, message }] }`
 *  - `plugins/_email_integration/api/test_connection.py`:
 *      `POST /api/plugins/_email_integration/test_connection { handler }`
 *      → `{ success, results: [{ test, ok, message }] }` (may send a real test
 *        email when every transport check passes)
 *
 * SECURITY: bot tokens and mailbox passwords are real credentials. They live
 * on the agent's plugin config and travel only through these calls. They are
 * never logged and never written anywhere else by the app.
 *
 * The JSON helpers live in `integrations-parse.ts` and the curated channel
 * config (WhatsApp/Telegram/Email) in `integrations-channels.ts`; this
 * module keeps the plugin management, bridge and test calls and re-exports
 * the old surface unchanged.
 */

export * from './integrations-channels';
export type { JsonObject } from './integrations-parse';

export const WHATSAPP_PLUGIN = '_whatsapp_integration';
export const TELEGRAM_PLUGIN = '_telegram_integration';
export const EMAIL_PLUGIN = '_email_integration';

/* ------------------------------------------------------ plugin management */

export interface PluginConfigResponse {
  /** The plugin's real config object (merged defaults when nothing is saved). */
  settings: JsonObject;
  /** Where the config was loaded from (empty for bundled defaults). */
  loadedPath: string;
  loadedProjectName: string;
  loadedAgentProfile: string;
}

function parsePluginConfigResponse(value: unknown): PluginConfigResponse | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  const data = asRecord(rec.data);
  if (data === null) return null;
  return {
    settings: data,
    loadedPath: asString(rec.loaded_path),
    loadedProjectName: asString(rec.loaded_project_name),
    loadedAgentProfile: asString(rec.loaded_agent_profile),
  };
}

function parseJsonObject(value: unknown): JsonObject | null {
  return asRecord(value);
}

function parseOk(value: unknown): boolean | null {
  const rec = asRecord(value);
  return rec !== null && rec.ok === true ? true : null;
}

export type PluginToggleState = 'enabled' | 'disabled';

function parseToggleStatus(value: unknown): PluginToggleState | null {
  const rec = asRecord(value);
  if (rec === null || rec.ok !== true) return null;
  if (rec.status === 'enabled') return 'enabled';
  if (rec.status === 'disabled') return 'disabled';
  return null;
}

/** `POST /api/plugins { action: 'get_config' }` — the plugin's real config. */
export function fetchPluginConfig(
  pluginName: string,
  signal?: AbortSignal,
): Promise<ApiResult<PluginConfigResponse>> {
  return apiRequest<PluginConfigResponse>('POST', '/api/plugins', {
    body: { action: 'get_config', plugin_name: pluginName, project_name: '', agent_profile: '' },
    parse: parsePluginConfigResponse,
    signal,
  });
}

/** `POST /api/plugins { action: 'get_default_config' }` — bundled defaults. */
export function fetchPluginDefaultConfig(
  pluginName: string,
  signal?: AbortSignal,
): Promise<ApiResult<JsonObject>> {
  return apiRequest<JsonObject>('POST', '/api/plugins', {
    body: { action: 'get_default_config', plugin_name: pluginName },
    parse: parseJsonObject,
    signal,
  });
}

/**
 * `POST /api/plugins { action: 'save_config' }` — write the plugin's config.
 * `settings` is the FULL config object: pass back fields the app does not edit
 * verbatim so nothing is lost.
 */
export function savePluginConfig(
  pluginName: string,
  settings: JsonObject,
  signal?: AbortSignal,
): Promise<ApiResult<boolean>> {
  return apiRequest<boolean>('POST', '/api/plugins', {
    body: { action: 'save_config', plugin_name: pluginName, project_name: '', agent_profile: '', settings },
    parse: parseOk,
    signal,
  });
}

/** `POST /api/plugins { action: 'toggle_plugin' }` — enable/disable the plugin. */
export function togglePlugin(
  pluginName: string,
  enabled: boolean,
  signal?: AbortSignal,
): Promise<ApiResult<boolean>> {
  return apiRequest<boolean>('POST', '/api/plugins', {
    body: { action: 'toggle_plugin', plugin_name: pluginName, enabled, project_name: '', agent_profile: '' },
    parse: parseOk,
    signal,
  });
}

/** `POST /api/plugins { action: 'get_toggle_status' }` — real plugin toggle. */
export function fetchPluginToggleStatus(
  pluginName: string,
  signal?: AbortSignal,
): Promise<ApiResult<PluginToggleState>> {
  return apiRequest<PluginToggleState>('POST', '/api/plugins', {
    body: { action: 'get_toggle_status', plugin_name: pluginName, project_name: '', agent_profile: '' },
    parse: parseToggleStatus,
    signal,
  });
}

/* --------------------------------------------------- connection tests */

export interface ConnectionTestRow {
  /** Real check name as the agent reports it (e.g. "WhatsApp bridge"). */
  test: string;
  ok: boolean;
  /** Real agent-reported detail for this check. */
  message: string;
}

export interface ConnectionTestResult {
  success: boolean;
  rows: ConnectionTestRow[];
}

function parseConnectionTestResult(value: unknown): ConnectionTestResult | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.success !== 'boolean') return null;
  const rows: ConnectionTestRow[] = [];
  if (Array.isArray(rec.results)) {
    for (const raw of rec.results) {
      const row = asRecord(raw);
      if (row === null || typeof row.ok !== 'boolean') return null;
      rows.push({ test: asString(row.test), ok: row.ok, message: asString(row.message) });
    }
  }
  return { success: rec.success, rows };
}

export interface SimpleActionResult {
  success: boolean;
  /** Real agent-reported message (e.g. "Account disconnected"). */
  message: string;
}

function parseSimpleActionResult(value: unknown): SimpleActionResult | null {
  const rec = asRecord(value);
  if (rec === null || typeof rec.success !== 'boolean') return null;
  return { success: rec.success, message: asString(rec.message) };
}

/* ------------------------------------------------------- WhatsApp bridge */

export type WhatsappQrStatus = 'connected' | 'waiting_scan' | 'waiting_qr' | 'error';

export interface WhatsappQrState {
  status: WhatsappQrStatus;
  /** Real bridge message (e.g. "Scan the QR code with WhatsApp"). */
  message: string;
  /**
   * The real pairing QR as a PNG data URL (`data:image/png;base64,…`) produced
   * by the Baileys bridge. `null` when connected / not generated yet / error.
   */
  qr: string | null;
}

function parseWhatsappQrState(value: unknown): WhatsappQrState | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  const status = asString(rec.status);
  if (
    status !== 'connected' &&
    status !== 'waiting_scan' &&
    status !== 'waiting_qr' &&
    status !== 'error'
  ) {
    return null;
  }
  const qr = asString(rec.qr);
  return { status, message: asString(rec.message), qr: qr === '' ? null : qr };
}

/**
 * Real QR / pairing status — `POST /api/plugins/_whatsapp_integration/qr_code`.
 * NOTE: the handler starts the bridge when it is not running.
 */
export function fetchWhatsappQr(signal?: AbortSignal): Promise<ApiResult<WhatsappQrState>> {
  return apiRequest<WhatsappQrState>('POST', `/api/plugins/${WHATSAPP_PLUGIN}/qr_code`, {
    body: {},
    parse: parseWhatsappQrState,
    signal,
  });
}

/**
 * Read-only bridge health — `POST /api/plugins/_whatsapp_integration/test_connection`.
 * Pass the configured `bridgePort` to check the right bridge instance.
 */
export function testWhatsappConnection(
  bridgePort: number | null,
  signal?: AbortSignal,
): Promise<ApiResult<ConnectionTestResult>> {
  const config: JsonObject = {};
  if (bridgePort !== null) config.bridge_port = bridgePort;
  return apiRequest<ConnectionTestResult>('POST', `/api/plugins/${WHATSAPP_PLUGIN}/test_connection`, {
    body: { config },
    parse: parseConnectionTestResult,
    signal,
  });
}

/** Disconnect the account — stops the bridge and deletes its session. */
export function disconnectWhatsapp(signal?: AbortSignal): Promise<ApiResult<SimpleActionResult>> {
  return apiRequest<SimpleActionResult>('POST', `/api/plugins/${WHATSAPP_PLUGIN}/disconnect`, {
    body: {},
    parse: parseSimpleActionResult,
    signal,
  });
}

/** Start the WhatsApp bridge if it is not running yet. */
export function startWhatsappBridge(signal?: AbortSignal): Promise<ApiResult<SimpleActionResult>> {
  return apiRequest<SimpleActionResult>('POST', `/api/plugins/${WHATSAPP_PLUGIN}/start`, {
    body: {},
    parse: parseSimpleActionResult,
    signal,
  });
}

/* ---------------------------------------------------- test connections */

/** `POST /api/plugins/_telegram_integration/test_connection { bot }`. */
export function testTelegramBot(
  bot: TelegramBotConfig,
  signal?: AbortSignal,
): Promise<ApiResult<ConnectionTestResult>> {
  return apiRequest<ConnectionTestResult>('POST', `/api/plugins/${TELEGRAM_PLUGIN}/test_connection`, {
    body: { bot: telegramBotSettings(bot) },
    parse: parseConnectionTestResult,
    signal,
  });
}

/**
 * `POST /api/plugins/_email_integration/test_connection { handler }`.
 * NOTE: when every transport check passes the agent sends a real test email to
 * the configured inbox.
 */
export function testEmailHandler(
  handler: EmailHandlerConfig,
  signal?: AbortSignal,
): Promise<ApiResult<ConnectionTestResult>> {
  return apiRequest<ConnectionTestResult>('POST', `/api/plugins/${EMAIL_PLUGIN}/test_connection`, {
    body: { handler: emailHandlerSettings(handler) },
    parse: parseConnectionTestResult,
    signal,
  });
}
