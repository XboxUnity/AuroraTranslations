// Builds tool/wasm into web/src/core/pkg. Vite runs this whenever it starts, so that the
// WebAssembly is never older than its sources; cargo compiles only what has changed.
// `--test-trap <folder>` makes the variant with a function that crashes, for the tests.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TARGET = 'wasm32-unknown-unknown';
const PROFILE = 'wasm';
const CRATE = 'aurora-lang-wasm';
const WASM_FILE = 'aurora_lang_wasm.wasm';
const STEPS = 3;
const MS_PER_SECOND = 1000;

const tool = fileURLToPath(new URL('../../../tool/', import.meta.url));
const [option, testFolder] = process.argv.slice(2);
const testTrap = option === '--test-trap';
let out = fileURLToPath(new URL('./pkg/', import.meta.url));
if (testTrap) {
  out = testFolder;
}
const started = Date.now();

function step(number, message) {
  const seconds = ((Date.now() - started) / MS_PER_SECOND).toFixed(1);
  console.log(`Step ${number}/${STEPS}: ${message} (${seconds} s)`);
}

function fail(message) {
  console.error(`\nThe WebAssembly cannot be built. ${message}`);
  process.exit(1);
}

/** Runs a program. `missing` tells what to do when it is not installed. */
function run(program, args, missing, capture = 'inherit') {
  const result = spawnSync(program, args, { cwd: tool, stdio: ['ignore', capture, 'inherit'], encoding: 'utf8' });
  if (result.error !== undefined) {
    if (result.error.code === 'ENOENT') {
      fail(missing);
    }
    fail(`${program} could not be started: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`${program} failed, see its messages above.`);
  }
  return result.stdout;
}

const NO_RUST = 'Rust is not installed, install it from https://rustup.rs';

step(1, 'checking the tools');
const lock = readFileSync(join(tool, 'Cargo.lock'), 'utf8');
const version = /name = "wasm-bindgen"\r?\nversion = "([^"]+)"/.exec(lock)?.[1];
if (version === undefined) {
  fail('tool/Cargo.lock does not name a wasm-bindgen version.');
}
const install = `cargo install --locked --version ${version} wasm-bindgen-cli`;
const libraries = run('rustc', ['--print', 'target-libdir', '--target', TARGET], NO_RUST, 'pipe').trim();
if (!existsSync(libraries)) {
  fail(`The ${TARGET} target is missing. Run:\n  rustup target add ${TARGET}`);
}
const found = run('wasm-bindgen', ['--version'], `wasm-bindgen is missing. Run:\n  ${install}`, 'pipe').trim();
if (found !== `wasm-bindgen ${version}`) {
  fail(`Version ${version} of wasm-bindgen is needed, but this is "${found}". Run:\n  ${install}`);
}

step(2, 'compiling');
const metadata = run('cargo', ['metadata', '--locked', '--no-deps', '--format-version', '1'], NO_RUST, 'pipe');
let target = JSON.parse(metadata).target_directory;
const build = ['build', '--locked', '--profile', PROFILE, '--target', TARGET, '-p', CRATE];
if (testTrap) {
  // Its own folder, so that the two variants do not replace each other.
  target = join(target, 'test-trap');
  build.push('--features', 'test-trap');
}
run('cargo', [...build, '--target-dir', target], NO_RUST);

step(3, `writing ${out}`);
const staging = join(target, TARGET, PROFILE, 'bindings');
const options = ['--target', 'web', '--remove-name-section', '--remove-producers-section'];
// Gives `__wbg_reset_state`, which replaces a crashed instance with a fresh one.
options.push('--experimental-reset-state-function');
run(
  'wasm-bindgen',
  [...options, '--out-dir', staging, join(target, TARGET, PROFILE, WASM_FILE)],
  `wasm-bindgen is missing. Run:\n  ${install}`,
);
// Only changed files are written, so that a running development server is not disturbed.
mkdirSync(out, { recursive: true });
for (const name of readdirSync(staging)) {
  const made = join(staging, name);
  const kept = join(out, name);
  if (!existsSync(kept) || !readFileSync(kept).equals(readFileSync(made))) {
    copyFileSync(made, kept);
  }
}
console.log(`The WebAssembly is ready (${((Date.now() - started) / MS_PER_SECOND).toFixed(1)} s).`);
