/// <reference types="node" />
// Opens every translation below the folder named by AURORA_OLD_FILES with the real core:
// AURORA_OLD_FILES=<folder> npx vitest run tests/local
// The files are only read, and the test is skipped when the variable is not set.
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { expect, test } from 'vitest';
import { initSync, listOpen, openFile, readStrings } from '../../src/core/pkg/aurora_lang_wasm';

const folder = process.env.AURORA_OLD_FILES ?? '';
const OPENABLE = ['.xzp', '.xus', '.xml', '.zip'];

test.skipIf(folder === '')('every old translation opens', async () => {
  const wasm = new URL('../../src/core/pkg/aurora_lang_wasm_bg.wasm', import.meta.url);
  initSync({ module: await readFile(wasm) });
  const english = async (version: string) => {
    const url = new URL(`../../../translations/${version}/EN-US.xml`, import.meta.url);
    return readStrings('EN-US.xml', await readFile(url));
  };
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && OPENABLE.includes(extname(entry.name).toLowerCase()))
    .map((entry) => join(entry.parentPath, entry.name));
  const failures: string[] = [];
  let opened = 0;
  for (const [index, path] of files.entries()) {
    const name = relative(folder, path);
    console.log(`File ${index + 1}/${files.length}: ${name}`);
    const data = await readFile(path);
    try {
      for (const [number, item] of listOpen(name, data).entries()) {
        const version = item.version ?? '0.7';
        openFile(name, data, number, version, await english(version));
        opened += 1;
      }
    } catch (error) {
      failures.push(`${name}: ${String(error)}`);
    }
  }
  console.log(`${opened} translations opened from ${files.length} files.`);
  expect(failures).toEqual([]);
});
