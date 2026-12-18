import { apiRequest, type ApiResult } from './client';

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
 */

export type JsonObject = Record<string, unknown>;

export const WHATSAPP_PLUGIN = '_whatsapp_integration';
export const TELEGRAM_PLUGIN = '_telegram_integration';
export const EMAIL_PLUGIN = '_email_integration';

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asBool(value: unknown): boolean {
  return value === true;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') out.push(item);
    else if (typeof item === 'number' && Number.isFinite(item)) out.push(String(item));
  }
  return out;
}

/** Everything in `settings` except the keys listed (preserved verbatim on save). */
function pickExtra(settings: JsonObject, curated: string[]): JsonObject {
  const extra: JsonObject = {};
  for (const [key, value] of Object.entries(settings)) {
    if (!curated.includes(key)) extra[key] = value;
  }
  return extra;
}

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

/* ------------------------------------------- channel config: WhatsApp */

/**
 * Curated WhatsApp config (`plugins/_whatsapp_integration/default_config.yaml`).
 * Fields the app does not edit are preserved verbatim in `extra` and written
 * back on save.
 */
export interface WhatsappChannelConfig {
  enabled: boolean;
  mode: 'self-chat' | 'dedicated';
  bridgePort: number;
  allowGroup: boolean;
  allowedNumbers: string[];
  adminNumbers: string[];
  project: string;
  agentInstructions: string;
  extra: JsonObject;
}

const WHATSAPP_CURATED = [
  'enabled',
  'mode',
  'bridge_port',
  'allow_group',
  'allowed_numbers',
  'admin_numbers',
  'project',
  'agent_instructions',
];

export function parseWhatsappConfig(settings: JsonObject): WhatsappChannelConfig {
  return {
    enabled: asBool(settings.enabled),
    mode: asString(settings.mode) === 'dedicated' ? 'dedicated' : 'self-chat',
    bridgePort: asNumber(settings.bridge_port, 3100),
    allowGroup: asBool(settings.allow_group),
    allowedNumbers: asStringList(settings.allowed_numbers),
    adminNumbers: asStringList(settings.admin_numbers),
    project: asString(settings.project),
    agentInstructions: asString(settings.agent_instructions),
    extra: pickExtra(settings, WHATSAPP_CURATED),
  };
}

export function whatsappSettings(config: WhatsappChannelConfig): JsonObject {
  return {
    ...config.extra,
    enabled: config.enabled,
    mode: config.mode,
    bridge_port: config.bridgePort,
    allow_group: config.allowGroup,
    allowed_numbers: config.allowedNumbers,
    admin_numbers: config.adminNumbers,
    project: config.project,
    agent_instructions: config.agentInstructions,
  };
}

/* ------------------------------------------- channel config: Telegram */

/**
 * Curated Telegram bot config
 * (`plugins/_telegram_integration/default_config.yaml` → `bots[]`). Fields the
 * app does not edit are preserved verbatim in `extra`.
 */
export interface TelegramBotConfig {
  name: string;
  enabled: boolean;
  /** Real BotFather token — a credential; never logged. */
  token: string;
  mode: 'polling' | 'webhook';
  webhookUrl: string;
  webhookSecret: string;
  allowedUsers: string[];
  adminUsers: string[];
  groupMode: 'mention' | 'all' | 'off';
  welcomeEnabled: boolean;
  welcomeMessage: string;
  defaultProject: string;
  agentInstructions: string;
  extra: JsonObject;
}

export interface TelegramChannelConfig {
  bots: TelegramBotConfig[];
  extra: JsonObject;
}

const TELEGRAM_CURATED = [
  'name',
  'enabled',
  'token',
  'mode',
  'webhook_url',
  'webhook_secret',
  'allowed_users',
  'admin_users',
  'group_mode',
  'welcome_enabled',
  'welcome_message',
  'default_project',
  'agent_instructions',
];

export function parseTelegramBot(raw: JsonObject): TelegramBotConfig {
  const groupMode = asString(raw.group_mode);
  const mode = asString(raw.mode);
  return {
    name: asString(raw.name),
    enabled: asBool(raw.enabled),
    token: asString(raw.token),
    mode: mode === 'webhook' ? 'webhook' : 'polling',
    webhookUrl: asString(raw.webhook_url),
    webhookSecret: asString(raw.webhook_secret),
    allowedUsers: asStringList(raw.allowed_users),
    adminUsers: asStringList(raw.admin_users),
    groupMode: groupMode === 'all' ? 'all' : groupMode === 'off' ? 'off' : 'mention',
    welcomeEnabled: asBool(raw.welcome_enabled),
    welcomeMessage: asString(raw.welcome_message),
    defaultProject: asString(raw.default_project),
    agentInstructions: asString(raw.agent_instructions),
    extra: pickExtra(raw, TELEGRAM_CURATED),
  };
}

export function telegramBotSettings(bot: TelegramBotConfig): JsonObject {
  return {
    ...bot.extra,
    name: bot.name,
    enabled: bot.enabled,
    token: bot.token,
    mode: bot.mode,
    webhook_url: bot.webhookUrl,
    webhook_secret: bot.webhookSecret,
    allowed_users: bot.allowedUsers,
    admin_users: bot.adminUsers,
    group_mode: bot.groupMode,
    welcome_enabled: bot.welcomeEnabled,
    welcome_message: bot.welcomeMessage,
    default_project: bot.defaultProject,
    agent_instructions: bot.agentInstructions,
  };
}

export function parseTelegramConfig(settings: JsonObject): TelegramChannelConfig {
  const bots: TelegramBotConfig[] = [];
  if (Array.isArray(settings.bots)) {
    for (const raw of settings.bots) {
      const rec = asRecord(raw);
      if (rec !== null) bots.push(parseTelegramBot(rec));
    }
  }
  return { bots, extra: pickExtra(settings, ['bots']) };
}

export function telegramSettings(config: TelegramChannelConfig): JsonObject {
  return { ...config.extra, bots: config.bots.map(telegramBotSettings) };
}

/** A fresh bot entry — mirrors the web UI's `defaultBot()`. */
export function defaultTelegramBot(): TelegramBotConfig {
  return {
    name: '',
    enabled: false,
    token: '',
    mode: 'polling',
    webhookUrl: '',
    webhookSecret: '',
    allowedUsers: [],
    adminUsers: [],
    groupMode: 'mention',
    welcomeEnabled: false,
    welcomeMessage: '',
    defaultProject: '',
    agentInstructions: '',
    extra: {},
  };
}

/* ---------------------------------------------- channel config: Email */

/**
 * Curated email account config
 * (`plugins/_email_integration/default_config.yaml` → `handlers[]`). Fields the
 * app does not edit are preserved verbatim in `extra`.
 */
export interface EmailHandlerConfig {
  name: string;
  enabled: boolean;
  /** Real provider id (see `EMAIL_PROVIDER_PRESETS`). */
  provider: string;
  accountType: 'imap' | 'exchange';
  imapServer: string;
  imapPort: number;
  smtpServer: string;
  smtpPort: number;
  username: string;
  /** Real mailbox credential — never logged. */
  password: string;
  pollMode: string;
  pollIntervalSeconds: number;
  senderWhitelist: string[];
  project: string;
  agentInstructions: string;
  extra: JsonObject;
}

export interface EmailChannelConfig {
  handlers: EmailHandlerConfig[];
  extra: JsonObject;
}

const EMAIL_CURATED = [
  'name',
  'enabled',
  'provider',
  'account_type',
  'imap_server',
  'imap_port',
  'smtp_server',
  'smtp_port',
  'username',
  'password',
  'poll_mode',
  'poll_interval_seconds',
  'sender_whitelist',
  'project',
  'agent_instructions',
];

export function parseEmailHandler(raw: JsonObject): EmailHandlerConfig {
  return {
    name: asString(raw.name),
    enabled: asBool(raw.enabled),
    provider: asString(raw.provider),
    accountType: asString(raw.account_type) === 'exchange' ? 'exchange' : 'imap',
    imapServer: asString(raw.imap_server),
    imapPort: asNumber(raw.imap_port, 993),
    smtpServer: asString(raw.smtp_server),
    smtpPort: asNumber(raw.smtp_port, 587),
    username: asString(raw.username),
    password: asString(raw.password),
    pollMode: asString(raw.poll_mode) || 'seconds',
    pollIntervalSeconds: asNumber(raw.poll_interval_seconds, 60),
    senderWhitelist: asStringList(raw.sender_whitelist),
    project: asString(raw.project),
    agentInstructions: asString(raw.agent_instructions),
    extra: pickExtra(raw, EMAIL_CURATED),
  };
}

export function emailHandlerSettings(handler: EmailHandlerConfig): JsonObject {
  return {
    ...handler.extra,
    name: handler.name,
    enabled: handler.enabled,
    provider: handler.provider,
    account_type: handler.accountType,
    imap_server: handler.imapServer,
    imap_port: handler.imapPort,
    smtp_server: handler.smtpServer,
    smtp_port: handler.smtpPort,
    username: handler.username,
    password: handler.password,
    poll_mode: handler.pollMode,
    poll_interval_seconds: handler.pollIntervalSeconds,
    sender_whitelist: handler.senderWhitelist,
    project: handler.project,
    agent_instructions: handler.agentInstructions,
  };
}

export function parseEmailConfig(settings: JsonObject): EmailChannelConfig {
  const handlers: EmailHandlerConfig[] = [];
  if (Array.isArray(settings.handlers)) {
    for (const raw of settings.handlers) {
      const rec = asRecord(raw);
      if (rec !== null) handlers.push(parseEmailHandler(rec));
    }
  }
  return { handlers, extra: pickExtra(settings, ['handlers']) };
}

export function emailSettings(config: EmailChannelConfig): JsonObject {
  return { ...config.extra, handlers: config.handlers.map(emailHandlerSettings) };
}

/** A fresh account entry — mirrors the web UI's `newHandler()`. */
export function defaultEmailHandler(): EmailHandlerConfig {
  return {
    name: '',
    enabled: false,
    provider: '',
    accountType: 'imap',
    imapServer: '',
    imapPort: 993,
    smtpServer: '',
    smtpPort: 587,
    username: '',
    password: '',
    pollMode: 'seconds',
    pollIntervalSeconds: 60,
    senderWhitelist: [],
    project: '',
    agentInstructions: '',
    extra: {},
  };
}

/**
 * Real provider presets — the same table the web UI's
 * `plugins/_email_integration/webui/email-config-store.js` fills in when a
 * provider is chosen. They are configuration values, not invented data.
 */
export interface EmailProviderPreset {
  label: string;
  accountType: 'imap' | 'exchange';
  imapServer: string;
  imapPort: number;
  smtpServer: string;
  smtpPort: number;
}

export const EMAIL_PROVIDER_PRESETS: Record<string, EmailProviderPreset> = {
  gmail: {
    label: 'Gmail',
    accountType: 'imap',
    imapServer: 'imap.gmail.com',
    imapPort: 993,
    smtpServer: 'smtp.gmail.com',
    smtpPort: 587,
  },
  icloud: {
    label: 'iCloud Mail',
    accountType: 'imap',
    imapServer: 'imap.mail.me.com',
    imapPort: 993,
    smtpServer: 'smtp.mail.me.com',
    smtpPort: 587,
  },
  microsoft365: {
    label: 'Outlook / Microsoft 365',
    accountType: 'imap',
    imapServer: 'outlook.office365.com',
    imapPort: 993,
    smtpServer: 'smtp.office365.com',
    smtpPort: 587,
  },
  yahoo: {
    label: 'Yahoo Mail',
    accountType: 'imap',
    imapServer: 'imap.mail.yahoo.com',
    imapPort: 993,
    smtpServer: 'smtp.mail.yahoo.com',
    smtpPort: 587,
  },
  exchange: {
    label: 'Exchange',
    accountType: 'exchange',
    imapServer: 'outlook.office365.com',
    imapPort: 993,
    smtpServer: 'smtp.office365.com',
    smtpPort: 587,
  },
  'custom-imap': {
    label: 'IMAP personalizado',
    accountType: 'imap',
    imapServer: '',
    imapPort: 993,
    smtpServer: '',
    smtpPort: 587,
  },
};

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
