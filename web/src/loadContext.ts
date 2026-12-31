import type { Core } from './core/core';

/** What opening a translation needs from outside. */
export interface LoadContext {
  core: Core;
  /** The bytes of `<version>/EN-US.xml`. Throws an Error with a message for the translator. */
  fetchEnglish: (version: string) => Promise<Uint8Array>;
  /** A saved flag as PNG of the right size. Throws an Error naming the file if it is no picture. */
  readFlag: (name: string, bytes: Uint8Array) => Promise<Uint8Array>;
}
