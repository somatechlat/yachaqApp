import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { bytesToHex, utf8ToBytes } from './encoding';

/**
 * SHA-256 of a UTF-8 string, as lowercase hex. Used for the body hash inside
 * the proof-of-possession string (design doc §4.3) and for the pairing key
 * binding.
 */
export async function sha256Hex(input: string): Promise<string> {
  if (Platform.OS === 'web') {
    const digest = await crypto.subtle.digest('SHA-256', utf8ToBytes(input));
    return bytesToHex(new Uint8Array(digest));
  }
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

/** Cryptographically random bytes (native: Android Keystore-free CSPRNG). */
export async function randomBytes(length: number): Promise<Uint8Array> {
  return Crypto.getRandomBytesAsync(length);
}
