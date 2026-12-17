import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { fetchProjects } from '@/api/agent';
import { testWhatsappConnection } from '@/api/integrations';

/**
 * Real agent state for the Home action banner — the mock's "Estado real ·
 * integrations / projects.list" annotation, implemented.
 *
 * Every value comes from the paired agent (`projects.list` → the project count
 * chip, the read-only `test_connection` health check → the WhatsApp channel
 * chip). Nothing here is invented: while a value is unknown its chip simply
 * does not render, and when the agent cannot answer the chip says so ("Sin
 * datos") instead of guessing a state. Values refresh every time Home gains
 * focus — e.g. the channel chip is current after returning from
 * `/integrations`.
 *
 * Note the chip reflects the *real* WhatsApp link (the bridge reports
 * `success` only when the account is actually paired) — never the plugin
 * toggle, which only says the plugin is enabled.
 */

export type BannerFactState = 'loading' | 'ready' | 'error';

export interface BannerFact<T> {
  state: BannerFactState;
  /** Real value from the agent — `null` unless `state === 'ready'`. */
  value: T | null;
}

export interface ActionBannerState {
  /** Real number of projects the connected agent has on disk. */
  projects: BannerFact<number>;
  /**
   * Real WhatsApp pairing state (`true` only when the bridge reports a fully
   * connected account). `null` while unknown — never a guessed label.
   */
  whatsapp: BannerFact<boolean>;
}

export function useActionBannerState(): ActionBannerState {
  const [projects, setProjects] = useState<BannerFact<number>>({ state: 'loading', value: null });
  const [whatsapp, setWhatsapp] = useState<BannerFact<boolean>>({
    state: 'loading',
    value: null,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      void fetchProjects().then((result) => {
        if (cancelled) return;
        if (result.ok) setProjects({ state: 'ready', value: result.value.length });
        else setProjects({ state: 'error', value: null });
      });

      void testWhatsappConnection(null).then((result) => {
        if (cancelled) return;
        if (result.ok) setWhatsapp({ state: 'ready', value: result.value.success });
        else setWhatsapp({ state: 'error', value: null });
      });

      return () => {
        cancelled = true;
      };
    }, []),
  );

  return { projects, whatsapp };
}
