import type { CountedNames } from './countedNames';
import { CREDIT_TEXT } from './creditTextName';
import type { EditorRow } from './editorRow';
import type { EditorView } from './editorView';
import type { EnglishChange } from './englishChange';
import type { Texts } from './texts';

const SECTION_SEPARATOR = '.';

/** A translation being edited next to its English. */
export class EditorModel {
  private readonly collator = new Intl.Collator();
  /** In English file order, followed by the texts without English. */
  private entries: Map<string, EditorRow>;
  private readonly countedNames: CountedNames;

  /**
   * Without `finished`, a text is finished when it differs from the English.
   * With it, only the listed names are finished. `sameAsEnglish` are finished too when they are
   * the English and there is no `finished`.
   */
  constructor(options: {
    countedNames: CountedNames;
    english: Texts;
    texts: Texts;
    finished?: string[];
    sameAsEnglish?: string[];
  }) {
    this.countedNames = options.countedNames;
    const counted = this.countedNames(options.english);
    const marked = new Set(options.sameAsEnglish);
    const english = toMap(options.english, 'The English file');
    const texts = toMap(options.texts, 'The translation');
    let saved: Set<string> | null = null;
    if (options.finished !== undefined) {
      saved = new Set(options.finished);
    }

    this.entries = new Map();
    const names = new Set([...english.keys(), ...texts.keys()]);
    for (const name of names) {
      const source = english.get(name) ?? null;
      const translated = texts.get(name);
      const text = translated ?? source ?? '';
      let finished: boolean;
      if (saved !== null) {
        finished = saved.has(name);
      } else {
        finished = translated !== undefined && (translated !== source || marked.has(name));
      }
      const isNew = false;
      this.entries.set(name, createRow(name, source, text, finished, isNew, counted));
    }
  }

  /** Section names in file order. */
  sections(): string[] {
    return [...new Set([...this.entries.values()].map((row) => row.section))];
  }

  rows(view: EditorView): EditorRow[] {
    const matches = matcher(view);
    return this.sorted([...this.entries.values()].filter(matches), view).map((row) => ({ ...row }));
  }

  row(name: string): EditorRow {
    return { ...this.entry(name) };
  }

  setText(name: string, text: string): void {
    this.entry(name).text = text;
  }

  finish(names: string[]): void {
    // Looked up first, so an unknown name leaves every row as it was.
    for (const row of names.map((name) => this.entry(name))) {
      row.finished = true;
    }
  }

  unfinish(names: string[]): void {
    for (const row of names.map((name) => this.entry(name))) {
      row.finished = false;
    }
  }

  /**
   * The other unfinished rows that hold the same English, unchanged, as `name` does. None when
   * `name` itself has a translation of its own or no English.
   */
  unchangedSameEnglish(name: string): string[] {
    const source = this.entry(name);
    if (source.english === null || source.english === '' || source.text !== source.english) {
      return [];
    }
    return this.withSameEnglish(source)
      .filter((row) => !row.finished && row.text === row.english)
      .map((row) => row.name);
  }

  /** Puts the English back. A text without English keeps what it has. */
  reset(names: string[]): void {
    for (const row of names.map((name) => this.entry(name))) {
      row.text = row.english ?? row.text;
      row.finished = false;
    }
  }

  /** The next unfinished row after `name` in the view's order, or `null`. */
  next(name: string, view: EditorView): string | null {
    const current = this.entry(name);
    const matches = matcher(view);
    // The current row keeps its place even when it has just left the view.
    const order = this.sorted(
      [...this.entries.values()].filter((row) => row === current || matches(row)),
      view,
    );
    const start = order.indexOf(current);
    const after = [...order.slice(start + 1), ...order.slice(0, start)];
    return after.find((row) => !row.finished)?.name ?? null;
  }

  /** The other rows with exactly the same English. */
  sameEnglish(name: string): string[] {
    return this.withSameEnglish(this.entry(name)).map((row) => row.name);
  }

  /** Why `name` cannot be used to fill other rows, or `null` when it can. */
  fillRefusal(name: string): string | null {
    const source = this.entry(name);
    if (source.text === source.english && !source.finished && !source.nothingToTranslate) {
      return `The text "${name}" is still the English. Translate it, or mark it finished to keep the English, before filling other rows with it.`;
    }
    return null;
  }

  /**
   * The rows that filling from `name` would change, and those of them that hold another translation:
   * a text of their own, or English that is marked finished.
   */
  fillPlan(name: string): { changed: string[]; different: string[] } {
    const source = this.entry(name);
    const changed = this.withSameEnglish(source).filter((row) => row.text !== source.text || !row.finished);
    const different = changed.filter(
      (row) => row.text !== source.text && (row.text !== row.english || row.finished),
    );
    return { changed: changed.map((row) => row.name), different: different.map((row) => row.name) };
  }

  /** Returns how many rows changed. With `keepDifferent`, rows with another translation stay. */
  fillSameEnglish(name: string, options?: { keepDifferent: boolean }): number {
    const refusal = this.fillRefusal(name);
    if (refusal !== null) {
      throw new Error(refusal);
    }
    const source = this.entry(name);
    const plan = this.fillPlan(name);
    const kept = new Set<string>();
    if (options?.keepDifferent === true) {
      for (const different of plan.different) {
        kept.add(different);
      }
    }
    const filled = plan.changed.filter((other) => !kept.has(other)).map((other) => this.entry(other));
    for (const row of filled) {
      row.text = source.text;
      row.finished = true;
    }
    return filled.length;
  }

  /** The rows whose whole text is `text`. */
  textMatches(text: string): string[] {
    return this.withText(text).map((row) => row.name);
  }

  /** The rows whose text holds `part`, which an empty part does not. */
  partMatches(part: string): string[] {
    return this.withPart(part).map((row) => row.name);
  }

  /** Replaces `from` wherever it stands in the texts of `names`. */
  replaceIn(names: string[], from: string, to: string): void {
    for (const row of names.map((name) => this.entry(name))) {
      row.text = row.text.split(from).join(to);
    }
  }

  loadEnglish(english: Texts): EnglishChange {
    const newEnglish = toMap(english, 'The English file');
    const counted = this.countedNames(english);
    const change: EnglishChange = { added: [], dropped: [], changed: [] };
    const entries = new Map<string, EditorRow>();

    for (const [name, source] of newEnglish) {
      const old = this.entries.get(name);
      if (old === undefined || old.english === null) {
        change.added.push(name);
        const finished = false;
        const isNew = true;
        entries.set(name, createRow(name, source, old?.text ?? source, finished, isNew, counted));
      } else if (old.english !== source) {
        change.changed.push(name);
        let text = old.text;
        if (old.text === old.english) {
          text = source;
        }
        const finished = false;
        entries.set(name, createRow(name, source, text, finished, old.isNew, counted));
      } else {
        entries.set(name, old);
      }
    }

    for (const [name, old] of this.entries) {
      if (newEnglish.has(name)) {
        continue;
      }
      if (old.english === null) {
        entries.set(name, old);
      } else {
        change.dropped.push(name);
      }
    }

    this.entries = entries;
    return change;
  }

  toTexts(): Texts {
    return [...this.entries.values()].map((row) => [row.name, row.text]);
  }

  finishedNames(): string[] {
    return [...this.entries.values()].filter((row) => row.finished).map((row) => row.name);
  }

  private entry(name: string): EditorRow {
    const row = this.entries.get(name);
    if (row === undefined) {
      throw new Error(`There is no text named "${name}".`);
    }
    return row;
  }

  /** Bulk changes never touch rows with nothing to translate. */
  private withSameEnglish(source: EditorRow): EditorRow[] {
    if (source.english === null || source.nothingToTranslate) {
      return [];
    }
    return [...this.entries.values()].filter(
      (row) => row !== source && !row.nothingToTranslate && row.english === source.english,
    );
  }

  private withText(text: string): EditorRow[] {
    return [...this.entries.values()].filter((row) => !row.nothingToTranslate && row.text === text);
  }

  private withPart(part: string): EditorRow[] {
    if (part === '') {
      return [];
    }
    return [...this.entries.values()].filter((row) => !row.nothingToTranslate && row.text.includes(part));
  }

  /** `rows` must be in file order, which rows that compare equal keep. */
  private sorted(rows: EditorRow[], view: EditorView): EditorRow[] {
    let direction = 1;
    if (view.descending) {
      direction = -1;
    }
    const sortBy = view.sortBy;
    if (sortBy === 'file') {
      if (view.descending) {
        return rows.reverse();
      }
      return rows;
    }
    return rows.sort((a, b) => {
      const first = a[sortBy];
      const second = b[sortBy];
      // Rows without English stay last in both directions.
      if (first === null || second === null) {
        return Number(first === null) - Number(second === null);
      }
      return direction * this.collator.compare(first, second);
    });
  }
}

function toMap(texts: Texts, what: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const [name, text] of texts) {
    if (map.has(name)) {
      throw new Error(`${what} has the text "${name}" more than once.`);
    }
    map.set(name, text);
  }
  return map;
}

function createRow(
  name: string,
  english: string | null,
  text: string,
  finished: boolean,
  isNew: boolean,
  counted: ReadonlySet<string>,
): EditorRow {
  const [section = name] = name.split(SECTION_SEPARATOR);
  const nothingToTranslate = english !== null && !counted.has(name);
  return { name, section, english, text, finished, nothingToTranslate, isNew };
}

/** Empty in both languages. The credit is not one of them, since it is for the translator to fill in. */
export function isEmptyRow(row: EditorRow): boolean {
  return row.name !== CREDIT_TEXT && (row.english ?? '').trim() === '' && row.text.trim() === '';
}

/** Whether a row belongs in the view. */
function matcher(view: EditorView): (row: EditorRow) => boolean {
  const search = view.search.toLowerCase();
  return (row) => {
    if (row.name === CREDIT_TEXT) {
      // Always listed, though it is empty in English.
    } else if (isEmptyRow(row)) {
      if (!view.showEmpty) {
        return false;
      }
    } else if (row.nothingToTranslate && !view.showHidden) {
      return false;
    }
    if ((view.only !== null && !view.only.has(row.name)) || (view.section !== null && row.section !== view.section)) {
      return false;
    }
    return [row.name, row.english ?? '', row.text].some((value) => value.toLowerCase().includes(search));
  };
}
