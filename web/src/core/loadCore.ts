import type { Core } from './core';
import { guardCore } from './guardCore';
import init, {
  __wbg_reset_state,
  buildPack,
  buildTable,
  check,
  checkPack,
  isUsableFlag,
  listOpen,
  openFile,
  openPack,
  packDetails,
  packExtension,
  pickFlag,
  readSourceZip,
  readStrings,
  shareText,
  tableFileName,
  textStates,
  typedForm,
  upgrade,
  writeSourceZip,
  writeStrings,
} from './pkg/aurora_lang_wasm';

const bindings: Core = {
  packDetails,
  openPack,
  readStrings,
  writeStrings,
  check,
  checkPack,
  listOpen,
  openFile,
  pickFlag,
  isUsableFlag,
  packExtension,
  buildTable,
  tableFileName,
  upgrade,
  typedForm,
  textStates,
  buildPack,
  writeSourceZip,
  readSourceZip,
  shareText,
};

/**
 * Downloads and starts the WebAssembly built from tool/wasm. Tests outside a
 * browser give its bytes as `wasm`.
 */
export async function loadCore(wasm?: BufferSource): Promise<Core> {
  if (wasm === undefined) {
    await init();
  } else {
    await init({ module_or_path: wasm });
  }
  return guardCore(bindings, __wbg_reset_state);
}
