import type { Core } from '../core/core';
import type { Source } from '../core/source';
import type { Upgraded } from '../core/upgraded';
import type { PageDocument } from '../pageDocument';
import type { PublishedOrigin } from '../published/publishedOrigin';
import type { UpgradeResult } from './upgradeResult';

/** The finished marks of `existing`, with those of the texts that the upgrade filled in. */
function finishedAfter(existing: PageDocument, filled: [string, string][], marks: string[]): string[] | undefined {
  if (existing.finished === undefined) {
    return undefined;
  }
  const before = new Map(existing.source.strings);
  const english = new Map(existing.english);
  const added = filled
    .filter(([name, text]) => before.get(name) !== text && english.get(name) !== text)
    .map(([name]) => name);
  return [...new Set([...existing.finished, ...added, ...marks])];
}

/** The new names of the texts that `old` has written but not marked finished under any of their names. */
function draftsOf(old: PageDocument, takenFrom: Upgraded['takenFrom']): Set<string> {
  const { finished } = old;
  if (finished === undefined) {
    return new Set();
  }
  const marked = new Set(finished);
  return new Set(takenFrom.filter(([, from]) => !from.some((name) => marked.has(name))).map(([name]) => name));
}

/** Whose translation the upgraded one continues. What its pack held says nothing about the new version. */
function continuedOrigin({ published }: PageDocument): PublishedOrigin | undefined {
  if (published === undefined) {
    return undefined;
  }
  const { folder, translator, code, credit } = published;
  const origin: PublishedOrigin = { folder, translator, code };
  if (credit !== undefined) {
    origin.credit = credit;
  }
  return origin;
}

/** The marks of a new copy, or undefined when the texts say them: what was a draft stays one. */
function copiedMarks(drafts: Set<string>, english: [string, string][], source: Source): string[] | undefined {
  if (drafts.size === 0) {
    return undefined;
  }
  const wording = new Map(english);
  const marks = new Set(source.details.sameAsEnglish);
  return source.strings
    .filter(([name, text]) => (wording.get(name) !== text || marks.has(name)) && !drafts.has(name))
    .map(([name]) => name);
}

/**
 * The translation that upgrading `old` makes. `existing` is the one for the new version whose
 * missing texts are filled in, without which it is a new copy. Neither is changed.
 */
export function upgradedDocument(
  core: Core,
  old: PageDocument,
  english: [string, string][],
  version: string,
  existing: PageDocument | undefined,
): UpgradeResult {
  const made = core.upgrade(old.source, old.english, english, version, existing?.source);
  const { source, summary, suggestions, leftOut, takenFrom } = made;
  const drafts = draftsOf(old, takenFrom);
  const origin = continuedOrigin(old);
  const parts = { english, source, suggestions, upgraded: true };
  if (existing === undefined) {
    const copy: PageDocument = { fileName: `${old.fileName}, upgraded to ${version}`, ...parts };
    const marks = copiedMarks(drafts, english, source);
    if (marks !== undefined) {
      copy.finished = marks;
    }
    if (origin !== undefined) {
      copy.published = origin;
    }
    return { summary, leftOut, document: copy };
  }
  const document: PageDocument = { ...existing, ...parts };
  delete document.opened;
  // What was filled in is not saved as files.
  if (existing.kept !== undefined) {
    document.kept = { ...existing.kept, unsaved: true };
  }
  // What an earlier upgrade offered stays, unless this one offers something for the same text.
  const offered = new Set(suggestions.map(({ name }) => name));
  document.suggestions = [
    ...suggestions,
    ...(existing.suggestions ?? []).filter(({ name }) => !offered.has(name)),
  ];
  if (document.published === undefined && origin !== undefined) {
    document.published = origin;
  }
  const { credit } = old.source.details;
  if (summary.carried > 0 && credit !== undefined && source.details.credit === undefined) {
    document.source = { ...source, details: { ...source.details, credit } };
  }
  const filled = source.strings.filter(([name]) => !drafts.has(name));
  const finished = finishedAfter(existing, filled, source.details.sameAsEnglish ?? []);
  if (finished !== undefined) {
    document.finished = finished;
  }
  return { summary, leftOut, document };
}
