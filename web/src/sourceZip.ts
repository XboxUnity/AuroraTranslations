import type { Core } from './core/core';
import type { Source } from './core/source';
import { detailsJson } from './detailsJson';

/** The zip file of a translation's source files. */
export function sourceZip(core: Core, source: Source): Uint8Array {
  return core.writeSourceZip(core.writeStrings(source.strings), detailsJson(source.details), source.flag);
}
