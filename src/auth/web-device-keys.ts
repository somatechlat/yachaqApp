import { rawP256SignatureToDer } from './der';
import { bytesToBase64Url, utf8ToBytes } from './encoding';
import type { DevicePublicKeyJwk } from '../../modules/yachaq-device-keys';

/**
 * Web / desktop-shell key path (design doc §2: the Tauri shell runs the Expo
 * web target). Uses the platform WebCrypto implementation:
 *
 * - `generateKey(..., extractable: false, ...)` produces a keypair whose
 *   **private key is non-extractable**: `exportKey` throws `InvalidAccessException`
 *   (verified behaviour in Chromium/Firefox/Safari; the same semantics the
 *   browsers enforce). The key handle is persisted in IndexedDB, which keeps
 *   it non-extractable across reloads.
 * - `sign` returns the raw IEEE P1363 `r||s` form, converted here to the DER
 *   `ECDSA-Sig-Value` used on the wire.
 *
 * Honest limits of this platform (documented in README.md): browsers provide no
 * per-operation user-authentication hook for WebCrypto keys, so
 * `userAuthRequired` is false here — the mobile apps use the Secure Enclave /
 * Android Keystore paths, which do enforce it.
 */

const DB_NAME = 'yachaq-device-keys';
const STORE = 'keys';

export interface WebDeviceKeyInfo {
  backend: 'webcrypto';
  hardwareBacked: false;
  strongBox: false;
  userAuthRequired: false;
}

interface StoredDeviceKey {
  keyTag: string;
  keyPair: CryptoKeyPair;
  publicKey: DevicePublicKeyJwk;
  createdAt: number;
}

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

export async function webGenerateDeviceKey(
  keyTag: string,
): Promise<{ publicKey: DevicePublicKeyJwk; info: WebDeviceKeyInfo }> {
  const subtle = requireSubtle();
  const keyPair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ]);
  const jwk = await subtle.exportKey('jwk', keyPair.publicKey);
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.x !== 'string' || typeof jwk.y !== 'string') {
    throw new Error('Unexpected public key format from WebCrypto');
  }
  const publicKey: DevicePublicKeyJwk = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };

  const record: StoredDeviceKey = { keyTag, keyPair, publicKey, createdAt: Date.now() };
  await withStore<IDBValidKey>('readwrite', (store) => store.put(record, keyTag));

  return {
    publicKey,
    info: { backend: 'webcrypto', hardwareBacked: false, strongBox: false, userAuthRequired: false },
  };
}

export async function webSignWithDeviceKey(keyTag: string, message: string): Promise<string> {
  const record = await loadRecord(keyTag);
  if (record === null) {
    throw new Error(`No device key for tag '${keyTag}'`);
  }
  const subtle = requireSubtle();
  const raw = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, record.keyPair.privateKey, utf8ToBytes(message));
  const der = rawP256SignatureToDer(new Uint8Array(raw));
  return bytesToBase64Url(der);
}

export async function webHasDeviceKey(keyTag: string): Promise<boolean> {
  return (await loadRecord(keyTag)) !== null;
}

export async function webDeleteDeviceKey(keyTag: string): Promise<void> {
  await withStore<undefined>('readwrite', (store) => store.delete(keyTag));
}

export async function webGetDeviceKeyInfo(keyTag: string): Promise<WebDeviceKeyInfo | null> {
  const record = await loadRecord(keyTag);
  if (record === null) return null;
  return { backend: 'webcrypto', hardwareBacked: false, strongBox: false, userAuthRequired: false };
}

async function loadRecord(keyTag: string): Promise<StoredDeviceKey | null> {
  const record = await withStore<StoredDeviceKey | undefined>('readonly', (store) => store.get(keyTag));
  return record ?? null;
}

function requireSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (subtle === undefined) {
    throw new Error('WebCrypto is unavailable in this runtime');
  }
  return subtle;
}
