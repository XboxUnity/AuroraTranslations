import type { Details } from './details';
import type { FlagCandidate } from './flagCandidate';
import type { OpenItem } from './openItem';
import type { Opened } from './opened';
import type { Problem } from './problem';
import type { Source } from './source';
import type { SourceZipFiles } from './sourceZipFiles';
import type { TextState } from './textState';
import type { Upgraded } from './upgraded';

/**
 * What the page uses from tool/wasm. Every function throws an Error whose
 * message can be shown to the translator as it is.
 */
export interface Core {
  /** Reads only a pack's details, to learn which English texts it needs. */
  packDetails(file: string, xzp: Uint8Array): Details;
  /** `english` is needed for 0.6 packs, which store their main texts without names. */
  openPack(file: string, xzp: Uint8Array, english: [string, string][] | null): Source;
  readStrings(file: string, xml: Uint8Array): [string, string][];
  writeStrings(strings: [string, string][]): string;
  /** What stands in the way of sharing the translation. */
  check(source: Source, english: [string, string][], folder: string): Problem[];
  /** What stands in the way of a pack for one's own console: what only the list needs warns. */
  checkPack(source: Source, english: [string, string][], folder: string): Problem[];
  /** The translations in a file of any kind that can be opened. */
  listOpen(file: string, data: Uint8Array): OpenItem[];
  /** Opens the translation number `index` of `listOpen`, as one for Aurora `version`. */
  openFile(file: string, data: Uint8Array, index: number, version: string, english: [string, string][]): Opened;
  /** Which of `candidates` has the flag that fits `code` in `version` best. */
  pickFlag(code: string, version: string, candidates: FlagCandidate[]): number | undefined;
  /** Whether the data is a picture that can be the flag. */
  isUsableFlag(data: Uint8Array): boolean;
  /** How the file of `buildPack` ends: `.xzp`, or `.zip` for Aurora 0.1 and 0.2. */
  packExtension(version: string): string;
  /** The plain text file that Aurora 0.1 and 0.2 load. */
  buildTable(source: Source): Uint8Array;
  tableFileName(code: string, version: string): string;
  /** Brings `old` to a newer version. The texts of `existing`, for that version, are never replaced. */
  upgrade(
    old: Source,
    oldEnglish: [string, string][],
    newEnglish: [string, string][],
    newVersion: string,
    existing: Source | undefined,
  ): Upgraded;
  /** The typed `text` of `name` with its placeholders written the way `english` has them. */
  typedForm(name: string, text: string, english: string): string;
  /**
   * Where each text of `english` stands. `marked` are the texts marked as finished, and `usual`
   * those that are usually left as the English.
   */
  textStates(
    english: [string, string][],
    strings: [string, string][],
    marked: string[],
    usual: string[],
  ): TextState[];
  buildPack(source: Source): Uint8Array;
  /** The zip file of the three source files. An empty `flag` is left out of it. */
  writeSourceZip(strings: string, details: string, flag: Uint8Array): Uint8Array;
  readSourceZip(file: string, zip: Uint8Array): SourceZipFiles;
  /** The translation as text to paste into a GitHub issue. */
  shareText(source: Source, english: [string, string][], folder: string): string;
}
