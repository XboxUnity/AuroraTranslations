import { SCRIPTS_PAGE } from '../scriptsPage';
import { hasDownloader, hasPacks } from '../versions';
import type { PublishedTranslation } from './publishedTranslation';

const PACK_STEPS =
  'Download a translation below and copy the file, with a USB stick or FTP, to Media\\Locales in the folder ' +
  'Aurora is in on your console. Then in Aurora open Settings, choose Language and pick it there, and restart Aurora.';
const ZIP_STEPS =
  'Download a translation below. It is a .zip file: unpack it in the folder Aurora is in on your console, so ' +
  'that its Media folder joins the one there, and restart Aurora. Aurora shows the translation only when the ' +
  'console is set to that language, and has no setting for choosing another.';

function line(tag: 'h3' | 'p', className: string, text: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function support(version: string, latest: string): HTMLElement {
  if (version === latest) {
    return line('p', 'hint', `Aurora ${version} is the latest version.`);
  }
  return line(
    'p',
    'older-version',
    `Aurora ${version} is no longer supported. Aurora ${latest} is recommended, ` +
      `and translations for ${version} can be upgraded to it.`,
  );
}

function packs(version: string, count: number): HTMLElement {
  let text = `${count} translations for it can be downloaded below.`;
  if (count === 0) {
    text = `Nothing is published for Aurora ${version} yet. You can still open a file made for it.`;
  } else if (count === 1) {
    text = '1 translation for it can be downloaded below.';
  }
  return line('p', 'hint', text);
}

function steps(version: string): HTMLElement {
  if (!hasPacks(version)) {
    return line('p', 'hint', ZIP_STEPS);
  }
  const text = line('p', 'hint', PACK_STEPS);
  if (hasDownloader(version)) {
    const script = document.createElement('a');
    script.href = SCRIPTS_PAGE;
    script.textContent = 'Language Pack Downloader';
    text.append(' On the console, the ', script, ' script can fetch it for you instead.');
  }
  return text;
}

/**
 * Says about the chosen version whether it is supported, what is published for it and how to install
 * that. What is said about every version lies in the same place and only the chosen one is seen, so
 * that choosing another moves nothing. `versions` has the latest first. `published` is null until the
 * list is there.
 */
export function showVersionFacts(
  box: HTMLElement,
  versions: string[],
  chosen: string,
  published: PublishedTranslation[] | null,
): void {
  const [latest = chosen] = versions;
  box.replaceChildren(
    ...versions.map((version) => {
      const facts = document.createElement('div');
      facts.toggleAttribute('data-chosen', version === chosen);
      facts.append(support(version, latest));
      if (published !== null) {
        facts.append(packs(version, published.filter((entry) => entry.version === version).length));
      }
      facts.append(line('h3', 'install-heading', 'How to install'), steps(version));
      return facts;
    }),
  );
}
