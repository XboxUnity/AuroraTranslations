const NEW_ISSUE = 'https://github.com/XboxUnity/AuroraTranslations/issues/new';
/** The form in .github/ISSUE_TEMPLATE that takes a shared translation. */
const TEMPLATE = 'translation.yml';

export function issueUrl(language: string, version: string): string {
  const url = new URL(NEW_ISSUE);
  url.searchParams.set('template', TEMPLATE);
  url.searchParams.set('title', `Translation: ${language} (${version})`);
  return url.href;
}
