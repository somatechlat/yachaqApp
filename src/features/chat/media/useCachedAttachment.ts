import { useCallback, useEffect, useMemo, useState } from 'react';

import { ensureCachedAttachment, peekCachedAttachment } from '@/api/chat-media';
import type { ApiFailure } from '@/api/errors';

import type { MessageAttachment } from './media-model';

/**
 * Resolve one real message attachment to a renderable/playable local source.
 *
 * Pending sends render their real local file immediately (`localUri`); server
 * attachments are fetched (and cached) through `@/api/chat-media`. Every state
 * is honest: `loading` while real bytes are on the way, `error` (with the real
 * failure) when they are not, and a `retry` that re-runs the real fetch.
 */

export interface CachedAttachmentState {
  status: 'loading' | 'ready' | 'error';
  /** `file://` / `blob:` source with the agent's real bytes (null until ready). */
  uri: string | null;
  /** Real transport failure (surfaced as a small secondary detail). */
  error: ApiFailure | null;
  retry: () => void;
}

interface FetchResult {
  /** The fetch attempt this result belongs to (name + retry counter). */
  key: string;
  uri: string | null;
  error: ApiFailure | null;
}

export function useCachedAttachment(attachment: MessageAttachment): CachedAttachmentState {
  const localUri = attachment.localUri ?? null;
  // Cache peek: the pending local file first, then the already-downloaded copy.
  const resolved = localUri ?? peekCachedAttachment(attachment.name);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<FetchResult | null>(null);
  const fetchKey = `${attachment.name}#${attempt}`;

  useEffect(() => {
    if (resolved !== null) return; // already renderable — nothing to fetch
    let cancelled = false;
    void ensureCachedAttachment(attachment.name).then((fetched) => {
      if (cancelled) return;
      setResult(
        fetched.ok
          ? { key: fetchKey, uri: fetched.value.uri, error: null }
          : { key: fetchKey, uri: null, error: fetched.failure },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [attachment.name, fetchKey, resolved]);

  // The async result only counts for the attempt that produced it; a retry (or
  // a different attachment) falls back to the honest loading state.
  const fresh = result !== null && result.key === fetchKey ? result : null;

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return useMemo(() => {
    if (resolved !== null) return { status: 'ready' as const, uri: resolved, error: null, retry };
    if (fresh !== null && fresh.uri !== null) {
      return { status: 'ready' as const, uri: fresh.uri, error: null, retry };
    }
    if (fresh !== null) {
      return { status: 'error' as const, uri: null, error: fresh.error, retry };
    }
    return { status: 'loading' as const, uri: null, error: null, retry };
  }, [fresh, resolved, retry]);
}
