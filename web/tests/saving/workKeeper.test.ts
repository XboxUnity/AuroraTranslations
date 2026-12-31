import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageDocument } from '../../src/pageDocument';
import { PageStore } from '../../src/pageStore';
import type { KeeperState } from '../../src/saving/keeperState';
import type { SavedWork } from '../../src/saving/savedWork';
import { WorkKeeper } from '../../src/saving/workKeeper';
import { WorkLocks } from '../../src/saving/workLocks';
import type { WorkStore } from '../../src/saving/workStore';

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', new EventTarget());
});

const opened: WorkLocks[] = [];

afterEach(() => {
  const nothing = null;
  for (const locks of opened.splice(0)) {
    locks.releaseAllExcept(nothing);
  }
  vi.unstubAllGlobals();
});

function newLocks(): WorkLocks {
  const locks = new WorkLocks();
  opened.push(locks);
  return locks;
}

function translation(fileName: string, id: string, finished?: string[]): PageDocument {
  const unsaved = false;
  const document: PageDocument = {
    fileName,
    source: {
      details: { language: '', displayName: '', code: '', translator: '', version: '0.7' },
      strings: [['A.one', fileName]],
      flag: new Uint8Array(),
    },
    english: [['A.one', 'one']],
    kept: { id, folder: '', unsaved },
  };
  if (finished !== undefined) {
    document.finished = finished;
  }
  return document;
}

/** Waits until the locks asked for so far have been answered. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

function setUp(before: (store: PageStore) => void = () => {}) {
  const puts: SavedWork[] = [];
  const works: WorkStore = {
    list: async () => [],
    get: async () => null,
    put: async (work) => {
      puts.push(work);
    },
    remove: async () => {},
  };
  const states: KeeperState[] = [];
  const store = new PageStore();
  before(store);
  const locks = newLocks();
  const keeper = new WorkKeeper(store, works, locks, (state) => states.push(state));
  keeper.watch();
  return { store, keeper, locks, puts, states };
}

// Longer than a claim waits for a lock that another tab holds.
const PAST_THE_CLAIM_WAIT = 10_000;

describe('WorkKeeper', () => {
  it('never queues a translation under the id of the one before it', async () => {
    // As the editor does when it is mounted: it reports other marks while the opening is still being told.
    const { store, keeper, puts } = setUp((page) => {
      page.subscribe((replaced) => {
        if (replaced) {
          page.setFinished(['A.one']);
        }
      });
    });
    store.open(translation('first', 'keeper-first', []));
    await settled();
    store.open(translation('second', 'keeper-second', []));
    await keeper.flush();
    await settled();
    expect(puts.filter((work) => work.id === 'keeper-first' && work.fileName === 'second')).toEqual([]);
  });

  it('does not write over a translation that another tab holds', async () => {
    const other = newLocks();
    expect(await other.claim('keeper-held')).toBe(true);
    const { store, keeper, puts, states } = setUp();
    store.open(translation('mine', 'keeper-held'));
    store.setFolder('changed');
    await keeper.flush();
    expect(puts).toHaveLength(1);
    expect(puts[0]?.id).not.toBe('keeper-held');
    expect(keeper.id).toBe(puts[0]?.id);
    expect(states.at(-1)?.alsoElsewhere).toBe(true);
  }, PAST_THE_CLAIM_WAIT);

  it('keeps a claim for a translation that is still being opened', async () => {
    const mine = newLocks();
    const other = newLocks();
    const nothing = null;
    expect(await mine.claim('keeper-opening')).toBe(true);
    mine.releaseAllExcept(nothing);
    await settled();
    expect(await other.claim('keeper-opening')).toBe(false);
    mine.settle('keeper-opening');
    mine.releaseAllExcept(nothing);
    await settled();
    expect(await other.claim('keeper-opening')).toBe(true);
  }, PAST_THE_CLAIM_WAIT);

  it('says what saving now did', async () => {
    const { store, keeper } = setUp();
    const unchanged = translation('new', 'keeper-unused');
    delete unchanged.kept;
    store.open(unchanged);
    expect(await keeper.saveNow()).toBe('nothing');
    store.setFolder('changed');
    expect(await keeper.saveNow()).toBe('saved');
    expect(await keeper.saveNow()).toBe('kept');
  });
});
