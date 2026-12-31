/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { beforeAll, expect, test, vi } from 'vitest';
import { guardCore } from '../src/core/guardCore';
import { PAGE_ERROR } from '../src/pageError';
import type { TrapBuild } from './trapBuild';

const web = fileURLToPath(new URL('../', import.meta.url));
/** A build of the WebAssembly with a function that traps, kept apart from the page's. */
const folder = fileURLToPath(new URL('../.wasm-test/', import.meta.url));
// The first build of this variant compiles everything.
const BUILD_TIMEOUT = 600_000;

let build: TrapBuild;

beforeAll(async () => {
  execFileSync(process.execPath, ['src/core/buildWasm.mjs', '--test-trap', folder], { cwd: web, stdio: 'inherit' });
  build = (await import(/* @vite-ignore */ `${folder}aurora_lang_wasm.js`)) as TrapBuild;
  await build.default({ module_or_path: await readFile(`${folder}aurora_lang_wasm_bg.wasm`) });
}, BUILD_TIMEOUT);

test('strings.xml is written by a fresh instance after a real trap', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const bindings = { ...build, check: () => build.trap() };
  const core = guardCore(bindings, build.__wbg_reset_state);
  expect(() => core.check(undefined as never, [], '')).toThrow(PAGE_ERROR);
  expect(build.trapped()).toBe(true);

  expect(core.writeStrings([['A.a', 'one']])).toContain('<data name="A.a">');
  // What the trapped instance held is gone, so this is another one.
  expect(build.trapped()).toBe(false);
});
