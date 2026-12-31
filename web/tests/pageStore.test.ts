import { describe, expect, test } from 'vitest';
import { PageStore } from '../src/pageStore';
import type { PageDocument } from '../src/pageDocument';

function opened(): PageDocument {
  return {
    fileName: 'a.xzp',
    source: {
      details: { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' },
      strings: [['A.one', 'ett']],
      flag: new Uint8Array([1]),
    },
    english: [['A.one', 'one']],
  };
}

describe('PageStore', () => {
  test('starts with nothing open and nothing unsaved', () => {
    const store = new PageStore();
    expect(store.document).toBeNull();
    expect(store.unsaved).toBeFalsy();
  });

  test('a freshly opened translation is not unsaved and gets a folder suggestion', () => {
    const store = new PageStore();
    store.open(opened());
    expect(store.unsaved).toBeFalsy();
    expect(store.folder).toBe('sv-SE_Sopor');
  });

  test('changing details, texts or the flag makes it unsaved', () => {
    const changes: ((store: PageStore) => void)[] = [
      (store) => store.setDetails({ translator: 'Nils' }),
      (store) => store.applyEditorTexts([['A.one', 'en']]),
      (store) => store.setFlag(new Uint8Array([2])),
    ];
    for (const change of changes) {
      const store = new PageStore();
      store.open(opened());
      change(store);
      expect(store.unsaved).toBeTruthy();
    }
  });

  test('the folder follows the details until it is typed by hand', () => {
    const store = new PageStore();
    store.open(opened());
    store.setDetails({ translator: 'Nils Ek' });
    expect(store.folder).toBe('sv-SE_NilsEk');
    store.setFolder('mine');
    store.setDetails({ translator: 'Sopor' });
    expect(store.folder).toBe('mine');
  });

  test('an emptied folder name brings the suggestion back', () => {
    const store = new PageStore();
    store.open(opened());
    store.setFolder('');
    store.setDetails({ translator: 'Nils' });
    expect(store.folder).toBe('sv-SE_Nils');
    store.setFolder('');
    expect(store.folder).toBe('');
    store.restoreFolderIfEmpty();
    expect(store.folder).toBe('sv-SE_Nils');
    store.setFolder('mine');
    store.restoreFolderIfEmpty();
    expect(store.folder).toBe('mine');
  });

  test('empty optional details are left out', () => {
    const store = new PageStore();
    store.open(opened());
    store.setDetails({ credit: 'Åke', source: 'https://example.org' });
    store.setDetails({ credit: '', source: '' });
    expect(Object.keys(store.document?.source.details ?? {})).not.toContain('credit');
    expect(Object.keys(store.document?.source.details ?? {})).not.toContain('source');
  });

  test('is saved only when all source files are saved after the last change', () => {
    const store = new PageStore();
    store.open(opened());
    store.setDetails({ translator: 'Nils' });
    store.markSaved('strings.xml');
    store.markSaved('details.json');
    expect(store.unsaved).toBeTruthy();
    store.applyEditorTexts([['A.one', 'en']]);
    store.markSaved('flag.png');
    expect(store.unsaved).toBeTruthy();
    store.markSaved('strings.xml');
    store.markSaved('details.json');
    expect(store.unsaved).toBeFalsy();
  });

  test('a translation without a flag is saved without flag.png', () => {
    const store = new PageStore();
    const document = opened();
    document.source.flag = new Uint8Array();
    store.open(document);
    store.setDetails({ translator: 'Nils' });
    store.markSaved('strings.xml');
    store.markSaved('details.json');
    expect(store.unsaved).toBeFalsy();
  });

  test('tells its listeners about every change, and whether it was a new document', () => {
    const store = new PageStore();
    const seen: boolean[] = [];
    store.subscribe((replaced) => seen.push(replaced));
    store.open(opened());
    store.setFolder('x');
    expect(seen).toEqual([true, false]);
  });

  test('writes the code in upper case and the own name into the texts', () => {
    const store = new PageStore();
    store.open(opened());
    const told: [string, string][][] = [];
    store.subscribe((_replaced, texts) => told.push(texts));
    store.setDetails({ code: 'sv-se' });
    store.setDetails({ displayName: 'Svenska' });
    const texts = new Map(store.document?.source.strings);
    expect(texts.get('DynamicStrings.IDS_LOCALE_ID')).toBe('SV-SE');
    expect(texts.get('DynamicStrings.IDS_LOCALE_TEXT')).toBe('Svenska');
    expect(told).toEqual([[['DynamicStrings.IDS_LOCALE_ID', 'SV-SE']], [['DynamicStrings.IDS_LOCALE_TEXT', 'Svenska']]]);
  });

  test('leaves the texts alone until the code or the own name is edited', () => {
    const store = new PageStore();
    store.open(opened());
    store.setDetails({ translator: 'Nils', language: 'Norsk', code: 'sv-SE' });
    expect(store.document?.source.strings).toEqual([['A.one', 'ett']]);
  });

  test('takes over only the texts the editor changed', () => {
    const store = new PageStore();
    store.open(opened());
    store.setDetails({ displayName: 'Svenska' });
    const told: [string, string][][] = [];
    store.subscribe((_replaced, texts) => told.push(texts));
    store.applyEditorTexts([['A.one', 'en']]);
    expect(store.document?.source.strings).toEqual([
      ['A.one', 'en'],
      ['DynamicStrings.IDS_LOCALE_TEXT', 'Svenska'],
    ]);
    // The editor is not told about its own changes.
    expect(told).toEqual([[]]);
  });

  test('a report without a difference changes nothing', () => {
    const store = new PageStore();
    store.open(opened());
    store.applyEditorTexts([['A.one', 'ett']]);
    expect(store.unsaved).toBeFalsy();
  });
});

describe('texts marked as the same as the English', () => {
  const english = (): PageDocument => {
    const document = opened();
    document.source.strings = [
      ['A.one', 'ett'],
      ['A.ok', 'OK'],
    ];
    document.english.push(['A.ok', 'OK']);
    return document;
  };

  test('are listed in the details from the finished marks, and make it unsaved', () => {
    const store = new PageStore();
    store.open(english());
    store.setFinished(['A.one']);
    store.setFinished(['A.one', 'A.ok']);
    expect(store.document?.source.details.sameAsEnglish).toEqual(['A.ok']);
    expect(store.unsaved).toBeTruthy();
    store.applyEditorTexts([['A.ok', 'Okej']]);
    expect(store.document?.source.details).not.toHaveProperty('sameAsEnglish');
  });

  test('from a saved details.json are added to the marks there are', () => {
    const store = new PageStore();
    store.open(english());
    store.setFinished(['A.one']);
    const details = { ...english().source.details, sameAsEnglish: ['A.ok', 'A.one', 'A.gone'] };
    store.addSaved({ details, flag: null });
    expect(store.document?.finished).toEqual(['A.one', 'A.ok']);
    expect(store.document?.source.details.sameAsEnglish).toEqual(['A.ok']);
  });
});
