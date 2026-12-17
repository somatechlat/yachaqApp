import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { fetchProjects } from '@/api/agent';
import {
  fetchPluginToggleStatus,
  WHATSAPP_PLUGIN,
  type PluginToggleState,
} from '@/api/integrations';

/**
 * Real agent state for the Home action banner — the mock's "Estado real ·
 * integrations.get_toggle_status / projects.list" annotation, implemented.
 *
 * Every value comes from the paired agent (`projects.list` → the project count
 * chip, `integrations.get_toggle_status` → the WhatsApp channel chip). Nothing
 * here is invented: while a value is unknown its chip simply does not render,
 * and when the agent cannot answer the chip says so ("Sin datos") instead of
 * guessing a state. Values refresh every time Home gains focus — e.g. the
 * channel chip is current after returning from `/integrations`.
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
  /** Real WhatsApp plugin toggle of the connected agent. */
  whatsapp: BannerFact<PluginToggleState>;
}

export function useActionBannerState(): ActionBannerState {
  const [projects, setProjects] = useState<BannerFact<number>>({ state: 'loading', value: null });
  const [whatsapp, setWhatsapp] = useState<BannerFact<PluginToggleState>>({
    state: 'loading',
    value: null,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const controller = new AbortController();

      void fetchProjects().then((result) => {
        if (cancelled) return;
        if (result.ok) setProjects({ state: 'ready', value: result.value.length });
        else setProjects({ state: 'error', value: null });
      });

      void fetchPluginToggleStatus(WHATSAPP_PLUGIN, controller.signal).then((result) => {
        if (cancelled) return;
        if (result.ok) setWhatsapp({ state: 'ready', value: result.value });
        else setWhatsapp({ state: 'error', value: null });
      });

      return () => {
        cancelled = true;
        controller.abort();
      };
    }, []),
  );

  return { projects, whatsapp };
}
