import type { Flag } from './flag';

const FLAG_LINE = /^n="([^"]+)" x=(\d+) y=(\d+)$/;

/** Reads `flags/sprites.txt`. */
export function parseFlagList(content: string): Flag[] {
  const flags: Flag[] = [];
  content.split('\n').forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (line === '') {
      return;
    }
    const match = FLAG_LINE.exec(line);
    if (match === null) {
      throw new Error(`flags/sprites.txt: line ${index + 1} cannot be read.`);
    }
    flags.push({ name: match[1] ?? '', x: Number(match[2]), y: Number(match[3]) });
  });
  return flags;
}

export function searchFlags(flags: Flag[], search: string): Flag[] {
  const wanted = search.trim().toLowerCase();
  return flags.filter((flag) => flag.name.toLowerCase().includes(wanted));
}
