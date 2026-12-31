import { describe, expect, it } from 'vitest';
import { EditorSession } from '../../src/editor/editorSession';
import type { Texts } from '../../src/editor/texts';
import { countedNames } from '../countedNames';

const english: Texts = [
  ['A.1', 'Open'],
  ['A.2', 'Open'],
  ['A.3', 'Close'],
  ['DynamicStrings.IDS_LOCALE_VERSION', '0.7'],
];

const open = () =>
  new EditorSession({
    countedNames,
    english,
    texts: [
      ['A.1', 'Öppna'],
      ['A.3', 'Stäng'],
    ],
    finished: null,
  });

describe('undo', () => {
  it('has nothing to take back at first', () => {
    expect(open().canUndo).toBeFalsy();
  });

  it('takes back the last bulk change', () => {
    const session = open();
    session.bulk(['A.2'], () => session.model.fillSameEnglish('A.1'));
    expect(session.undo()).toMatchObject({ kept: 0 });
    expect(session.model.row('A.2')).toMatchObject({ text: 'Open', finished: false });
    expect(session.canUndo).toBeFalsy();
  });

  it('keeps what was typed after the change', () => {
    const session = open();
    session.bulk(['A.1', 'A.3'], () => session.model.reset(['A.1', 'A.3']));
    session.setText('A.3', 'Stäng nu');
    expect(session.undo()).toMatchObject({ kept: 1 });
    expect(session.model.row('A.1')).toMatchObject({ text: 'Öppna', finished: true });
    expect(session.model.row('A.3').text).toBe('Stäng nu');
  });

  it('does not count a change that changed nothing', () => {
    const session = open();
    session.bulk(['A.1'], () => session.model.finish(['A.1']));
    expect(session.canUndo).toBeFalsy();
  });
});

describe('the texts of the translation', () => {
  it('has only those it was given until a row is changed', () => {
    const session = open();
    expect(session.strings().map(([name]) => name)).toEqual(['A.1', 'A.3']);
    session.bulk(['A.2'], () => session.model.finish(['A.2']));
    expect(session.strings()).toContainEqual(['A.2', 'Open']);
  });
});

describe('newer English', () => {
  const newer: Texts = [
    ['A.1', 'Open'],
    ['A.2', '12'],
    ['A.4', 'New'],
    ['DynamicStrings.IDS_LOCALE_VERSION', '0.8'],
  ];

  it('tells beforehand what would change, and changes nothing', () => {
    const session = open();
    expect(session.previewEnglish(newer)).toEqual({
      added: ['A.4'],
      changed: ['A.2', 'DynamicStrings.IDS_LOCALE_VERSION'],
      dropped: ['A.3'],
      droppedTranslated: ['A.3'],
      becameHidden: ['A.2'],
    });
    expect(session.model.row('A.3').text).toBe('Stäng');
  });

  it('loads it, keeps the version text, and can be undone', () => {
    const session = open();
    session.loadEnglish(newer, '0.7');
    expect(session.strings()).toEqual([
      ['A.1', 'Öppna'],
      ['A.4', 'New'],
      ['DynamicStrings.IDS_LOCALE_VERSION', '0.7'],
    ]);
    expect(session.isNew('A.4')).toBeTruthy();
    session.undo();
    expect(session.english).toEqual(english);
    expect(session.strings()).toEqual([
      ['A.1', 'Öppna'],
      ['A.3', 'Stäng'],
    ]);
    expect(session.isNew('A.1')).toBeFalsy();
  });
});

describe('a change to a single row', () => {
  const newer: Texts = [
    ['A.1', 'Open it'],
    ['A.2', 'Open'],
    ['A.3', 'Close'],
    ['A.4', 'New'],
  ];

  it('leaves the undo of a load in place, and survives it', () => {
    const session = open();
    session.loadEnglish(newer, '0.7');
    session.setText('A.2', 'Visa');
    session.mark(['A.3'], () => session.model.reset(['A.3']));
    expect(session.undo()).toMatchObject({ englishChanged: true });
    expect(session.english).toEqual(english);
    expect(session.model.row('A.2').text).toBe('Visa');
    expect(session.model.row('A.3')).toMatchObject({ text: 'Close', finished: false });
    expect(session.strings().map(([name]) => name)).not.toContain('A.4');
  });

  it('leaves the undo of a change to several rows in place', () => {
    const session = open();
    session.mark(['A.1', 'A.3'], () => session.model.reset(['A.1', 'A.3']));
    session.mark(['A.2'], () => session.model.finish(['A.2']));
    session.undo();
    expect(session.model.row('A.1').text).toBe('Öppna');
    expect(session.model.row('A.2').finished).toBe(true);
  });

  it('can be undone when there is no larger change to keep', () => {
    const session = open();
    session.mark(['A.2'], () => session.model.finish(['A.2']));
    session.mark(['A.1'], () => session.model.reset(['A.1']));
    session.undo();
    expect(session.model.row('A.1').text).toBe('Öppna');
    expect(session.model.row('A.2').finished).toBe(true);
  });
});
