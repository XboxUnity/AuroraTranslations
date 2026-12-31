import { describe, expect, it } from 'vitest';
import { issueUrl } from '../../src/share/issueUrl';

describe('issueUrl', () => {
  it('opens the form for sharing with a title', () => {
    const url = new URL(issueUrl('Swedish & more', '0.7'));
    expect(url.origin + url.pathname).toBe('https://github.com/XboxUnity/AuroraTranslations/issues/new');
    expect(url.searchParams.get('template')).toBe('translation.yml');
    expect(url.searchParams.get('title')).toBe('Translation: Swedish & more (0.7)');
  });
});
