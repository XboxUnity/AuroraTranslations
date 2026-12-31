/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { beforeAll, expect, test } from 'vitest';
import type { Core } from '../src/core/core';
import type { Source } from '../src/core/source';
import { loadCore } from '../src/core/loadCore';
import { fakeCore } from './fakeCore';

const WASM = new URL('../src/core/pkg/aurora_lang_wasm_bg.wasm', import.meta.url);
const TRANSLATION = new URL('../../translations/0.7/sv-SE_Sopor/', import.meta.url);

let core: Core;
let english: [string, string][];
let source: Source;

beforeAll(async () => {
  core = await loadCore(await readFile(WASM));
  english = core.readStrings('EN-US.xml', await readFile(new URL('../EN-US.xml', TRANSLATION)));
  source = {
    details: JSON.parse(await readFile(new URL('details.json', TRANSLATION), 'utf8')),
    strings: core.readStrings('strings.xml', await readFile(new URL('strings.xml', TRANSLATION))),
    flag: new Uint8Array(await readFile(new URL('flag.png', TRANSLATION))),
  };
});

test('builds a pack that opens again with the same texts and flag', () => {
  const pack = core.buildPack(source);
  expect(core.packDetails('a.xzp', pack).code).toBe(source.details.code);
  const opened = core.openPack('a.xzp', pack, english);
  expect(opened.flag).toBeInstanceOf(Uint8Array);
  expect(opened.flag).toEqual(source.flag);
  expect(new Map(opened.strings)).toEqual(new Map(source.strings));
  expect(core.buildPack(opened)).toEqual(pack);
});

test('gives a problem without a text as null', () => {
  const problems = core.check({ ...source, flag: new Uint8Array() }, english, 'sv-SE_Sopor');
  expect(problems).toContainEqual({ severity: 'error', message: expect.stringContaining('flag.png'), text: null });
});

test('writes texts that read back the same', () => {
  const written = core.writeStrings(source.strings);
  expect(core.readStrings('strings.xml', new TextEncoder().encode(written))).toEqual(source.strings);
});

test('makes the text for sharing', () => {
  expect(core.shareText(source, english, 'sv-SE_Sopor')).toContain('-----BEGIN AURORA TRANSLATION ');
  expect(fakeCore.shareText(source, english, 'sv-SE_Sopor')).toContain('-----BEGIN AURORA TRANSLATION ');
});

test("errors are Errors with the core's message", () => {
  expect(() => core.openPack('a.xzp', new Uint8Array([1]), english)).toThrow(
    'a.xzp: this is not a language pack or it is damaged',
  );
  expect(() => core.shareText(source, english, 'no/slash')).toThrow(Error);
});
