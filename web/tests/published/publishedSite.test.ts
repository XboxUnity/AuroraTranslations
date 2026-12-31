import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublishedSite } from '../../src/published/publishedSite';

const entry = {
  version: '0.7',
  folder: 'sv-SE_Sopor',
  file: 'sv-SE_Sopor.xzp',
  details: { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' },
};

let pack = 'first';
const asked: { path: string; cache: RequestCache | undefined }[] = [];

beforeEach(() => {
  pack = 'first';
  asked.length = 0;
  vi.stubGlobal('document', { baseURI: 'https://example.org/page/' });
  vi.stubGlobal('fetch', async (url: URL, init?: RequestInit) => {
    asked.push({ path: url.pathname, cache: init?.cache });
    if (url.pathname.endsWith('translations.json')) {
      return new Response(JSON.stringify({ usuallySame: {}, translations: [entry] }));
    }
    return new Response(pack);
  });
});

afterEach(() => vi.unstubAllGlobals());

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('the published site', () => {
  it('asks the server whether the list and the packs are still current', async () => {
    const site = new PublishedSite();
    expect(await site.list()).toEqual([entry]);
    await site.pack(entry);
    expect(asked).toEqual([
      { path: '/page/translations.json', cache: 'no-cache' },
      { path: '/page/0.7/sv-SE_Sopor.xzp', cache: 'no-cache' },
    ]);
  });

  it('asks for the file that the list names', async () => {
    const site = new PublishedSite();
    await site.pack({ ...entry, version: '0.1', file: 'sv-SE_Sopor.zip' });
    expect(asked).toEqual([{ path: '/page/0.1/sv-SE_Sopor.zip', cache: 'no-cache' }]);
  });

  it('hands a pack out again until the list is loaded again', async () => {
    const site = new PublishedSite();
    expect(text(await site.pack(entry))).toBe('first');
    pack = 'second';
    expect(text(await site.pack(entry))).toBe('first');
    await site.list();
    expect(text(await site.pack(entry))).toBe('second');
  });

  it('always fetches the pack that is published now when asked for it', async () => {
    const site = new PublishedSite();
    await site.pack(entry);
    pack = 'second';
    expect(text(await site.download(entry))).toBe('second');
  });
});
