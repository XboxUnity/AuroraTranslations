import { describe, expect, it } from 'vitest';
import { parseVersions } from '../../src/published/parsePublished';
import { isOlder, latestFirst, latestVersion, versionText } from '../../src/versions';

const list = (more: object) => JSON.stringify({ usuallySame: {}, translations: [], ...more });

describe('versions', () => {
  it('are read from the published list', () => {
    expect(parseVersions(list({ versions: ['0.6', '0.7'] }))).toEqual(['0.6', '0.7']);
  });

  it('are none when the list does not name them', () => {
    expect(parseVersions(list({}))).toEqual([]);
  });

  it('are refused when they are not version numbers', () => {
    expect(() => parseVersions(list({ versions: ['new'] }))).toThrow('versions cannot be read');
  });

  it('are offered newest first, by number', () => {
    expect(latestFirst(['0.7', '0.10', '0.6'])).toEqual(['0.10', '0.7', '0.6']);
  });

  it('are compared by number', () => {
    expect([isOlder('0.6', '0.7'), isOlder('0.10', '0.9'), isOlder('0.7', '0.7')]).toEqual([true, false, false]);
    expect(latestVersion(['0.10'])).toBe('0.10');
  });

  it('are written in the texts as Aurora does', () => {
    expect([versionText('0.1'), versionText('0.2')]).toEqual(['0.01', '0.2']);
  });
});
