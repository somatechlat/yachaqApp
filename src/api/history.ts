import { apiRequest, type ApiResult } from './client';

/**
 * Real conversation history — the agent's own transcript and token accounting.
 *
 * Nothing here is mocked: `POST /api/history_get { context }` (agent server
 * `api/history_get.py`) returns exactly what the connected agent reports:
 *
 *  - `history`: `agent.history.output_text()` — the transcript, one `user: …` /
 *    `ai: …` block per real history message.
 *  - `tokens`: `agent.history.get_tokens()` — the real history token count.
 *
 * The shape is validated at runtime so a contract change fails loudly instead
 * of rendering wrong or invented values.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

export interface ChatHistory {
  /** The agent's real conversation transcript (`history.output_text()`). */
  history: string;
  /** Real history token count (`history.get_tokens()`). */
  tokens: number;
}

function parseChatHistory(value: unknown): ChatHistory | null {
  const rec = asRecord(value);
  if (rec === null) return null;
  if (typeof rec.history !== 'string') return null;
  if (typeof rec.tokens !== 'number' || !Number.isFinite(rec.tokens)) return null;
  return { history: rec.history, tokens: rec.tokens };
}

/** `POST /api/history_get { context }` → `{ history, tokens }` for one chat. */
export function fetchHistory(
  context: string,
  signal?: AbortSignal,
): Promise<ApiResult<ChatHistory>> {
  return apiRequest<ChatHistory>('POST', '/api/history_get', {
    body: { context },
    parse: parseChatHistory,
    signal,
  });
}

/* ------------------------------------------------------------ previews */

/**
 * Transcript previews unwrap the real message envelopes — on BOTH sides — so
 * the user never sees agent-internal JSON:
 *
 *  - `user: …` blocks are the user-message template
 *    `{"system_message":…,"user_message":…,"attachments":["x.jpg"]}` from
 *    `prompts/fw.user_message.md` → the human text is `user_message`, and
 *    `attachments` drives a WhatsApp-style media indicator ("Foto",
 *    "Mensaje de voz", "Documento: nombre.pdf").
 *  - `ai: …` blocks are the Yachaq agent response envelope
 *    `{"thoughts":…,"headline":…,"tool_name":…,"tool_args":…,"text":…}` from
 *    `prompts/agent.system.main.communication.md` → the human reply is `text`
 *    (`headline` is the short fallback). `thoughts`, `tool_name`, `tool_args`
 *    and `headline` (when `text` exists) are NEVER rendered. An envelope with
 *    no human text at all (e.g. a pure tool-call) is skipped and the scan
 *    continues towards the start of the transcript.
 *
 * A block that is not a JSON envelope is already human text and is shown
 * as-is. A block that *looks* like an envelope (`{`-led) but cannot be parsed
 * is skipped, so no raw `{…}` can ever reach a preview line.
 */

/** Transcript message blocks start with the history labels (`user: ` / `ai: `). */
const MESSAGE_PREFIX = /^(user|ai): /;

const PREVIEW_MAX = 120;

interface TranscriptBlock {
  role: 'user' | 'ai';
  body: string;
}

/** Split the real transcript into `user:` / `ai:` blocks (multi-line bodies kept). */
function parseTranscriptBlocks(history: string): TranscriptBlock[] {
  const blocks: TranscriptBlock[] = [];
  let current: TranscriptBlock | null = null;
  for (const line of history.split('\n')) {
    const match = MESSAGE_PREFIX.exec(line);
    if (match !== null) {
      if (current !== null) blocks.push(current);
      current = { role: match[1] === 'user' ? 'user' : 'ai', body: line.slice(match[0].length) };
    } else if (current !== null) {
      current.body += `\n${line}`;
    }
  }
  if (current !== null) blocks.push(current);
  return blocks;
}

/**
 * Parse one real message envelope. Returns `null` when the body is not JSON at
 * all (plain human text), and `undefined` when it looks like JSON but cannot be
 * parsed (never rendered raw).
 */
function parseEnvelope(body: string): Record<string, unknown> | null | undefined {
  const trimmed = body.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return undefined;
  } catch {
    // Pretty-printed or trailing junk: try the first balanced JSON object.
    const slice = firstBalancedObject(trimmed);
    if (slice !== null) {
      try {
        const parsed: unknown = JSON.parse(slice);
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fall through — unparseable envelope, never shown raw.
      }
    }
    return undefined;
  }
}

/** First top-level `{…}` span of a string (string-aware brace scan). */
function firstBalancedObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const ch = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const IMAGE_NAME = /\.(png|jpe?g|gif|webp|heic|heif|bmp|avif|tiff?)$/i;
const AUDIO_NAME = /\.(wav|mp3|m4a|aac|ogg|opus|flac|webm|amr)$/i;

/** WhatsApp-style media indicator for a real attachment list. */
function mediaLabel(attachments: string[]): string | null {
  const names = attachments.map((name) => name.trim()).filter((name) => name !== '');
  if (names.length === 0) return null;
  if (names.length > 1) {
    if (names.every((name) => IMAGE_NAME.test(name))) return `${names.length} fotos`;
    if (names.every((name) => AUDIO_NAME.test(name))) return `${names.length} mensajes de voz`;
    return `${names.length} archivos`;
  }
  const name = names[0] ?? '';
  if (IMAGE_NAME.test(name)) return 'Foto';
  if (AUDIO_NAME.test(name)) return 'Mensaje de voz';
  return `Documento: ${name}`;
}

interface Preview {
  /** The human text of the block (may be empty for a pure media message). */
  text: string;
  /** Media indicator derived from the real attachments list (if any). */
  media: string | null;
}

function previewForBlock(block: TranscriptBlock): Preview | null {
  const body = block.body.trim();
  if (body === '') return null;

  const envelope = parseEnvelope(body);
  if (envelope === undefined) return null; // JSON-looking but unparseable — never shown raw.
  if (envelope === null) return { text: oneLine(body), media: null }; // plain human text

  if (block.role === 'user') {
    const text = typeof envelope.user_message === 'string' ? oneLine(envelope.user_message) : '';
    const rawAttachments = Array.isArray(envelope.attachments) ? envelope.attachments : [];
    const media = mediaLabel(rawAttachments.filter((name): name is string => typeof name === 'string'));
    if (text === '' && media === null) return null;
    return { text, media };
  }

  // AI response envelope: the human reply is `text`, the short summary is
  // `headline`. Internal fields (`thoughts`, `tool_name`, `tool_args`) are
  // never rendered, and `headline` is only used when `text` is absent.
  const text =
    typeof envelope.text === 'string' && envelope.text.trim() !== ''
      ? envelope.text
      : typeof envelope.headline === 'string'
        ? envelope.headline
        : '';
  const trimmedText = oneLine(text);
  if (trimmedText === '') return null; // pure tool-call envelope — keep scanning.
  return { text: trimmedText, media: null };
}

/**
 * A preview of the real last human-readable message in a transcript: the last
 * `user: …` / `ai: …` block that carries human text (JSON envelopes unwrapped on
 * both sides), with a media indicator for real attachments. Returns `null` when
 * the transcript has nothing human-readable — the caller then shows nothing
 * rather than inventing text or rendering `{…}`.
 */
export function lastMessagePreview(history: string): string | null {
  const blocks = parseTranscriptBlocks(history);
  for (let index = blocks.length - 1; index >= 0; index -= 1) {
    const preview = previewForBlock(blocks[index]);
    if (preview === null) continue;
    const full = [preview.media, preview.text].filter((part) => part != null && part !== '').join(' · ');
    if (full === '') continue;
    return full.length > PREVIEW_MAX ? `${full.slice(0, PREVIEW_MAX).trimEnd()}…` : full;
  }
  return null;
}
