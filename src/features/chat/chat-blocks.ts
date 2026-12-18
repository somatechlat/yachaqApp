/**
 * Chat log → renderable blocks: the grouping model for the chat transcript.
 *
 * The real agent log (`AgentLogItem[]` from `api/chat.ts`) is folded into
 * `Block`s — user turns, agent prose, one grouped "work" process (thinking +
 * tool steps) and notes — the same grouping the web UI does with its
 * process-group. Pure data shaping: no rendering, no I/O. Split out of
 * `ChatScreen.tsx` (`docs/code/features-chat.md` §2).
 */
import type { AgentLogItem, LogItemType } from '@/api/chat';
import type { MessageKey } from '@/i18n/messages';

/** i18n keys for the raw log-type tokens (`item.type`). */
export const LOG_TYPE_KEYS: Record<LogItemType, MessageKey> = {
  agent: 'chat.log.agent',
  browser: 'chat.log.browser',
  code_exe: 'chat.log.code_exe',
  subagent: 'chat.log.subagent',
  error: 'chat.log.error',
  hint: 'chat.log.hint',
  info: 'chat.log.info',
  progress: 'chat.log.progress',
  response: 'chat.log.response',
  tool: 'chat.log.tool',
  mcp: 'chat.log.mcp',
  input: 'chat.log.input',
  user: 'chat.log.user',
  util: 'chat.log.util',
  warning: 'chat.log.warning',
};

/** i18n keys for the real tool-argument keys (`item.kvps`). */
export const KVPS_KEYS: Record<string, MessageKey> = {
  tool_name: 'chat.kvps.tool_name',
  tool_args: 'chat.kvps.tool_args',
  args: 'chat.kvps.tool_args',
};

/** Log types that form the agent's "work" (thinking + tool) group. */
const PROCESS_TYPES: ReadonlySet<LogItemType> = new Set<LogItemType>([
  'agent',
  'tool',
  'mcp',
  'subagent',
  'info',
  'code_exe',
  'browser',
  'util',
  'warning',
  'progress',
  'input',
  'response',
]);

export type Block =
  | { kind: 'user'; item: AgentLogItem }
  | { kind: 'agent'; item: AgentLogItem }
  | { kind: 'process'; items: AgentLogItem[] }
  | { kind: 'note'; item: AgentLogItem };

/**
 * Group the real log stream into renderable blocks. Subordinate `response`
 * (`agentno > 0`) and tool/thinking records roll up into one process group
 * between the human turn and the agent's final prose — the same grouping the
 * web UI does with its process-group.
 */
export function deriveBlocks(messages: AgentLogItem[], showUtility: boolean): Block[] {
  const blocks: Block[] = [];
  let process: AgentLogItem[] = [];

  const flush = () => {
    if (process.length > 0) {
      blocks.push({ kind: 'process', items: process });
      process = [];
    }
  };

  for (const item of messages) {
    if (item.type === 'util' && !showUtility) continue;

    if (item.type === 'user') {
      flush();
      blocks.push({ kind: 'user', item });
    } else if (item.type === 'response' && item.agentno === 0) {
      flush();
      blocks.push({ kind: 'agent', item });
    } else if (item.type === 'error' || item.type === 'hint') {
      flush();
      blocks.push({ kind: 'note', item });
    } else if (PROCESS_TYPES.has(item.type)) {
      process.push(item);
    } else {
      flush();
      blocks.push({ kind: 'note', item });
    }
  }
  flush();
  return blocks;
}
