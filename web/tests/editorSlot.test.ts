import { describe, expect, test } from 'vitest';
import type { EditorContext } from '../src/editorContext';
import type { EditorMount } from '../src/editorMount';
import { EditorSlot } from '../src/editorSlot';
import type { PageDocument } from '../src/pageDocument';
import { PageStore } from '../src/pageStore';

function opened(): PageDocument {
  return {
    fileName: 'a.xzp',
    source: {
      details: { language: '', displayName: '', code: '', translator: '', version: '0.7' },
      strings: [['A.one', 'one']],
      flag: new Uint8Array(),
    },
    english: [['A.one', 'one']],
  };
}

function setUp() {
  const contexts: EditorContext[] = [];
  const told: [string, string][][] = [];
  let destroyed = 0;
  const mount: EditorMount = (_element, context) => {
    contexts.push(context);
    return {
      textsChanged: (texts) => told.push(texts),
      showProblems: () => {},
      marksAdded: () => {},
      setDirection: () => {},
      goTo: () => {},
      setLanguage: () => {},
      englishFromFile: () => {},
      englishFromPublished: () => {},
      showsOtherValues: false,
      showsEmptyTexts: false,
      toggleOtherValues: () => {},
      toggleEmptyTexts: () => {},
      resetTextSize: () => {},
      destroy: () => {
        destroyed += 1;
      },
    };
  };
  const store = new PageStore();
  new EditorSlot({} as HTMLElement, store, mount, {
    save: () => {},
    typedForm: (_name: string, text: string) => text,
    readEnglish: () => [],
    publishedEnglish: async () => [],
    textStates: () => [],
    report: () => {},
    progress: () => {},
    suggestions: { offer: () => Promise.reject(new Error('unused')), texts: () => Promise.reject(new Error('unused')), pick: () => {}, subscribe: () => () => {} },
  });
  return { store, contexts, told, destroyed: () => destroyed };
}

describe('EditorSlot', () => {
  test('mounts the editor anew for every opened translation', () => {
    const { store, contexts, destroyed } = setUp();
    store.open(opened());
    store.open(opened());
    expect(contexts).toHaveLength(2);
    expect(destroyed()).toBe(1);
  });

  test('passes on what the editor changes, and tells it only about other changes', () => {
    const { store, contexts, told } = setUp();
    store.open(opened());
    contexts[0]?.changeTexts([['A.one', 'ett']]);
    expect(store.document?.source.strings).toEqual([['A.one', 'ett']]);
    expect(told).toEqual([]);
    store.setDetails({ code: 'sv-se' });
    expect(told).toEqual([[['DynamicStrings.IDS_LOCALE_ID', 'SV-SE']]]);
  });

  test('ignores an editor of an earlier translation', () => {
    const { store, contexts } = setUp();
    store.open(opened());
    store.open(opened());
    contexts[0]?.changeTexts([['A.one', 'old']]);
    expect(store.document?.source.strings).toEqual([['A.one', 'one']]);
    expect(store.unsaved).toBeFalsy();
  });
});
