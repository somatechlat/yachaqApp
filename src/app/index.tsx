import { Redirect } from 'expo-router';

import { useSessionStore } from '@/state/session-store';

/**
 * Entry gate: a paired device goes straight to the live session, anything else
 * starts the pairing stack (design doc §7, slice 1).
 */
export default function Index() {
  const status = useSessionStore((state) => state.status);

  if (status === 'unknown') {
    // Hydrating the stored session — the navigator stays off-screen one frame.
    return null;
  }
  if (status === 'paired') return <Redirect href="/home" />;
  // 'locked' = paired but the unlock prompt was refused → show the unlock screen
  // (never a misleading "not paired" pairing flow).
  if (status === 'locked') return <Redirect href="/lock" />;
  return <Redirect href="/pair/welcome" />;
}
