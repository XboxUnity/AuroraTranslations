import { describe, expect, it } from 'vitest';
import type { PageDocument } from '../../src/pageDocument';
import { PageStore } from '../../src/pageStore';
import type { PublishedTranslation } from '../../src/published/publishedTranslation';

const listed: PublishedTranslation = {
  version: '0.7',
  folder: 'pt-BR_FabricioGodoi',
  file: 'pt-BR_FabricioGodoi.xzp',
  details: {
    language: 'Portuguese (Brazil)',
    displayName: 'português',
    code: 'pt-BR',
    translator: 'FabricioGodoi',
    credit: 'Fabricio Messias de Godoi',
    version: '0.7',
  },
};

function fromFiles(): PageDocument {
  const details = { ...listed.details, translator: 'Fabricio Messias de Godoi' };
  delete details.credit;
  return { fileName: 'mine.xzp', source: { details, strings: [], flag: new Uint8Array() }, english: [], fromFiles: true };
}

function open(document: PageDocument): PageStore {
  const store = new PageStore();
  store.open(document);
  return store;
}

describe('opened files of a published translation', () => {
  it('get its folder and translator, and keep the name they showed', () => {
    const store = open(fromFiles());
    store.usePublished(listed);
    expect(store.folder).toBe('pt-BR_FabricioGodoi');
    expect(store.document?.source.details.translator).toBe('FabricioGodoi');
    expect(store.document?.source.details.credit).toBe('Fabricio Messias de Godoi');
    expect(store.unsaved).toBeFalsy();
    // It is continued like one chosen from the list.
    store.setDetails({ translator: 'Nils' });
    expect(store.folder).toBe('pt-BR_Nils');
    expect(store.document?.source.details.credit).toBe('Nils, Fabricio Messias de Godoi');
    store.setDetails({ translator: 'FabricioGodoi' });
    expect(store.folder).toBe('pt-BR_FabricioGodoi');
  });

  it('are left alone when a folder name has been typed', () => {
    const store = open(fromFiles());
    store.setFolder('mine');
    store.usePublished(listed);
    expect(store.folder).toBe('mine');
    expect(store.document?.source.details.translator).toBe('Fabricio Messias de Godoi');
  });

  it('are left alone when the translation did not come from files', () => {
    const document = fromFiles();
    delete document.fromFiles;
    const store = open(document);
    store.usePublished(listed);
    expect(store.folder).toBe('pt-BR_FabricioMessiasdeGodoi');
  });
});
