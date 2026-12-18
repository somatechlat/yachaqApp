/**
 * Unit tests for the real `_whisper_stt` / `_kokoro_tts` wire contract.
 *
 * These run the exact runtime validators the app sends through — a contract
 * change must fail here loudly instead of rendering invented text or audio.
 */

import { describe, expect, it } from '@jest/globals';

import {
  parseSynthesizeResult,
  parseTranscribeResult,
  whisperLanguageHint,
} from './voice';

describe('whisperLanguageHint', () => {
  it('maps the Spanish locale to Spanish', () => {
    expect(whisperLanguageHint('es')).toBe('es');
    expect(whisperLanguageHint('es-EC')).toBe('es');
    expect(whisperLanguageHint('ES')).toBe('es');
  });

  it('maps the English locale to English', () => {
    expect(whisperLanguageHint('en')).toBe('en');
    expect(whisperLanguageHint('en-US')).toBe('en');
  });

  it('passes other locales through (the agent validates them)', () => {
    expect(whisperLanguageHint('fr')).toBe('fr');
    expect(whisperLanguageHint('pt-BR')).toBe('pt');
  });

  it('falls back to auto when the locale is empty', () => {
    expect(whisperLanguageHint('')).toBe('auto');
    expect(whisperLanguageHint('  ')).toBe('auto');
    expect(whisperLanguageHint('-')).toBe('auto');
  });
});

describe('parseTranscribeResult', () => {
  it('accepts a real successful transcription', () => {
    expect(
      parseTranscribeResult({ success: true, text: 'Hola', language: 'es' }),
    ).toEqual({ success: true, text: 'Hola', language: 'es', error: null });
  });

  it('accepts a real plugin-level failure verbatim (never hidden)', () => {
    expect(
      parseTranscribeResult({
        success: false,
        text: '',
        language: '',
        error: 'model load failed',
      }),
    ).toEqual({
      success: false,
      text: '',
      language: '',
      error: 'model load failed',
    });
  });

  it('normalizes missing optional strings to empty', () => {
    expect(parseTranscribeResult({ success: true })).toEqual({
      success: true,
      text: '',
      language: '',
      error: null,
    });
  });

  it('rejects shapes that are not the contract', () => {
    expect(parseTranscribeResult(null)).toBeNull();
    expect(parseTranscribeResult('text')).toBeNull();
    expect(parseTranscribeResult({ text: 'Hola' })).toBeNull();
    expect(parseTranscribeResult({ success: 'yes' })).toBeNull();
    expect(parseTranscribeResult({ success: 1 })).toBeNull();
  });

  it('treats an empty error string as no error', () => {
    expect(parseTranscribeResult({ success: false, error: '' })?.error).toBeNull();
  });
});

describe('parseSynthesizeResult', () => {
  it('accepts real synthesized audio', () => {
    expect(
      parseSynthesizeResult({
        success: true,
        audio: 'AAAA',
        mime_type: 'audio/wav',
      }),
    ).toEqual({
      success: true,
      audioBase64: 'AAAA',
      mimeType: 'audio/wav',
      error: null,
    });
  });

  it('accepts a real synthesis failure verbatim (never hidden)', () => {
    expect(
      parseSynthesizeResult({ success: false, audio: '', error: 'voice missing' }),
    ).toEqual({
      success: false,
      audioBase64: '',
      mimeType: '',
      error: 'voice missing',
    });
  });

  it('rejects shapes that are not the contract', () => {
    expect(parseSynthesizeResult(undefined)).toBeNull();
    expect(parseSynthesizeResult({ audio: 'AAAA' })).toBeNull();
    expect(parseSynthesizeResult({ success: 'true' })).toBeNull();
  });
});
