import { describe, expect, it } from 'vitest';
import type { PageDocument } from '../../src/pageDocument';
import { PageStore } from '../../src/pageStore';

function published(credit?: string): PageDocument {
  const details = { language: 'Arabic', displayName: 'x', code: 'AR', translator: 'mansoor', version: '0.7' };
  const document: PageDocument = {
    fileName: 'ar_mansoor.xzp',
    source: { details: { ...details }, strings: [], flag: new Uint8Array([1]) },
    english: [],
    published: { folder: 'ar_mansoor', translator: 'mansoor', code: 'AR' },
  };
  if (credit !== undefined && document.published !== undefined) {
    document.published.credit = credit;
    document.source.details.credit = credit;
  }
  return document;
}

const open = (document: PageDocument) => {
  const store = new PageStore();
  store.open(document);
  return store;
};

const credit = (store: PageStore) => store.document?.source.details.credit;

describe('continuing a published translation', () => {
  it('keeps the published folder and credit for the same translator', () => {
    const store = open(published());
    expect(store.folder).toBe('ar_mansoor');
    store.setDetails({ translator: 'Mansoor ' });
    expect(store.folder).toBe('ar_mansoor');
    expect(credit(store)).toBeUndefined();
  });

  it('credits both when someone else continues it, and gives them their own folder', () => {
    const store = open(published());
    store.setDetails({ translator: '' });
    expect(credit(store)).toBe('mansoor');
    store.setDetails({ translator: 'Ni' });
    store.setDetails({ translator: 'Nils' });
    expect(credit(store)).toBe('Nils, mansoor');
    expect(store.folder).toBe('ar_Nils');
    store.setDetails({ translator: 'mansoor' });
    expect(credit(store)).toBeUndefined();
    expect(store.folder).toBe('ar_mansoor');
  });

  it('carries on the name the original showed in Aurora', () => {
    const store = open(published('منصور'));
    store.setDetails({ translator: 'Nils' });
    expect(credit(store)).toBe('Nils, منصور');
    store.setDetails({ translator: 'mansoor' });
    expect(credit(store)).toBe('منصور');
  });

  it('does not add a name that the credit already has', () => {
    const document = published('Nils, Sopor');
    document.source.details.translator = 'Nils';
    document.published = { folder: 'ar_Nils', translator: 'Nils', code: 'AR', credit: 'Nils, Sopor' };
    const store = open(document);
    store.setDetails({ translator: 'sopor' });
    expect(credit(store)).toBe('sopor, Nils');
  });

  it('leaves a name shown in Aurora that was typed by hand', () => {
    const store = open(published());
    store.setDetails({ credit: 'The team' });
    store.setDetails({ translator: 'Nils' });
    expect(credit(store)).toBe('The team');
  });
});
