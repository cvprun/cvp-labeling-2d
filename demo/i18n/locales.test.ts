import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import en from '~/i18n/locales/en.json';
import ko from '~/i18n/locales/ko.json';

/**
 * 데모 앱 문구 가드: 두 언어의 키가 같고, 코드가 쓰는 키가 모두 있고, 쓰이지 않는 키가 없다. 키는 소스의
 * 문자열(`'app.title'`)과 템플릿 문자열의 앞머리(`` `theme.${value}` `` → `theme`)로 찾는다.
 */

const DEMO_DIR = join(__dirname, '..');
const PLURAL = /_(zero|one|two|few|many|other)$/;

function leaves(node: unknown, prefix = ''): string[] {
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) =>
      leaves(value, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
}

function sourceText(dir: string): string {
  let text = '';
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      text += sourceText(full);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name)) {
      text += `${readFileSync(full, 'utf8')}\n`;
    }
  }
  return text;
}

const source = sourceText(DEMO_DIR);
const roots = new Set(Object.keys(ko));
const keyLike = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/;
const literalKeys = new Set(
  [...source.matchAll(/['"`]([A-Za-z0-9_.]+)['"`]/g)]
    .map(m => m[1])
    .filter(key => keyLike.test(key) && roots.has(key.split('.')[0]))
);
const dynamicPrefixes = new Set(
  [...source.matchAll(/`([A-Za-z0-9_.]+)\.?\$\{/g)]
    .map(m => m[1].replace(/\.$/, ''))
    .filter(prefix => roots.has(prefix.split('.')[0]))
);

function isUsed(key: string): boolean {
  const base = key.replace(PLURAL, '');
  return (
    literalKeys.has(base) ||
    [...dynamicPrefixes].some(
      prefix => base === prefix || base.startsWith(`${prefix}.`)
    )
  );
}

describe('demo locales', () => {
  it('has the same keys in ko and en', () => {
    expect(leaves(en).sort()).toEqual(leaves(ko).sort());
  });

  it('has every key the code uses', () => {
    const known = new Set(leaves(ko).map(key => key.replace(PLURAL, '')));
    expect([...literalKeys].filter(key => !known.has(key))).toEqual([]);
  });

  it('has no unused keys', () => {
    expect(leaves(ko).filter(key => !isUsed(key))).toEqual([]);
  });
});
