import type { Core } from '../src/core/core';

/** What the test build of tool/wasm exports, see buildWasm.mjs. */
export interface TrapBuild extends Core {
  default(input: { module_or_path: BufferSource }): Promise<unknown>;
  /** Panics. */
  trap(): never;
  /** True in an instance in which `trap` was called. */
  trapped(): boolean;
  __wbg_reset_state(): void;
}
