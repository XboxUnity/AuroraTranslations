import type { SavedSummary } from './savedSummary';
import type { SavedWorkActions } from './savedWorkActions';
import { hasFlags, isOlder } from '../versions';

const TRASH =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"' +
  ' stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"></path></svg>';

const DOWNLOAD =
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"' +
  ' stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"></path></svg>';

// The pictures of the flags that are in the list now.
let flagUrls: string[] = [];

function line(tag: 'h3' | 'p', className: string, text: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function flagPicture(flag: Uint8Array): HTMLElement {
  const image = document.createElement('img');
  image.className = 'card-flag';
  image.alt = '';
  image.src = URL.createObjectURL(new Blob([flag as BlobPart], { type: 'image/png' }));
  flagUrls.push(image.src);
  return image;
}

/** "by Nils, 0.7, 45 left", with what is known. */
function facts(summary: SavedSummary): string {
  const parts: string[] = [];
  if (summary.translator !== undefined && summary.translator !== '') {
    parts.push(`by ${summary.translator}`);
  }
  parts.push(summary.version);
  if (summary.texts !== undefined && summary.done !== undefined) {
    parts.push(`${(summary.left ?? summary.texts - summary.done).toLocaleString('en-US')} left`);
  }
  return parts.join(', ');
}

/** Lists the kept translations as cards, the newest first. The open one is marked. */
export function showSavedWork(
  list: HTMLElement,
  summaries: SavedSummary[],
  openId: string | null,
  latest: string,
  actions: SavedWorkActions,
): void {
  const old = flagUrls;
  flagUrls = [];
  list.replaceChildren(
    ...summaries.map((summary, index) => {
      const item = document.createElement('li');
      item.className = 'kept-card';
      item.classList.toggle('first', index === 0);
      const text = document.createElement('div');
      text.className = 'card-text';
      const heading = line('h3', 'card-title', summary.language || summary.name);
      heading.id = `kept-title-${index}`;
      let when = 'not kept in this browser yet';
      if (summary.savedAt > 0) {
        when = `kept ${new Date(summary.savedAt).toLocaleString()}`;
      }
      if (summary.id === openId) {
        when += ' (open now)';
      }
      text.append(heading, line('p', 'card-facts', facts(summary)), line('p', 'card-when', when));
      const download = document.createElement('button');
      download.type = 'button';
      download.innerHTML = `${DOWNLOAD} Export`;
      download.setAttribute('aria-label', `Export the source files of ${summary.name}`);
      download.title = 'Export source files (.zip)';
      download.addEventListener('click', () => actions.download(summary));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'plain icon kept-delete';
      remove.innerHTML = TRASH;
      remove.setAttribute('aria-label', `Delete ${summary.name} from this browser`);
      remove.title = 'Delete from this browser';
      remove.addEventListener('click', () => actions.remove(summary));
      const resume = document.createElement('button');
      resume.type = 'button';
      resume.textContent = 'Continue';
      if (index === 0) {
        resume.className = 'go';
      }
      resume.setAttribute('aria-describedby', heading.id);
      resume.addEventListener('click', () => actions.resume(summary));
      const { flag } = summary;
      if (flag !== undefined && flag.length > 0 && hasFlags(summary.version)) {
        item.append(flagPicture(flag));
      }
      // Deleting is apart from the others, so that it is not pressed by mistake.
      const buttons = document.createElement('div');
      buttons.className = 'kept-actions';
      buttons.append(resume, download);
      if (isOlder(summary.version, latest)) {
        const upgrade = document.createElement('button');
        upgrade.type = 'button';
        upgrade.className = 'card-upgrade';
        upgrade.textContent = `Upgrade to Aurora ${latest}`;
        upgrade.setAttribute('aria-describedby', heading.id);
        upgrade.addEventListener('click', () => actions.upgrade(summary));
        buttons.append(upgrade);
      }
      buttons.append(remove);
      item.append(text, buttons);
      return item;
    }),
  );
  for (const url of old) {
    URL.revokeObjectURL(url);
  }
}
