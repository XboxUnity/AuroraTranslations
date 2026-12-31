import { describe, expect, test } from 'vitest';
import { detailsJson } from '../src/detailsJson';
import type { OpenItem } from '../src/core/openItem';
import { loadFile, loadParts, loadSource, newTranslation } from '../src/loadDocument';
import type { OpenContext } from '../src/openContext';
import { fakeCore } from './fakeCore';

const english: [string, string][] = [
  ['DynamicStrings.IDS_LOCALE_ID', 'EN-US'],
  ['DynamicStrings.IDS_LOCALE_TEXT', 'English'],
  ['DynamicStrings.IDS_LOCALE_VERSION', '0.7'],
  ['DynamicStrings.IDS_LOCALE_TRANSLATIONBY', ' '],
];

const encode = (text: string) => new TextEncoder().encode(text);

async function fetchEnglish(version: string): Promise<Uint8Array> {
  if (version !== '0.7') {
    throw new Error(`There are no English texts for version ${version}.`);
  }
  return encode(fakeCore.writeStrings(english));
}

async function readFlag(_name: string, bytes: Uint8Array): Promise<Uint8Array> {
  return bytes;
}

const context: OpenContext = {
  core: fakeCore,
  fetchEnglish,
  readFlag,
  versions: () => ['0.7'],
  choose: async () => null,
  findFlag: async () => null,
};

const saved = { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' };

/** A pack as the fake core has them. */
const pack = (details: object, flag: number[], more: object = {}) =>
  encode(`FAKEPACK\n${JSON.stringify({ details: { ...saved, ...details }, strings: english, flag, ...more })}`);

describe('loadFile', () => {
  test('reads a strings file, with the details its texts give', async () => {
    const xml = fakeCore.writeStrings([
      ['DynamicStrings.IDS_LOCALE_ID', 'sv-SE'],
      ['DynamicStrings.IDS_LOCALE_TEXT', 'svenska'],
      ['DynamicStrings.IDS_LOCALE_VERSION', '0.7'],
      ['DynamicStrings.IDS_LOCALE_TRANSLATIONBY', 'Sopor'],
    ]);
    const document = await loadFile(context, 'Strings.XML', encode(xml));
    expect(document.source.details).toEqual({
      language: '',
      displayName: 'svenska',
      code: 'sv-SE',
      translator: 'Sopor',
      version: '0.7',
    });
    expect(document.english).toEqual(english);
  });

  test('writes the code from the texts the usual way', async () => {
    const xml = fakeCore.writeStrings([
      ['DynamicStrings.IDS_LOCALE_ID', 'SV-SE'],
      ['DynamicStrings.IDS_LOCALE_VERSION', '0.7'],
    ]);
    const document = await loadFile(context, 'strings.xml', encode(xml));
    expect(document.source.details.code).toBe('sv-SE');
  });

  test('does not take details from texts that are still English', async () => {
    const document = await loadFile(context, 'a.xml', encode(fakeCore.writeStrings(english)));
    expect(document.source.details).toEqual({ language: '', displayName: '', code: '', translator: '', version: '0.7' });
  });

  test('asks for the version a file does not state, and opens it as that one', async () => {
    const xml = fakeCore.writeStrings([['A.one', 'ett']]);
    const asked: [string, OpenItem[], string[]][] = [];
    const answering: OpenContext = {
      ...context,
      choose: async (...question) => {
        asked.push(question);
        return { index: 0, version: '0.7' };
      },
    };
    const document = await loadFile(answering, 'a.xml', encode(xml));
    expect(document.source.details.version).toBe('0.7');
    expect(asked).toEqual([['a.xml', [{ kind: 'xml', name: 'a.xml', version: null, isVersionCertain: false }], ['0.7']]]);
  });

  test('is not opened when the translator does not answer', async () => {
    const xml = fakeCore.writeStrings([['A.one', 'ett']]);
    await expect(loadFile(context, 'a.xml', encode(xml))).rejects.toThrow('a.xml was not opened.');
  });

  test('refuses a version that is not a version number', async () => {
    const xml = fakeCore.writeStrings([['DynamicStrings.IDS_LOCALE_VERSION', '../x']]);
    await expect(loadFile(context, 'a.xml', encode(xml))).rejects.toThrow('a.xml');
  });

  test('names the file when there is no English for its version', async () => {
    const xml = fakeCore.writeStrings([['DynamicStrings.IDS_LOCALE_VERSION', '0.5']]);
    await expect(loadFile(context, 'a.xml', encode(xml))).rejects.toThrow('a.xml: There are no English texts for version 0.5.');
  });

  test('opens a pack', async () => {
    const source = {
      details: { language: 'Swedish', displayName: 'svenska', code: 'sv-SE', translator: 'Sopor', version: '0.7' },
      strings: english,
      flag: new Uint8Array([1, 2]),
    };
    const document = await loadFile(context, 'sv.xzp', fakeCore.buildPack(source));
    expect(document.source).toEqual(source);
  });

  test('says what the file had wrong', async () => {
    const document = await loadFile(context, 'a.xzp', pack({}, [1], { notes: ['a.xzp: a table was left out.'] }));
    expect(document.opened?.notes).toEqual(['a.xzp: a table was left out.']);
  });

  test('puts in a flag of the same language when it has none, and names it', async () => {
    const finding: OpenContext = {
      ...context,
      findFlag: async (code, version) => ({ flag: new Uint8Array([9]), name: `${code} for ${version}` }),
    };
    const document = await loadFile(finding, 'a.xzp', pack({}, []));
    expect(document.source.flag).toEqual(new Uint8Array([9]));
    expect(document.opened?.foundFlag).toBe(document.source.flag);
    expect(document.opened?.notes).toEqual([
      'It had no flag, so the flag of sv-SE for 0.7 is used. You can change it under Details and flag.',
    ]);
  });

  test('says when no flag is found, and what is left to fill in', async () => {
    const document = await loadFile(context, 'a.xzp', pack({ translator: '' }, []));
    expect(document.opened?.notes).toEqual([
      'No flag was found for it, so choose one under Details and flag.',
      'Still to fill in under Details and flag: the translator.',
    ]);
  });

  test('wants no flag for Aurora 0.2', async () => {
    const old: OpenContext = { ...context, fetchEnglish: async () => encode(fakeCore.writeStrings(english)) };
    const document = await loadFile(old, 'a.xus', pack({ version: '0.2' }, []));
    expect(document.opened?.notes).toEqual([]);
  });
});

const strings = { name: 'strings.xml', bytes: encode(fakeCore.writeStrings(english)) };
const details = { name: 'details.json', bytes: encode(JSON.stringify(saved)) };
const otherVersion = { name: 'details.json', bytes: encode(JSON.stringify({ ...saved, version: '0.6' })) };
const flag = { name: 'flag.png', bytes: new Uint8Array([7]) };

describe('saved source files', () => {
  test('open together with all they hold', async () => {
    const document = await loadSource(context, strings, details, flag);
    expect(document.source).toEqual({ details: saved, strings: english, flag: flag.bytes });
  });

  test('refuses details for another version than the texts', async () => {
    await expect(loadSource(context, strings, otherVersion, null)).rejects.toThrow(
      'details.json: it is for Aurora 0.6, but the texts are for Aurora 0.7',
    );
    await expect(loadParts(context, '0.7', otherVersion, null)).rejects.toThrow('details.json: it is for Aurora 0.6');
  });

  test('reads details and a flag without the texts', async () => {
    expect(await loadParts(context, '0.7', details, null)).toEqual({ details: saved, flag: null });
  });
});

describe('newTranslation', () => {
  test('starts from the English texts in the chosen language, with nothing finished and no flag', async () => {
    const document = await newTranslation(context, '0.7', { code: 'sv-SE', name: 'Swedish' });
    const { language, code, displayName, translator } = document.source.details;
    expect([language, code, displayName, translator]).toEqual(['Swedish', 'sv-SE', 'svenska (Sverige)', '']);
    const filled = new Map([
      ['DynamicStrings.IDS_LOCALE_ID', 'SV-SE'],
      ['DynamicStrings.IDS_LOCALE_TEXT', 'svenska (Sverige)'],
    ]);
    expect(document.source.strings).toEqual(english.map(([name, text]) => [name, filled.get(name) ?? text]));
    expect(document.english).toEqual(english);
    expect(document.finished).toEqual([]);
    expect(document.source.details.version).toBe('0.7');
    expect(document.source.flag).toHaveLength(0);
  });
});

describe('a zip file of source files', () => {
  test('gives the texts, details, flag and marks that were saved', async () => {
    const details = { ...saved, sameAsEnglish: ['DynamicStrings.IDS_LOCALE_TEXT'] };
    const flag = new Uint8Array([1, 2, 3]);
    const zip = fakeCore.writeSourceZip(fakeCore.writeStrings(english), detailsJson(details), flag);
    const document = await loadFile(context, 'sv-SE_Sopor.zip', zip);
    expect(document.fileName).toBe('sv-SE_Sopor.zip');
    expect(document.source).toEqual({ details, strings: english, flag });
  });
});
