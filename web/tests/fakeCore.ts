// A stand-in for tool/wasm, for tests and local work. Its "packs" are a marker line followed by JSON.
import type { Core } from '../src/core/core';
import type { Details } from '../src/core/details';
import type { OpenItem } from '../src/core/openItem';
import type { Problem } from '../src/core/problem';
import type { Source } from '../src/core/source';
import type { UpgradeSuggestion } from '../src/core/upgradeSuggestion';

const PACK_MARKER = 'FAKEPACK\n';
const ZIP_MARKER = 'FAKEZIP\n';
/** A file with several packs: a JSON list of them follows. */
const MANY_MARKER = 'FAKEMANY\n';
const TABLE_MARKER = 'FAKETABLE\n';
const TEXT_PREFIX = 'DynamicStrings.IDS_LOCALE_';
/** The versions that load a plain text file and need no flag. */
const TABLE_VERSIONS = ['0.1', '0.2'];
const VERSION_TEXT = 'DynamicStrings.IDS_LOCALE_VERSION';
const MAX_FILE_NAME = 42;
const PACK_SUFFIX = '.xzp';

interface FakePack {
  details: Details;
  strings: [string, string][];
  flag: number[];
  /** What opening it says. */
  notes?: string[];
}

/** The translations of `data`, as the fake files hold them. */
function fakeFiles(file: string, data: Uint8Array): { kind: OpenItem['kind']; name: string; pack: FakePack }[] {
  const content = new TextDecoder().decode(data);
  if (content.startsWith('Rar!')) {
    throw new Error(`${file}: a .rar file cannot be read here, so unpack it first and open what is in it`);
  }
  if (content.startsWith(MANY_MARKER)) {
    const packs = JSON.parse(content.slice(MANY_MARKER.length)) as FakePack[];
    return packs.map((pack, index) => ({ kind: 'pack', name: `${index + 1}/${pack.details.translator}.xzp`, pack }));
  }
  if (content.startsWith(ZIP_MARKER)) {
    const files = JSON.parse(content.slice(ZIP_MARKER.length)) as { strings: string; details: string; flag: number[] };
    const strings = fakeCore.readStrings(file, new TextEncoder().encode(files.strings));
    const pack = { details: JSON.parse(files.details) as Details, strings, flag: files.flag };
    return [{ kind: 'sources', name: file, pack }];
  }
  if (content.includes('<root>')) {
    const strings = fakeCore.readStrings(file, data);
    const texts = new Map(strings);
    const text = (name: string) => texts.get(`${TEXT_PREFIX}${name}`) ?? '';
    // As the real core: a text that is still the English says nothing.
    const changed = (name: string, english: string) => {
      const value = text(name).trim();
      if (value === english) {
        return '';
      }
      return value;
    };
    const details = {
      language: '',
      displayName: changed('TEXT', 'English'),
      code: changed('ID', 'EN-US'),
      translator: text('TRANSLATIONBY').trim(),
      version: text('VERSION'),
    };
    return [{ kind: 'xml', name: file, pack: { details, strings, flag: [] } }];
  }
  return [{ kind: 'pack', name: file, pack: readPack(file, data) }];
}

function readPack(file: string, xzp: Uint8Array): FakePack {
  const content = new TextDecoder().decode(xzp);
  if (!content.startsWith(PACK_MARKER)) {
    throw new Error(`${file}: this is not a language pack or it is damaged (no pack marker)`);
  }
  return JSON.parse(content.slice(PACK_MARKER.length)) as FakePack;
}

function encodePack(source: Source): Uint8Array {
  const pack: FakePack = { details: source.details, strings: source.strings, flag: [...source.flag] };
  return new TextEncoder().encode(PACK_MARKER + JSON.stringify(pack));
}

function escapeXml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function unescapeXml(text: string): string {
  return text.replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&');
}

function error(message: string, text: string | null = null): Problem {
  return { severity: 'error', message, text };
}

export const fakeCore: Core = {
  packDetails(file, xzp) {
    return readPack(file, xzp).details;
  },

  openPack(file, xzp) {
    const pack = readPack(file, xzp);
    return { details: pack.details, strings: pack.strings, flag: new Uint8Array(pack.flag) };
  },

  readStrings(file, xml) {
    const content = new TextDecoder().decode(xml);
    if (!content.includes('<root>') || !content.includes('</root>')) {
      throw new Error(`${file}: the texts cannot be read (not a strings file)`);
    }
    const entries = content.matchAll(/<data name="([^"]*)"><value>([\s\S]*?)<\/value><\/data>/g);
    return [...entries].map((entry): [string, string] => [unescapeXml(entry[1] ?? ''), unescapeXml(entry[2] ?? '')]);
  },

  writeStrings(strings) {
    const lines = strings.map(([name, text]) => `<data name="${escapeXml(name)}"><value>${escapeXml(text)}</value></data>`);
    return ['<root>', ...lines, '</root>', ''].join('\n');
  },

  listOpen(file, data) {
    return fakeFiles(file, data).map(({ kind, name, pack }) => ({
      kind,
      name,
      version: pack.details.version || null,
      isVersionCertain: pack.details.version !== '',
    }));
  },

  openFile(file, data, index, version) {
    const found = fakeFiles(file, data)[index];
    if (found === undefined) {
      throw new Error(`${file}: this is not a translation that can be opened`);
    }
    const { pack } = found;
    const details = { ...pack.details, version };
    const source = { details, strings: pack.strings, flag: new Uint8Array(pack.flag) };
    return { source, notes: pack.notes ?? [] };
  },

  pickFlag(code, _version, candidates) {
    const index = candidates.findIndex((candidate) => candidate.code.toLowerCase() === code.toLowerCase());
    if (index < 0) {
      return undefined;
    }
    return index;
  },

  isUsableFlag(data) {
    return data.length > 0;
  },

  packExtension(version) {
    if (TABLE_VERSIONS.includes(version)) {
      return '.zip';
    }
    return PACK_SUFFIX;
  },

  buildTable(source) {
    if (!TABLE_VERSIONS.includes(source.details.version)) {
      throw new Error(`Aurora ${source.details.version} has no plain text file.`);
    }
    return new TextEncoder().encode(TABLE_MARKER + JSON.stringify(source.strings));
  },

  tableFileName(code) {
    return `AuroraLang[${code.toUpperCase()}].xus`;
  },

  checkPack(source, english, folder) {
    const problems = fakeCore.check(source, english, folder).filter((each) => !each.message.startsWith('The folder name'));
    if (!TABLE_VERSIONS.includes(source.details.version)) {
      return problems;
    }
    // The plain file of Aurora 0.1 and 0.2 holds none of these.
    const unused = ['The language is', "The language's own name", 'The translator'];
    return problems.filter((each) => !unused.some((start) => each.message.startsWith(start)));
  },

  upgrade(old, oldEnglish, newEnglish, newVersion, existing) {
    const before = new Map(oldEnglish);
    const oldTexts = new Map(old.strings);
    const kept = new Map(existing?.strings);
    const summary = {
      carried: 0,
      changed: 0,
      new: 0,
      severalWays: 0,
      unusable: 0,
      dropped: 0,
      translated: 0,
      texts: 0,
      percent: 0,
    };
    const suggestions: UpgradeSuggestion[] = [];
    const takenFrom: [string, string[]][] = [];
    const strings = newEnglish.map(([name, english]): [string, string] => {
      if (name === VERSION_TEXT) {
        return [name, newVersion];
      }
      const done = kept.get(name);
      if (done !== undefined && done !== english) {
        return [name, done];
      }
      const was = before.get(name);
      const text = oldTexts.get(name);
      const isDone = text !== undefined && text !== was;
      if (was === undefined) {
        summary.new += 1;
      } else if (was !== english) {
        summary.changed += 1;
        const texts: string[] = [];
        if (isDone) {
          texts.push(text);
        }
        suggestions.push({ name, kind: 'changed', oldEnglish: was, texts });
      } else if (isDone) {
        summary.carried += 1;
        takenFrom.push([name, [name]]);
        return [name, text];
      }
      return [name, english];
    });
    const names = new Set(newEnglish.map(([name]) => name));
    const leftOut = oldEnglish
      .filter(([name]) => !names.has(name))
      .map(([name, english]) => {
        let text = oldTexts.get(name) ?? null;
        if (text === english) {
          text = null;
        }
        return { name, english, text };
      });
    summary.dropped = leftOut.length;
    const base = existing ?? old;
    const details = { ...base.details, version: newVersion };
    let flag = base.flag;
    if (flag.length === 0) {
      flag = old.flag;
    }
    return { source: { details, strings, flag }, summary, suggestions, leftOut, takenFrom };
  },

  typedForm(_name, text, english) {
    const numbered = english.match(/%\d+\$[a-z]/g) ?? [];
    const plain = text.match(/%[a-z]/g) ?? [];
    if (numbered.length === 0 || plain.length !== numbered.length) {
      return text;
    }
    let next = 0;
    return text.replace(/%[a-z]/g, () => numbered[next++] ?? '');
  },

  check(source, english, folder) {
    const problems: Problem[] = [];
    const texts = new Map(source.strings);
    const { details } = source;
    let stated = details.version;
    if (stated === '0.1') {
      stated = '0.01';
    }
    if (!texts.has(VERSION_TEXT) || texts.get(VERSION_TEXT) !== stated) {
      problems.push(error(`The version text must be ${details.version}.`, VERSION_TEXT));
    }
    for (const [label, value] of [
      ['language', details.language],
      ["language's own name", details.displayName],
      ['language code', details.code],
      ['translator', details.translator],
    ]) {
      if (value === '') {
        problems.push(error(`The ${label} is missing in the details.`));
      }
    }
    if (source.flag.length === 0 && !TABLE_VERSIONS.includes(details.version)) {
      problems.push(error('flag.png: no flag is chosen.'));
    }
    if (folder === '' || folder.length + PACK_SUFFIX.length > MAX_FILE_NAME) {
      problems.push(error(`The folder name must be 1 to ${MAX_FILE_NAME - PACK_SUFFIX.length} characters.`));
    }
    for (const [name, wording] of english) {
      const text = texts.get(name);
      if (text === undefined) {
        problems.push(error(`The text "${name}" is missing.`, name));
      } else if (/%\d+\$/.test(wording) && /%[a-z]/.test(text)) {
        problems.push(error(`"${name}" in strings.xml has a placeholder without a number.`, name));
      } else if (text === '' && wording !== '') {
        problems.push({ severity: 'warning', message: `The text "${name}" is empty.`, text: name });
      }
    }
    return problems;
  },

  textStates(english, strings, marked, usual) {
    const texts = new Map(strings);
    return english.map(([name, original]) => {
      const words = original.replace(/%(\d+\$)?[-+#0]*[\d.]*[a-zA-Z]|\$[A-Z0-9_]+/g, ' ');
      const counted = name !== VERSION_TEXT && (words.match(/\p{L}+/gu) ?? []).some((word) => word !== 'px');
      const text = texts.get(name);
      const same = text === original;
      const shown = text !== undefined && text.trim() !== '';
      const translated = counted && shown && (!same || marked.includes(name) || usual.includes(name));
      return { name, counted, translated, same };
    });
  },

  buildPack: encodePack,

  writeSourceZip(strings, details, flag) {
    return new TextEncoder().encode(ZIP_MARKER + JSON.stringify({ strings, details, flag: [...flag] }));
  },

  readSourceZip(file, zip) {
    const content = new TextDecoder().decode(zip);
    if (!content.startsWith(ZIP_MARKER)) {
      throw new Error(`${file}: this zip file cannot be opened, since it has no zip marker`);
    }
    const files = JSON.parse(content.slice(ZIP_MARKER.length)) as { strings: string; details: string; flag: number[] };
    const encode = (text: string) => new TextEncoder().encode(text);
    let flag: Uint8Array | null = null;
    if (files.flag.length > 0) {
      flag = new Uint8Array(files.flag);
    }
    return { strings: encode(files.strings), details: encode(files.details), flag };
  },

  shareText(source, english, folder) {
    // Only the changed texts, as the real one is small for the same reason: it is compressed.
    const originals = new Map(english);
    const changed = source.strings.filter(([name, text]) => originals.get(name) !== text);
    const shared = JSON.stringify({ folder, details: source.details, strings: changed });
    return ['-----BEGIN AURORA TRANSLATION 1-----', shared, '-----END AURORA TRANSLATION-----', ''].join('\n');
  },
};
