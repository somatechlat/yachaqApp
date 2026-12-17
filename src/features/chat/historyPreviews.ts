import { useEffect, useMemo, useRef, useState } from 'react';

import { fetchHistory, lastMessagePreview } from '@/api/history';

/**
 * Real transcript previews for conversation lists (Home's recent rows, the
 * Conversations list and the chat sheet). Each preview is the human text of the
 * chat's real last message with JSON envelopes unwrapped on both sides and a
 * media indicator for real attachments — exactly `lastMessagePreview` over the
 * real `history_get` transcript. Rows the agent has no readable text for show
 * nothing rather than invented text.
 */

export interface HistoryPreviewInfo {
  /** Human preview of the real last message (`null` when there is none). */
  preview: string | null;
  /** Real history token count (`null` while loading / on failure). */
  tokens: number | null;
}

export function useHistoryPreviews(ids: string[]): Record<string, HistoryPreviewInfo> {
  const [info, setInfo] = useState<Record<string, HistoryPreviewInfo>>({});
  const pending = useRef<Set<string>>(new Set());
  const key = ids.join('\n');
  const list = useMemo(() => (key === '' ? [] : key.split('\n')), [key]);

  // Real `history_get` per conversation, fetched once per id (the `pending`
  // set dedupes concurrent passes while `info` fills in).
  useEffect(() => {
    for (const id of list) {
      if (id in info || pending.current.has(id)) continue;
      pending.current.add(id);
      void fetchHistory(id).then((result) => {
        setInfo((prev) => ({
          ...prev,
          [id]: result.ok
            ? {
                preview: lastMessagePreview(result.value.history),
                tokens: result.value.tokens,
              }
            : { preview: null, tokens: null },
        }));
      });
    }
  }, [info, list]);

  return info;
}
