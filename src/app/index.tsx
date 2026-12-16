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
  return <Redirect href={status === 'paired' ? '/chat' : '/pair/welcome'} />;
}
