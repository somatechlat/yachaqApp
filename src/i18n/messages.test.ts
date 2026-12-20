/**
 * i18n + brand regression suite.
 *
 * Guards the three non-negotiables: every UI string lives in `messages.ts`
 * with ES+EN twins, every key referenced in `src/` resolves, and the retired
 * brand name never comes back anywhere in the code.
 */

import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { describe, expect, it } from '@jest/globals';

import { en, es, homeGreetingKey, type MessageKey } from './messages';

const SRC = join(__dirname, '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const sourceFiles = walk(SRC);

function source(file: string): string {
  return readFileSync(file, 'utf8');
}

describe('messages.ts ES + EN twins', () => {
  it('have identical key sets', () => {
    const esKeys = Object.keys(es).sort();
    const enKeys = Object.keys(en).sort();
    expect(enKeys).toEqual(esKeys);
  });

  it('have no empty values', () => {
    for (const value of Object.values(es)) {
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
    for (const value of Object.values(en)) {
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('homeGreetingKey follows the device clock', () => {
  it('maps each hour to the matching greeting key', () => {
    const at = (hour: number) => homeGreetingKey(new Date(2026, 0, 1, hour));
    expect(at(0)).toBe('home.greeting.evening');
    expect(at(5)).toBe('home.greeting.morning');
    expect(at(11)).toBe('home.greeting.morning');
    expect(at(12)).toBe('home.greeting.afternoon');
    expect(at(18)).toBe('home.greeting.afternoon');
    expect(at(19)).toBe('home.greeting.evening');
    expect(at(23)).toBe('home.greeting.evening');
  });

  it('returns keys that exist as ES + EN twins', () => {
    for (const hour of [3, 12, 22]) {
      const key = homeGreetingKey(new Date(2026, 0, 1, hour));
      expect(es[key].trim().length).toBeGreaterThan(0);
      expect(en[key].trim().length).toBeGreaterThan(0);
    }
  });
});

describe('every referenced message key resolves', () => {
  it('finds t()/translate() keys in src and resolves them all', () => {
    const referenced = new Set<string>();
    for (const file of sourceFiles) {
      const text = source(file);
      for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) referenced.add(match[1]);
      for (const match of text.matchAll(/translate\([^,]+,\s*'([^']+)'/g)) {
        referenced.add(match[1]);
      }
      for (const match of text.matchAll(/messageKeyForApiCode\(\s*'([^']+)'/g)) {
        referenced.add(match[1]);
      }
    }
    // Sanity: the scan must actually be finding keys, or it proves nothing.
    expect(referenced.size).toBeGreaterThan(100);

    const unresolved = [...referenced].filter((key) => es[key as MessageKey] === undefined);
    expect(unresolved).toEqual([]);
  });
});

describe('brand is Yachaq only', () => {
  it('the retired name appears nowhere in src', () => {
    // The pattern is assembled from fragments so this test file itself never
    // contains the retired word and cannot self-match.
    const retired = new RegExp(['ama', 'uta'].join(''), 'i');
    const offenders = sourceFiles.filter((file) => retired.test(source(file)));
    expect(offenders).toEqual([]);
  });

  it('the banned political wording appears nowhere in src', () => {
    // Banned: a political term in Ecuador (see brand rules). Use "Asistente" /
    // "Agente de IA" (ES) or "Assistant" / "AI Agent" (EN). Patterns assembled
    // from fragments so this test file cannot self-match.
    const banned = [
      new RegExp(['compa', 'ñero'].join(''), 'i'),
      new RegExp(['compa', 'nion'].join(''), 'i'),
    ];
    for (const pattern of banned) {
      const offenders = sourceFiles.filter((file) => pattern.test(source(file)));
      expect(offenders).toEqual([]);
    }
  });
});
