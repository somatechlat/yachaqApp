/**
 * Curated channel config for the three integration plugins (WhatsApp,
 * Telegram, Email): the typed view of each plugin's real `default_config
 * .yaml`, the parse/serialize pair mapping it to and from the agent's real
 * `settings` object, fresh defaults (mirroring the web UI) and the email
 * provider presets. Fields the app does not edit are preserved verbatim in
 * `extra` and written back on save.
 *
 * SECURITY: bot tokens and mailbox passwords are real credentials carried
 * in these shapes — never logged, never written anywhere else. Split out
 * of `api/integrations.ts` (`docs/code/api.md`) under the 650-line rule.
 */
import {
  asBool,
  asNumber,
  asRecord,
  asString,
  asStringList,
  pickExtra,
  type JsonObject,
} from './integrations-parse';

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
