import { useMemo } from 'react';
import { Linking, Text, View, type TextStyle } from 'react-native';

import { useTheme } from '@/theme';
import { fontFamily, rem } from '@/theme/tokens';
import { YachaqText } from './Text';

/**
 * A small, dependency-free Markdown renderer for the agent's replies. The agent
 * streams real Markdown (see the web UI's `marked` + KaTeX pipeline); rendering
 * it as raw text is unreadable, so this parses the common structures faithfully
 * on-device: headings, bold/italic, inline `code`, fenced code blocks, bullet +
 * numbered lists, links, blockquotes and horizontal rules.
 *
 * Styling follows the shared theme (light + dark) and the Yachaq type system:
 * inline code and code blocks use JetBrains Mono with the brand/`codeBg`
 * treatment from the live chat design. No mocking — it renders exactly the
 * Markdown the agent produced.
 */

type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }
  | { kind: 'link'; text: string; url: string };

type Block =
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'heading'; level: number; inline: Inline[] }
  | { kind: 'para'; inline: Inline[] }
  | { kind: 'quote'; inline: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'hr' };

/** Inline Markdown tokens, matched in one pass (bold before italic). */
const INLINE_RE = /(`([^`\n]+)`)|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(\*([^*\n]+)\*)|(_([^_\n]+)_)|(\[([^\]]+)\]\(([^)\s]+)\))/g;

function parseInline(raw: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  INLINE_RE.lastIndex = 0;
  let match = INLINE_RE.exec(raw);
  while (match !== null) {
    if (match.index > last) out.push({ kind: 'text', text: raw.slice(last, match.index) });
    if (match[2] !== undefined) out.push({ kind: 'code', text: match[2] });
    else if (match[4] !== undefined) out.push({ kind: 'bold', text: match[4] });
    else if (match[6] !== undefined) out.push({ kind: 'bold', text: match[6] });
    else if (match[8] !== undefined) out.push({ kind: 'italic', text: match[8] });
    else if (match[10] !== undefined) out.push({ kind: 'italic', text: match[10] });
    else if (match[13] !== undefined) out.push({ kind: 'link', text: match[12], url: match[13] });
    last = match.index + match[0].length;
    match = INLINE_RE.exec(raw);
  }
  if (last < raw.length) out.push({ kind: 'text', text: raw.slice(last) });
  return out;
}

function parseBlocks(content: string): Block[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushPara = () => {
    if (para.length > 0) {
      blocks.push({ kind: 'para', inline: parseInline(para.join('\n').trim()) });
      para = [];
    }
  };
  const flushList = () => {
    if (list !== null) {
      blocks.push({ kind: 'list', ordered: list.ordered, items: list.items.map((it) => parseInline(it)) });
      list = null;
    }
  };
  const flushAll = () => {
    flushPara();
    flushList();
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code block.
    const fence = /^```(\S*)\s*$/.exec(trimmed);
    if (fence !== null) {
      flushAll();
      const lang = fence[1] ?? '';
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        code.push(lines[i]);
        i += 1;
      }
      blocks.push({ kind: 'code', lang, code: code.join('\n') });
      continue;
    }

    if (trimmed === '') {
      flushAll();
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll();
      blocks.push({ kind: 'hr' });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading !== null) {
      flushAll();
      blocks.push({ kind: 'heading', level: heading[1].length, inline: parseInline(heading[2]) });
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(trimmed);
    if (quote !== null) {
      flushPara();
      flushList();
      blocks.push({ kind: 'quote', inline: parseInline(quote[1]) });
      continue;
    }

    const bullet = /^[-*+]\s+(.*)$/.exec(trimmed);
    const ordered = /^(\d+)[.)]\s+(.*)$/.exec(trimmed);
    if (bullet !== null || ordered !== null) {
      flushPara();
      const isOrdered = ordered !== null;
      const text = (ordered !== null ? ordered[2] : bullet![1]).trim();
      if (list === null || list.ordered !== isOrdered) {
        flushList();
        list = { ordered: isOrdered, items: [] };
      }
      list.items.push(text);
      continue;
    }

    flushList();
    para.push(line);
  }
  flushAll();
  return blocks;
}

interface MarkdownProps {
  content: string;
  /** Base font size (defaults to the body `rem`). */
  size?: number;
  color?: string;
  onLinkPress?: (url: string) => void;
}

export function Markdown({ content, size = rem, color, onLinkPress }: MarkdownProps) {
  const theme = useTheme();
  const blocks = useMemo(() => parseBlocks(content), [content]);
  const base: TextStyle = {
    color: color ?? theme.colors.text,
    fontSize: size,
    lineHeight: size * 1.6,
  };

  const openLink = (url: string) => {
    if (onLinkPress !== undefined) onLinkPress(url);
    else void Linking.openURL(url).catch(() => undefined);
  };

  const renderInline = (inline: Inline[], key: string, style: TextStyle) =>
    inline.map((node, index) => {
      const nodeKey = `${key}-${index}`;
      switch (node.kind) {
        case 'code':
          return (
            <Text
              key={nodeKey}
              style={{
                fontFamily: fontFamily.mono,
                fontSize: size * 0.88,
                color: theme.colors.brand,
                backgroundColor: theme.colors.codeBg,
                borderRadius: 4,
                paddingHorizontal: 4,
              }}
            >
              {node.text}
            </Text>
          );
        case 'bold':
          return (
            <Text key={nodeKey} style={[style, { fontWeight: '700' }]}>
              {renderInline(parseInline(node.text), nodeKey, style)}
            </Text>
          );
        case 'italic':
          return (
            <Text key={nodeKey} style={[style, { fontStyle: 'italic' }]}>
              {renderInline(parseInline(node.text), nodeKey, style)}
            </Text>
          );
        case 'link':
          return (
            <Text
              key={nodeKey}
              onPress={() => openLink(node.url)}
              style={[style, { color: theme.colors.brand, textDecorationLine: 'underline' }]}
            >
              {node.text}
            </Text>
          );
        default:
          return (
            <Text key={nodeKey} style={style}>
              {node.text}
            </Text>
          );
      }
    });

  return (
    <View>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        switch (block.kind) {
          case 'code':
            return (
              <View
                key={key}
                style={{
                  backgroundColor: theme.colors.codeBg,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 10,
                  padding: rem * 0.9,
                  marginVertical: rem * 0.5,
                }}
              >
                {block.lang !== '' ? (
                  <YachaqText role="pill" muted size={rem * 0.62} style={{ marginBottom: rem * 0.4 }}>
                    {block.lang}
                  </YachaqText>
                ) : null}
                <Text
                  selectable
                  style={{
                    fontFamily: fontFamily.mono,
                    fontSize: size * 0.82,
                    lineHeight: size * 1.35,
                    color: theme.colors.text,
                  }}
                >
                  {block.code}
                </Text>
              </View>
            );
          case 'heading': {
            const headSize = size * (block.level === 1 ? 1.35 : block.level === 2 ? 1.18 : 1.05);
            return (
              <Text key={key} style={[base, { fontSize: headSize, fontWeight: '800', marginTop: rem * 0.6 }]}>
                {renderInline(block.inline, key, { fontSize: headSize, fontWeight: '800' })}
              </Text>
            );
          }
          case 'quote':
            return (
              <View
                key={key}
                style={{
                  borderLeftWidth: 2,
                  borderLeftColor: theme.colors.brand,
                  paddingLeft: rem * 0.7,
                  marginVertical: rem * 0.3,
                }}
              >
                <Text style={[base, { color: theme.colors.muted }]}>
                  {renderInline(block.inline, key, { color: theme.colors.muted })}
                </Text>
              </View>
            );
          case 'hr':
            return (
              <View
                key={key}
                style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: rem * 0.7 }}
              />
            );
          case 'list':
            return (
              <View key={key} style={{ marginVertical: rem * 0.25 }}>
                {block.items.map((item, itemIndex) => (
                  <View
                    key={`${key}-${itemIndex}`}
                    style={{ flexDirection: 'row', gap: rem * 0.5, marginTop: itemIndex === 0 ? 0 : rem * 0.25 }}
                  >
                    <Text style={[base, { color: theme.colors.brand, fontWeight: '700' }]}>
                      {block.ordered ? `${itemIndex + 1}.` : '•'}
                    </Text>
                    <Text style={[base, { flex: 1 }]}>{renderInline(item, `${key}-${itemIndex}`, base)}</Text>
                  </View>
                ))}
              </View>
            );
          default:
            return (
              <Text key={key} style={[base, { marginVertical: rem * 0.15 }]}>
                {renderInline(block.inline, key, base)}
              </Text>
            );
        }
      })}
    </View>
  );
}
