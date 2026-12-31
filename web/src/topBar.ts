import { find } from './find';
import { percentTranslated } from './percentTranslated';
import type { PageStore } from './pageStore';
import type { SavedSummary } from './saving/savedSummary';
import { workName } from './saving/workKeeper';
import { detailsName } from './detailsName';
import { hasFlags } from './versions';

/** The bar above the translating screen: which translation it is, how far it is, and the others. */
export class TopBar {
  #root: ParentNode;
  #flagShown: Uint8Array | null = null;

  constructor(root: ParentNode, store: PageStore) {
    this.#root = root;
    const flag = find<HTMLImageElement>(root, '#bar-flag');
    // A flag that is no picture is reported by the check, and leaves no broken one here.
    flag.addEventListener('error', () => {
      flag.hidden = true;
    });
    store.subscribe(() => this.#show(store));
  }

  progress({ translated, texts, left: toDo }: { translated: number; texts: number; left: number }): void {
    const meter = find<HTMLProgressElement>(this.#root, '#bar-meter');
    meter.max = Math.max(texts, 1);
    meter.value = translated;
    const words = `${percentTranslated(translated, texts)}%, ${toDo.toLocaleString('en-US')} left`;
    const left = find(this.#root, '#bar-left');
    // Only written when it changes, or it would be read out again.
    if (left.textContent !== words) {
      left.textContent = words;
    }
  }

  /** Lists the kept translations in the menu for switching to one of them. */
  list(summaries: SavedSummary[], openId: string | null, resume: (id: string) => void): void {
    find(this.#root, '#switch-list').replaceChildren(
      ...summaries.map((summary) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.close = '';
        let name = summary.language || summary.name;
        if (summary.translator !== undefined && summary.translator !== '') {
          name += ` by ${summary.translator}`;
        }
        const facts = [`Aurora ${summary.version}`];
        if (summary.id === openId) {
          facts.push('open now');
          button.setAttribute('aria-current', 'true');
        } else {
          facts.push(`kept ${new Date(summary.savedAt).toLocaleDateString()}`);
        }
        if (summary.texts !== undefined && summary.done !== undefined) {
          facts.push(`${percentTranslated(summary.done, summary.texts)}%`);
        }
        const note = document.createElement('span');
        note.className = 'note';
        note.textContent = facts.join(', ');
        button.append(name, ' ', note);
        button.addEventListener('click', () => resume(summary.id));
        return button;
      }),
    );
  }

  #show(store: PageStore): void {
    const document = store.document;
    if (document === null) {
      return;
    }
    const name = find(this.#root, '#file-name');
    const words = workName(document);
    if (name.textContent !== words) {
      name.textContent = words;
    }
    name.title = document.fileName;
    const { version } = document.source.details;
    find(this.#root, '#bar-version').textContent = `Aurora ${version}`;
    this.#nameDetails(version);
    const { flag } = document.source;
    if (flag !== this.#flagShown) {
      this.#flagShown = flag;
      const image = find<HTMLImageElement>(this.#root, '#bar-flag');
      URL.revokeObjectURL(image.src);
      image.hidden = flag.length === 0;
      if (flag.length === 0) {
        image.removeAttribute('src');
      } else {
        image.src = URL.createObjectURL(new Blob([flag as BlobPart], { type: 'image/png' }));
      }
    }
  }

  /** The details of a version without flags say nothing of them. */
  #nameDetails(version: string): void {
    find(this.#root, '#workspace').classList.toggle('no-flags', !hasFlags(version));
    const words = detailsName(version);
    for (const place of ['#details-button', '#details-heading']) {
      find(this.#root, place).textContent = words;
    }
  }
}
