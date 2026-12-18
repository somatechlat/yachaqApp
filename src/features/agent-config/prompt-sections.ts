/**
 * Markdown section parsing for the agent's real master prompt.
 *
 * The prompt is real agent text (`AgentPromptEntry.effective`), so this module
 * never invents structure: a section is exactly one markdown heading — a line
 * starting with `#`…`######` — plus the text that follows it. Parsing keeps
 * absolute offsets into the source text, so a document reassembled from
 * untouched section bodies is byte-identical to the original; only the slices
 * the user actually edited are ever replaced.
 */

/** One contiguous slice of the prompt: a heading line plus its body. */
export interface PromptSegment {
  /** Absolute offset where this segment starts in the source text. */
  start: number;
  /** Absolute offset just past the raw heading line (`start` for the preamble). */
  bodyStart: number;
  /** Absolute offset where this segment ends (the start of the next heading). */
  end: number;
  /** Raw heading line including its line ending; empty before the first heading. */
  heading: string;
  /** Real heading text with the `#` markers stripped. */
  title: string;
}

/** A markdown ATX heading line: `#`…`######` (a 7th `#` is not a heading). */
const HEADING = /^#{1,6}(?!#)/;

function titleFromHeading(content: string): string {
  return content
    .replace(/^#{1,6}/, '')
    .replace(/\s+#+\s*$/, '')
    .trim();
}

/**
 * Split the real prompt into segments. Text before the first heading is kept
 * verbatim as its own preamble segment; a prompt without any headings yields
 * one whole-document segment (never invented sections).
 */
export function parsePromptSegments(text: string): PromptSegment[] {
  const headings: { start: number; end: number; title: string }[] = [];

  let lineStart = 0;
  while (lineStart < text.length) {
    const newline = text.indexOf('\n', lineStart);
    const contentEnd = newline === -1 ? text.length : newline;
    const lineEnd = newline === -1 ? text.length : newline + 1;
    const content = text.slice(lineStart, contentEnd).replace(/\r$/, '');
    if (HEADING.test(content)) {
      headings.push({ start: lineStart, end: lineEnd, title: titleFromHeading(content) });
    }
    lineStart = lineEnd;
  }

  if (headings.length === 0) {
    return [{ start: 0, bodyStart: 0, end: text.length, heading: '', title: '' }];
  }

  const segments: PromptSegment[] = [];
  if (headings[0].start > 0) {
    segments.push({ start: 0, bodyStart: 0, end: headings[0].start, heading: '', title: '' });
  }
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    segments.push({
      start: heading.start,
      bodyStart: heading.end,
      end: i + 1 < headings.length ? headings[i + 1].start : text.length,
      heading: text.slice(heading.start, heading.end),
      title: heading.title,
    });
  }
  return segments;
}

/**
 * Replace one segment's body. Every other byte of the document — including the
 * heading line — survives untouched, so reassembly cannot drift.
 */
export function replaceSegmentBody(
  text: string,
  segment: PromptSegment,
  body: string,
): string {
  return text.slice(0, segment.bodyStart) + body + text.slice(segment.end);
}

/** Whitespace-separated word count of real text (never a hardcoded number). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

/** Thousands grouping with a narrow space (the approved mock: `2 340`). */
export function formatCount(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
}

/**
 * Human preview of a section body: the first line with visible text, with
 * inline markdown emphasis stripped (`**bold**` → `bold`) so the preview reads
 * like prose, never like raw markdown. `''` when the body has no visible text,
 * so the caller can show the honest empty label only for truly empty sections.
 */
export function previewLine(body: string): string {
  for (const raw of body.split('\n')) {
    const line = raw
      .trim()
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();
    if (line !== '') return line;
  }
  return '';
}

/**
 * Real local edit status per segment: has this slice changed since it was
 * loaded? Segments pair up with the baseline by raw heading line (and
 * occurrence), so structural edits in the full-document view honestly fall
 * back to "edited" instead of guessing.
 */
export function changedSegments(
  current: string,
  segments: PromptSegment[],
  baseline: string,
  baselineSegments: PromptSegment[],
): boolean[] {
  const occurrences = new Map<string, number>();
  return segments.map((segment) => {
    const ordinal = occurrences.get(segment.heading) ?? 0;
    occurrences.set(segment.heading, ordinal + 1);

    let match: PromptSegment | null = null;
    let seen = 0;
    for (const candidate of baselineSegments) {
      if (candidate.heading !== segment.heading) continue;
      if (seen === ordinal) {
        match = candidate;
        break;
      }
      seen += 1;
    }
    if (match === null) return true;
    return current.slice(segment.start, segment.end) !== baseline.slice(match.start, match.end);
  });
}
