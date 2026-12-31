import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Source } from '../../src/core/source';
import type { PageDocument } from '../../src/pageDocument';
import { contentSha256 } from '../../src/published/contentSha256';
import { newerVersion } from '../../src/published/newerVersion';
import type { PublishedOrigin } from '../../src/published/publishedOrigin';
import { PublishedSite } from '../../src/published/publishedSite';
import { fakeCore } from '../fakeCore';

const details = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' };
const entry = { version: '0.7', folder: 'sv-SE_Sopor', file: 'sv-SE_Sopor.xzp', details };

/** A translation whose first text says `text`. */
function source(text: string): Source {
  const strings: [string, string][] = [
    ['A.one', text],
    ['A.two', 'two'],
  ];
  return { details: { ...details }, strings, flag: new Uint8Array([1]) };
}

let pack: Uint8Array;
let offline = false;

beforeEach(() => {
  pack = fakeCore.buildPack(source('first'));
  offline = false;
  vi.stubGlobal('document', { baseURI: 'https://example.org/' });
  vi.stubGlobal('fetch', async (url: URL) => {
    if (offline) {
      throw new TypeError('Failed to fetch');
    }
    if (url.pathname.endsWith('translations.json')) {
      return new Response(JSON.stringify({ usuallySame: {}, translations: [entry] }));
    }
    return new Response(pack as BodyInit);
  });
});

afterEach(() => vi.unstubAllGlobals());

async function hashOf(content: Source): Promise<string> {
  const hash = await contentSha256(content);
  if (hash === null) {
    throw new Error('No hash.');
  }
  return hash;
}

/** Work that started from the pack saying `started`, and says `now`. */
async function work(started: string, now = started, shared?: string): Promise<PageDocument> {
  const published: PublishedOrigin = { folder: entry.folder, translator: 'Sopor', code: 'sv-SE' };
  published.contentSha256 = await hashOf(source(started));
  if (shared !== undefined) {
    published.sharedSha256 = await hashOf(source(shared));
  }
  return { fileName: 'a.xzp', source: source(now), english: [], published };
}

const noLimit = null;
const check = (document: PageDocument) => newerVersion(new PublishedSite(), fakeCore, document, noLimit);

describe('a newer published version', () => {
  it('is none while the published content is what the work started from', async () => {
    expect(await check(await work('first', 'mine'))).toEqual({ kind: 'none' });
  });

  it('is none when only the bytes of the pack differ', async () => {
    const rebuilt = source('first');
    rebuilt.strings.reverse();
    pack = fakeCore.buildPack(rebuilt);
    expect(await check(await work('first', 'mine'))).toEqual({ kind: 'none' });
  });

  it('is found when someone else changed it', async () => {
    pack = fakeCore.buildPack(source('theirs'));
    expect(await check(await work('first', 'mine', 'shared'))).toEqual({ kind: 'newer', entry });
  });

  it('is the new starting point when it is what the work says now', async () => {
    pack = fakeCore.buildPack(source('mine'));
    const contentSha256 = await hashOf(source('mine'));
    expect(await check(await work('first', 'mine'))).toEqual({ kind: 'start', contentSha256 });
  });

  it('is the new starting point when it is what was last shared', async () => {
    pack = fakeCore.buildPack(source('shared'));
    const contentSha256 = await hashOf(source('shared'));
    expect(await check(await work('first', 'more since', 'shared'))).toEqual({ kind: 'start', contentSha256 });
  });

  it('is unknown for work kept with a hash of the bytes, which gets the new hash', async () => {
    pack = fakeCore.buildPack(source('theirs'));
    const document = await work('first', 'mine');
    delete document.published?.contentSha256;
    Object.assign(document.published ?? {}, { sha256: 'of the bytes' });
    const contentSha256 = await hashOf(source('theirs'));
    expect(await check(document)).toEqual({ kind: 'start', contentSha256 });
  });

  it('is not looked for when the work did not start from a published pack', async () => {
    const document = await work('first');
    delete document.published?.contentSha256;
    offline = true;
    expect(await check(document)).toEqual({ kind: 'none' });
  });

  it('says so when it cannot be checked', async () => {
    const document = await work('first');
    offline = true;
    await expect(check(document)).rejects.toThrow('Failed to fetch');
  });

  it('is told apart by texts, details and flag, in any order of the texts', async () => {
    const base = await hashOf(source('first'));
    const reordered = source('first');
    reordered.strings.reverse();
    expect(await hashOf(reordered)).toBe(base);
    const [text, credit, flag] = [source('other'), source('first'), source('first')];
    credit.details.credit = 'Nils';
    flag.flag = new Uint8Array([2]);
    for (const content of [text, credit, flag]) {
      expect(await hashOf(content)).not.toBe(base);
    }
  });
});
