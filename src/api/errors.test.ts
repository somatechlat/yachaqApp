/**
 * Unit tests for API failure handling — the §8 invariant: the raw server
 * detail is kept for the log (`describeApiFailure`) and NEVER shown raw in the
 * UI (`localizeApiFailure` maps the `code` to a calm localized sentence).
 */

import { describe, expect, it } from '@jest/globals';

import {
  apiFailure,
  describeApiFailure,
  failureFromPayload,
  KNOWN_API_ERROR_CODES,
  localizeApiFailure,
} from './errors';
import { es, en, messageKeyForApiCode } from '@/i18n/messages';

const RAW_DETAIL = 'ECONNREFUSED 10.0.3.7:8080 at TCPConnectWrap.afterConnect';

describe('localizeApiFailure', () => {
  it('returns a calm localized sentence in both locales', () => {
    for (const code of KNOWN_API_ERROR_CODES) {
      const failure = apiFailure(code, RAW_DETAIL, 500);
      for (const locale of ['es', 'en'] as const) {
        const text = localizeApiFailure(failure, locale);
        expect(typeof text).toBe('string');
        expect(text.length).toBeGreaterThan(0);
      }
    }
  });

  it('never leaks the raw detail or code into the UI text', () => {
    const failure = apiFailure('network_error', RAW_DETAIL, 502);
    for (const locale of ['es', 'en'] as const) {
      const text = localizeApiFailure(failure, locale);
      expect(text).not.toContain(RAW_DETAIL);
      expect(text).not.toContain('ECONNREFUSED');
      expect(text).not.toContain('network_error');
      expect(text).not.toContain('502');
    }
  });

  it('localizes unknown codes through the honest fallback', () => {
    const failure = apiFailure('something_new', RAW_DETAIL, 418);
    const text = localizeApiFailure(failure, 'es');
    expect(text).toBe(es['error.unknown']);
    expect(text).not.toContain(RAW_DETAIL);
  });
});

describe('messageKeyForApiCode coverage', () => {
  it('every known code resolves to a message that exists in both locales', () => {
    for (const code of KNOWN_API_ERROR_CODES) {
      const key = messageKeyForApiCode(code);
      expect(es[key]).toBeTruthy();
      expect(en[key]).toBeTruthy();
    }
  });

  it('the fallback key exists in both locales', () => {
    expect(es['error.unknown']).toBeTruthy();
    expect(en['error.unknown']).toBeTruthy();
  });
});

describe('failureFromPayload', () => {
  it('extracts the real { ok: false, error: { code, message } } envelope', () => {
    const failure = failureFromPayload(
      { ok: false, error: { code: 'pair_expired', message: 'pair token expired' } },
      401,
    );
    expect(failure).toEqual({
      code: 'pair_expired',
      message: 'pair token expired',
      status: 401,
    });
  });

  it('does not read an error out of a non-failure envelope', () => {
    // `{ ok: true, error: … }` is not the failure envelope — no failure.
    expect(
      failureFromPayload({ ok: true, error: { code: 'pair_expired', message: 'x' } }, 200),
    ).toBeNull();
  });

  it('keeps non-envelope 5xx bodies as bounded log detail', () => {
    const failure = failureFromPayload(null, 503, `  ${RAW_DETAIL}\n\n`);
    expect(failure?.code).toBe('server_error');
    expect(failure?.message).toBe(RAW_DETAIL); // log-only, whitespace-normalized
    expect(failure?.status).toBe(503);
  });

  it('bounds the log detail to 400 characters', () => {
    const failure = failureFromPayload(null, 500, 'x'.repeat(1000));
    expect(failure?.message.length).toBe(400);
  });

  it('maps non-envelope 4xx bodies to bad_request', () => {
    expect(failureFromPayload(null, 404, 'nope')?.code).toBe('bad_request');
  });

  it('returns null when there is no failure', () => {
    expect(failureFromPayload(null, 200, '')).toBeNull();
    expect(failureFromPayload({ ok: true }, 200)).toBeNull();
  });
});

describe('describeApiFailure (log-only line)', () => {
  it('carries the raw detail for the log, including the status', () => {
    const line = describeApiFailure(apiFailure('server_error', RAW_DETAIL, 500));
    expect(line).toContain('server_error');
    expect(line).toContain(RAW_DETAIL);
    expect(line).toContain('HTTP 500');
  });

  it('omits the status when there was none', () => {
    const line = describeApiFailure(apiFailure('network_error', 'offline'));
    expect(line).not.toContain('HTTP');
  });
});
