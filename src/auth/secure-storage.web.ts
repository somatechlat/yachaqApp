/**
 * Web storage backend for the same `SecureItem` contract as `secure-storage.ts`.
 *
 * `expo-secure-store` has no web implementation, and the desktop shell (Tauri,
 * design doc §2) runs the Expo web target. Values are kept in IndexedDB, which
 * is origin-scoped to the app (inside the Tauri shell: the app's own WebView
 * profile). This is storage-level protection, not OS-secret protection — the
 * hardware-backed paths are the Android Keystore / iOS Secure Enclave used on
 * mobile. Documented in README.md.
 */

export interface SecureItemOptions {
  requireAuthentication?: boolean;
  authenticationPrompt?: string;
}

const DB_NAME = 'yachaq-secure';
const STORE = 'kv';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
  });
}

function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = run(tx.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
        tx.oncomplete = () => db.close();
      }),
  );
}

export async function getSecureItem(key: string): Promise<string | null> {
  const value = await withStore<string | undefined>('readonly', (store) => store.get(key));
  return value ?? null;
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  await withStore<IDBValidKey>('readwrite', (store) => store.put(value, key));
}

export async function deleteSecureItem(key: string): Promise<void> {
  await withStore<undefined>('readwrite', (store) => store.delete(key));
}
