import { describe, expect, it } from 'vitest';
import englishXml from '../../../translations/0.7/EN-US.xml?raw';
import { EditorModel } from '../../src/editor/editorModel';
import type { EditorView } from '../../src/editor/editorView';
import type { Texts } from '../../src/editor/texts';
import { countedNames } from '../countedNames';

const english: Texts = [
  ['Menu.Open', 'Open'],
  ['Menu.Close', 'Close'],
  ['Menu.PointSize', '-1.000000'],
  ['Dialog.Open', 'Open'],
  ['Dialog.Title', 'Title (a.*)'],
];

const texts: Texts = [
  ['Extra.Old', 'Gammal'],
  ['Menu.Open', 'Öppna'],
  ['Menu.Close', 'Close'],
  ['Menu.PointSize', '-1.000000'],
  ['Dialog.Title', 'Rubrik'],
];

const everything: EditorView = {
  section: null,
  search: '',
  only: null,
  showHidden: false,
  showEmpty: false,
  sortBy: 'file',
  descending: false,
};

const open = (finished?: string[]) => new EditorModel({ countedNames, english, texts, finished });
const names = (model: EditorModel, view: Partial<EditorView> = {}) =>
  model.rows({ ...everything, ...view }).map((row) => row.name);

describe('opening a translation', () => {
  it('starts changed texts finished and English ones unfinished', () => {
    const model = open();
    expect(model.row('Menu.Open').finished).toBe(true);
    expect(model.row('Menu.Close').finished).toBe(false);
  });

  it('lets a given finished list decide alone', () => {
    const model = open(['Menu.Close']);
    expect(model.row('Menu.Open').finished).toBe(false);
    expect(model.row('Menu.Close').finished).toBe(true);
    expect(model.finishedNames()).toEqual(['Menu.Close']);
  });

  it('starts a missing text as unfinished English', () => {
    expect(open().row('Dialog.Open')).toEqual({
      name: 'Dialog.Open',
      section: 'Dialog',
      english: 'Open',
      text: 'Open',
      finished: false,
      nothingToTranslate: false,
      isNew: false,
    });
  });

  it('keeps texts without English and puts them last', () => {
    const model = open();
    expect(model.row('Extra.Old')).toMatchObject({ english: null, text: 'Gammal' });
    expect(names(model).at(-1)).toBe('Extra.Old');
    expect(model.toTexts().at(-1)).toEqual(['Extra.Old', 'Gammal']);
  });

  it('refuses a text that is listed twice', () => {
    const twice: Texts = [
      ['Menu.Open', 'a'],
      ['Menu.Open', 'b'],
    ];
    expect(() => new EditorModel({ countedNames, english, texts: twice })).toThrow('Menu.Open');
    expect(() => new EditorModel({ countedNames, english: twice, texts: [] })).toThrow('Menu.Open');
  });

  it('does not change the arrays it was given', () => {
    const englishBefore = structuredClone(english);
    const textsBefore = structuredClone(texts);
    const model = open();
    model.setText('Menu.Open', 'x');
    model.loadEnglish([['Menu.Open', 'New']]);
    expect(english).toEqual(englishBefore);
    expect(texts).toEqual(textsBefore);
  });
});

describe('rows with nothing to translate', () => {
  it('are recognised and hidden unless asked for', () => {
    const model = open();
    expect(model.row('Menu.PointSize').nothingToTranslate).toBe(true);
    expect(names(model)).not.toContain('Menu.PointSize');
    expect(names(model, { showHidden: true })).toContain('Menu.PointSize');
  });

  it('leaves the sections in file order', () => {
    expect(open().sections()).toEqual(['Menu', 'Dialog', 'Extra']);
  });

  it('starts an English text finished when the details list it', () => {
    const model = new EditorModel({ countedNames, english, texts, sameAsEnglish: ['Menu.Close', 'Dialog.Open'] });
    expect(model.row('Menu.Close').finished).toBe(true);
    // Not in the translation, so there is nothing to mark.
    expect(model.row('Dialog.Open').finished).toBe(false);
  });

  it('never match bulk changes', () => {
    const model = open();
    expect(model.textMatches('-1.000000')).toEqual([]);
    expect(model.sameEnglish('Menu.PointSize')).toEqual([]);
    expect(model.fillSameEnglish('Menu.PointSize')).toBe(0);
  });
});

describe('empty English', () => {
  const blank = () =>
    new EditorModel({
      countedNames,
      english: [
        ['A.Empty', ''],
        ['A.Space', ' \n\t'],
        ['A.Word', 'Word'],
        ['A.Other', ''],
      ],
      texts: [],
    });

  it('is nothing to translate, so hidden', () => {
    const model = blank();
    expect(model.row('A.Empty').nothingToTranslate).toBe(true);
    expect(model.row('A.Space').nothingToTranslate).toBe(true);
    expect(names(model)).toEqual(['A.Word']);
    expect(names(model, { showHidden: true })).toEqual(['A.Word']);
    expect(names(model, { showEmpty: true })).toHaveLength(4);
    expect(model.sections()).toEqual(['A']);
    expect(model.next('A.Word', everything)).toBeNull();
    expect(model.next('A.Word', { ...everything, showEmpty: true })).toBe('A.Other');
  });

  it('is among the other values when it has a translation, and the credit always', () => {
    const credit = 'DynamicStrings.IDS_LOCALE_TRANSLATIONBY';
    const model = new EditorModel({
      countedNames,
      english: [
        ['A.Empty', ''],
        ['A.Path', ''],
        [credit, ''],
      ],
      texts: [['A.Path', '/games']],
    });
    expect(names(model)).toEqual([credit]);
    expect(names(model, { showHidden: true })).toEqual(['A.Path', credit]);
    expect(names(model, { showEmpty: true })).toEqual(['A.Empty', credit]);
  });

  it('never matches bulk changes', () => {
    const model = blank();
    expect(model.textMatches('')).toEqual([]);
    expect(model.sameEnglish('A.Empty')).toEqual([]);
    expect(model.fillSameEnglish('A.Empty')).toBe(0);
  });

  it('keeps a typed text', () => {
    const model = blank();
    model.setText('A.Empty', 'Typed');
    expect(model.toTexts()).toContainEqual(['A.Empty', 'Typed']);
  });
});

describe('texts without English', () => {
  it('are shown', () => {
    const model = new EditorModel({ countedNames, english: [['A.Word', 'Word']], texts: [['B.Old', 'Gammal']] });
    expect(names(model)).toEqual(['A.Word', 'B.Old']);
    expect(model.sections()).toEqual(['A', 'B']);
  });
});

describe('changing texts', () => {
  it('sets a text without changing finished', () => {
    const model = open();
    model.setText('Menu.Close', 'Stäng');
    expect(model.row('Menu.Close')).toMatchObject({ text: 'Stäng', finished: false });
  });

  it('resets to the English and unfinished', () => {
    const model = open();
    model.reset(['Menu.Open', 'Extra.Old']);
    expect(model.row('Menu.Open')).toMatchObject({ text: 'Open', finished: false });
    expect(model.row('Extra.Old')).toMatchObject({ text: 'Gammal', finished: false });
  });

  it('marks finished', () => {
    const model = open();
    model.finish(['Menu.Close', 'Dialog.Open']);
    expect(model.finishedNames()).toEqual(expect.arrayContaining(['Menu.Close', 'Dialog.Open']));
  });

  it('lists the other rows with the same English and fills them', () => {
    const model = open();
    expect(model.sameEnglish('Menu.Open')).toEqual(['Dialog.Open']);
    expect(model.sameEnglish('Extra.Old')).toEqual([]);
    expect(model.fillSameEnglish('Menu.Open')).toBe(1);
    expect(model.row('Dialog.Open')).toMatchObject({ text: 'Öppna', finished: true });
    expect(model.fillSameEnglish('Menu.Open')).toBe(0);
  });

  it('replaces whole texts and keeps finished', () => {
    const model = open();
    model.setText('Menu.Close', 'Öppna');
    model.setText('Dialog.Title', 'Öppna inte');
    expect(model.textMatches('Öppna')).toEqual(['Menu.Open', 'Menu.Close']);
    model.replaceIn(model.textMatches('Öppna'), 'Öppna', 'Visa');
    expect(model.row('Menu.Open')).toMatchObject({ text: 'Visa', finished: true });
    expect(model.row('Menu.Close')).toMatchObject({ text: 'Visa', finished: false });
    expect(model.row('Dialog.Title').text).toBe('Öppna inte');
  });

  it('names an unknown text in the error', () => {
    const model = open();
    const unknown = 'No.Such';
    expect(() => model.row(unknown)).toThrow(unknown);
    expect(() => model.setText(unknown, '')).toThrow(unknown);
    expect(() => model.finish(['Menu.Close', unknown])).toThrow(unknown);
    expect(() => model.reset(['Menu.Open', unknown])).toThrow(unknown);
    expect(() => model.next(unknown, everything)).toThrow(unknown);
    expect(() => model.sameEnglish(unknown)).toThrow(unknown);
    expect(() => model.fillSameEnglish(unknown)).toThrow(unknown);
    expect(model.row('Menu.Close').finished).toBe(false);
    expect(model.row('Menu.Open').finished).toBe(true);
  });
});

describe('the view', () => {
  it('filters by section and by the names listed', () => {
    const model = open();
    expect(names(model, { section: 'Menu' })).toEqual(['Menu.Open', 'Menu.Close']);
    expect(names(model, { only: new Set(['Menu.Close', 'Dialog.Open']) })).toEqual(['Menu.Close', 'Dialog.Open']);
  });

  it('searches name, English and text as plain text, ignoring case', () => {
    const model = open();
    expect(names(model, { search: 'menu.cl' })).toEqual(['Menu.Close']);
    expect(names(model, { search: 'OPEN' })).toEqual(['Menu.Open', 'Dialog.Open']);
    expect(names(model, { search: 'öPP' })).toEqual(['Menu.Open']);
    expect(names(model, { search: '(a.*)' })).toEqual(['Dialog.Title']);
    expect(names(model, { search: '.*z' })).toEqual([]);
  });

  it('sorts stably in both directions', () => {
    const model = open();
    expect(names(model, { sortBy: 'english' })).toEqual([
      'Menu.Close',
      'Menu.Open',
      'Dialog.Open',
      'Dialog.Title',
      'Extra.Old',
    ]);
    expect(names(model, { sortBy: 'english', descending: true })).toEqual([
      'Dialog.Title',
      'Menu.Open',
      'Dialog.Open',
      'Menu.Close',
      'Extra.Old',
    ]);
    expect(names(model, { sortBy: 'name' })[0]).toBe('Dialog.Open');
    expect(names(model, { descending: true })[0]).toBe('Extra.Old');
  });

  it('sorts texts by language rules', () => {
    const model = new EditorModel({
      countedNames,
      english: [
        ['A.1', 'x'],
        ['A.2', 'y'],
        ['A.3', 'z'],
      ],
      texts: [
        ['A.1', 'b'],
        ['A.2', 'C'],
        ['A.3', 'a'],
      ],
    });
    expect(names(model, { sortBy: 'text' })).toEqual(['A.3', 'A.1', 'A.2']);
  });
});

describe('next', () => {
  it('goes to the next unfinished row and around once', () => {
    const model = open();
    expect(model.next('Menu.Open', everything)).toBe('Menu.Close');
    expect(model.next('Dialog.Title', everything)).toBe('Menu.Close');
  });

  it('works when the row has just left the view', () => {
    const model = open();
    model.finish(['Menu.Close']);
    expect(model.next('Menu.Close', { ...everything, only: new Set(['Dialog.Open']) })).toBe('Dialog.Open');
    model.setText('Menu.Close', 'Stäng');
    expect(model.next('Menu.Close', { ...everything, search: 'open' })).toBe('Dialog.Open');
  });

  it('gives null when nothing is left', () => {
    const model = open();
    model.finish(['Menu.Close']);
    expect(model.next('Dialog.Open', everything)).toBeNull();
    model.finish(['Dialog.Open']);
    expect(model.next('Menu.Open', everything)).toBeNull();
  });
});

describe('loading new English', () => {
  const newer: Texts = [
    ['Menu.Added', 'Added'],
    ['Menu.Open', 'Open file'],
    ['Menu.Close', 'Close window'],
    ['Menu.PointSize', '-1.000000'],
    ['Dialog.Title', 'Title (a.*)'],
  ];

  it('reports and applies what changed', () => {
    const model = open(['Menu.Open', 'Menu.Close', 'Dialog.Title']);
    expect(model.loadEnglish(newer)).toEqual({
      added: ['Menu.Added'],
      dropped: ['Dialog.Open'],
      changed: ['Menu.Open', 'Menu.Close'],
    });
    expect(model.row('Menu.Added')).toMatchObject({ text: 'Added', finished: false, isNew: true });
    expect(model.row('Menu.Open')).toMatchObject({ text: 'Öppna', finished: false, isNew: false });
    expect(model.row('Menu.Close')).toMatchObject({ text: 'Close window', finished: false });
    expect(model.row('Dialog.Title').finished).toBe(true);
    expect(() => model.row('Dialog.Open')).toThrow('Dialog.Open');
    expect(model.toTexts().map(([name]) => name)).toEqual([...newer.map(([name]) => name), 'Extra.Old']);
  });

  it('keeps the text of an extra one that is now English', () => {
    const model = open();
    const change = model.loadEnglish([...english, ['Extra.Old', 'Old']]);
    expect(change).toEqual({ added: ['Extra.Old'], dropped: [], changed: [] });
    expect(model.row('Extra.Old')).toMatchObject({ english: 'Old', text: 'Gammal', finished: false, isNew: true });
  });
});

/** Reads the names and texts of the repository's English file. */
function parseStrings(xml: string): Texts {
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decode = (value: string) =>
    value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, entity: string) => {
      if (entity.startsWith('#x')) {
        return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
      }
      if (entity.startsWith('#')) {
        return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
      }
      return entities[entity] ?? whole;
    });
  return [...xml.matchAll(/<data name="([^"]*)"><value>([\s\S]*?)<\/value>/g)].map((match) => [
    match[1] ?? '',
    decode(match[2] ?? ''),
  ]);
}

describe('the real English file', () => {
  it('has 1103 of 2633 texts to translate, and the credit', () => {
    const real = parseStrings(englishXml);
    expect(real).toHaveLength(2633);
    const model = new EditorModel({ countedNames, english: real, texts: real });
    expect(model.finishedNames()).toEqual([]);
    expect(model.rows(everything)).toHaveLength(1104);
  });
});

describe('speed', () => {
  it('filters, searches and sorts the real English file in under 50 ms', () => {
    const real = parseStrings(englishXml);
    expect(real).toHaveLength(2633);
    const model = new EditorModel({ countedNames, english: real, texts: real });
    const limitMs = 50;
    const start = performance.now();
    const rows = model.rows({ ...everything, search: 'e', showHidden: true, sortBy: 'english' });
    const elapsed = performance.now() - start;
    expect(rows.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(limitMs);
  });
});

describe('filling the same English', () => {
  const repeated = (finished: string[]) =>
    new EditorModel({
      countedNames,
      english: [
        ['A.1', 'Open'],
        ['A.2', 'Open'],
        ['A.3', 'Open'],
        ['A.4', 'Open'],
        ['A.5', 'Open'],
      ],
      texts: [
        ['A.1', 'Öppna'],
        ['A.3', 'Visa'],
        ['A.4', 'Öppna'],
      ],
      finished,
    });

  it('tells how many rows change and how many hold another translation', () => {
    // A.5 was marked finished while still in English, so it was kept like that on purpose.
    const model = repeated(['A.1', 'A.5']);
    expect(model.fillPlan('A.1')).toEqual({ changed: ['A.2', 'A.3', 'A.4', 'A.5'], different: ['A.3', 'A.5'] });
  });

  it('can leave the rows with another translation alone', () => {
    const model = repeated(['A.1', 'A.5']);
    const keepDifferent = true;
    expect(model.fillSameEnglish('A.1', { keepDifferent })).toBe(2);
    expect(model.row('A.2')).toMatchObject({ text: 'Öppna', finished: true });
    expect(model.row('A.3')).toMatchObject({ text: 'Visa', finished: false });
    expect(model.row('A.5')).toMatchObject({ text: 'Open', finished: true });
  });

  it('is refused from a row still in English that is not marked finished', () => {
    const model = repeated([]);
    expect(model.fillRefusal('A.2')).toContain('still the English');
    expect(() => model.fillSameEnglish('A.2')).toThrow('still the English');
    expect(model.row('A.1').text).toBe('Öppna');
  });

  it('is allowed from an English row that is marked finished', () => {
    const model = repeated(['A.2']);
    expect(model.fillRefusal('A.2')).toBeNull();
    expect(model.fillSameEnglish('A.2')).toBe(4);
    expect(model.row('A.1').text).toBe('Open');
  });
});

describe('marking in the list and for the same English', () => {
  const model = () =>
    new EditorModel({
      countedNames,
      english: [
        ['A.one', 'System'],
        ['A.two', 'System'],
        ['A.three', 'System'],
        ['A.four', 'System'],
        ['A.other', 'Back'],
        ['A.empty', ''],
      ],
      texts: [
        ['A.one', 'System'],
        ['A.two', 'System'],
        ['A.three', 'Konsol'],
        ['A.four', 'System'],
        ['A.other', 'Back'],
        ['A.empty', ''],
      ],
      finished: ['A.four'],
    });

  it('takes a finished mark away again', () => {
    const marked = model();
    marked.unfinish(['A.four']);
    expect(marked.finishedNames()).toEqual([]);
  });

  it('finds the unfinished rows that keep the same English, but not the translated ones', () => {
    expect(model().unchangedSameEnglish('A.one')).toEqual(['A.two']);
    expect(model().unchangedSameEnglish('A.four')).toEqual(['A.one', 'A.two']);
  });

  it('offers none for a translated row, an empty text or English that stands once', () => {
    for (const name of ['A.three', 'A.empty', 'A.other']) {
      expect(model().unchangedSameEnglish(name), name).toEqual([]);
    }
  });
});

describe('replacing a part of translations', () => {
  const model = () =>
    new EditorModel({
      countedNames,
      english: [
        ['A.Text', 'Open the disc'],
        ['B.Text', 'Disc'],
        ['C.PointSize', '1.000000'],
      ],
      texts: [
        ['A.Text', 'Disc and disc'],
        ['B.Text', 'Skiva'],
        ['C.PointSize', 'isc'],
      ],
    });

  it('finds the texts that hold the part, leaving those with nothing to translate', () => {
    expect(model().partMatches('isc')).toEqual(['A.Text']);
    expect(model().partMatches('')).toEqual([]);
  });

  it('replaces every occurrence in them', () => {
    const changed = model();
    changed.replaceIn(changed.partMatches('isc'), 'isc', 'ISC');
    expect(changed.row('A.Text').text).toBe('DISC and dISC');
    expect(changed.row('C.PointSize').text).toBe('isc');
  });
});
