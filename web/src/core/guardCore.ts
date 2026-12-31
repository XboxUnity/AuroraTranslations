import { PAGE_ERROR } from '../pageError';
import type { Core } from './core';

const NO_RESTART =
  'Something went wrong in the page itself and it could not be restarted. Copy any text you still need, ' +
  'save details.json and flag.png, and reload.';

/**
 * A panic or too deep recursion stops the WebAssembly with these (InternalError is Firefox's),
 * the core's own errors are plain Errors.
 */
function crashed(error: unknown): boolean {
  return (
    error instanceof WebAssembly.RuntimeError ||
    error instanceof RangeError ||
    (error instanceof Error && error.name === 'InternalError')
  );
}

/**
 * Words a crash of the WebAssembly for the translator, and logs what happened.
 * `restart` replaces the crashed instance with a fresh one before the next call.
 */
export function guardCore(core: Core, restart: () => void): Core {
  let broken = false;
  const freshInstance = () => {
    try {
      restart();
    } catch (error) {
      console.error(NO_RESTART, error);
      throw new Error(NO_RESTART, { cause: error });
    }
    broken = false;
  };
  const guard = <Arguments extends unknown[], Result>(call: (...values: Arguments) => Result) => {
    return (...values: Arguments): Result => {
      if (broken) {
        freshInstance();
      }
      try {
        return call(...values);
      } catch (error) {
        if (!crashed(error)) {
          throw error;
        }
        broken = true;
        console.error(PAGE_ERROR, error);
        throw new Error(PAGE_ERROR, { cause: error });
      }
    };
  };
  return {
    packDetails: guard(core.packDetails),
    openPack: guard(core.openPack),
    readStrings: guard(core.readStrings),
    writeStrings: guard(core.writeStrings),
    check: guard(core.check),
    checkPack: guard(core.checkPack),
    listOpen: guard(core.listOpen),
    openFile: guard(core.openFile),
    pickFlag: guard(core.pickFlag),
    isUsableFlag: guard(core.isUsableFlag),
    packExtension: guard(core.packExtension),
    buildTable: guard(core.buildTable),
    tableFileName: guard(core.tableFileName),
    upgrade: guard(core.upgrade),
    typedForm: guard(core.typedForm),
    textStates: guard(core.textStates),
    buildPack: guard(core.buildPack),
    writeSourceZip: guard(core.writeSourceZip),
    readSourceZip: guard(core.readSourceZip),
    shareText: guard(core.shareText),
  };
}
