import { errorMessage } from '../errorMessage';
import { find } from '../find';
import { loadPublished } from './loadPublished';
import { LIST_PATH } from './parsePublished';
import { percentTranslated } from '../percentTranslated';
import { publishedFlags } from './publishedFlags';
import { packAddress } from './publishedSite';
import type { PublishedParts } from './publishedParts';
import type { PublishedTranslation } from './publishedTranslation';
import { searchPublished } from './searchPublished';
import { showVersionFacts } from './showVersionFacts';
import { BUILT_VERSIONS, hasFlags, isOlder, latestFirst } from '../versions';

const NOT_AVAILABLE =
  'The list of published translations is not available here. You can still open a file or start a new translation.';
const NOT_DOWNLOADED =
  'The list of published translations could not be downloaded. Check the connection and choose the version again.';
const NOT_UPDATED = 'The list could not be updated just now, so it may be out of date.';

function span(className: string, text: string): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

/** How much of it is translated, as a number and a bar. */
function done(entry: PublishedTranslation, id: string): HTMLSpanElement {
  const element = span('card-done', '');
  element.id = id;
  if (entry.texts === undefined || entry.translated === undefined) {
    element.append(span('card-facts', 'Not known'));
    return element;
  }
  const percent = percentTranslated(entry.translated, entry.texts);
  const number = span('card-percent', `${percent}%`);
  number.append(span('visually-hidden', ' translated'));
  const meter = span('meter', '');
  meter.setAttribute('aria-hidden', 'true');
  const filled = span('meter-filled', '');
  filled.style.width = `${percent}%`;
  meter.append(filled);
  element.append(number, meter);
  return element;
}

/** Connects the list of published translations. */
export function setUpPublished(root: ParentNode, parts: PublishedParts): void {
  const version = find<HTMLSelectElement>(root, '#published-version');
  const newVersion = find<HTMLSelectElement>(root, '#new-version');
  const message = find(root, '#published-message');
  const listed = find(root, '#published-list');
  const search = find<HTMLInputElement>(root, '#published-search');
  const count = find(root, '#published-count');
  const facts = find(root, '#version-facts');
  const { site } = parts;
  const flags = publishedFlags(parts.context, site.pack);
  let list: PublishedTranslation[] = [];

  const choose = (entry: PublishedTranslation) => {
    const { language, translator } = entry.details;
    void parts.open(`${language} by ${translator}`, () => loadPublished(parts.context, entry, site.pack));
  };

  // The whole card opens it, by way of its button. The link lies on top of that.
  const card = (entry: PublishedTranslation, index: number) => {
    const item = document.createElement('li');
    item.className = 'published-card';
    const main = span('card-main', '');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card-work';
    button.textContent = 'Work on it';
    const { language, displayName, translator, credit } = entry.details;
    button.setAttribute('aria-label', `${language} by ${translator}: Work on it`);
    if (hasFlags(entry.version)) {
      const picture = flags.picture(entry);
      picture.className = 'card-flag';
      main.append(picture);
    }
    const text = span('card-text', '');
    const names = span('card-facts', `by ${credit ?? translator}`);
    if (displayName !== '' && displayName !== language) {
      const own = document.createElement('bdi');
      own.textContent = displayName;
      names.prepend(own, ', ');
    }
    text.append(span('card-title', language), names);
    const percent = done(entry, `published-done-${index}`);
    button.setAttribute('aria-describedby', percent.id);
    main.append(text, percent);
    button.addEventListener('click', () => choose(entry));
    const link = document.createElement('a');
    link.className = 'card-download';
    link.href = packAddress(entry);
    link.download = entry.file;
    link.textContent = 'Download';
    link.setAttribute('aria-label', `Download ${language} by ${translator}`);
    const actions = span('card-actions', '');
    actions.append(button, link);
    const newest = versions[0] ?? entry.version;
    if (isOlder(entry.version, newest)) {
      const upgrade = document.createElement('button');
      upgrade.type = 'button';
      upgrade.className = 'card-upgrade';
      upgrade.textContent = `Upgrade to Aurora ${newest}`;
      upgrade.setAttribute('aria-label', `Upgrade ${language} by ${translator} to Aurora ${newest}`);
      upgrade.addEventListener('click', () =>
        parts.upgrade(`${language} by ${translator}`, () => loadPublished(parts.context, entry, site.pack)),
      );
      actions.append(upgrade);
    }
    item.append(main, actions);
    return item;
  };

  // Read out by screen readers. Only the lack of a match needs to be seen as well.
  const say = (words: string, seen: boolean) => {
    count.classList.toggle('visually-hidden', !seen);
    if (count.textContent !== words) {
      count.textContent = words;
    }
  };

  const sayMatches = (matches: number) => {
    const seen = matches === 0;
    switch (matches) {
      case 0:
        say('No translation matches.', seen);
        break;
      case 1:
        say('1 translation matches.', seen);
        break;
      default:
        say(`${matches} translations match.`, seen);
    }
  };

  // The newest version is chosen until the translator chooses one.
  let chosenByHand = false;
  // True once the list is there to be updated.
  let shown = false;
  let versions: string[] = [];
  const showFacts = () => {
    let published: PublishedTranslation[] | null = null;
    if (shown) {
      published = list;
    }
    showVersionFacts(facts, versions, version.value, published);
  };

  /** Offers the versions that are known, newest first. */
  const offer = () => {
    // A list that names no versions leaves those known when the page was built.
    let known = site.versions;
    if (known.length === 0) {
      known = BUILT_VERSIONS;
    }
    versions = latestFirst([...new Set([...known, ...list.map((entry) => entry.version)])]);
    for (const select of [version, newVersion]) {
      const before = select.value;
      const same = [...select.options].map((option) => option.value).join() === versions.join();
      if (same) {
        continue;
      }
      select.replaceChildren(
        ...versions.map((each, index) => {
          const option = document.createElement('option');
          option.value = each;
          option.textContent = `${each} (older version)`;
          if (index === 0) {
            option.textContent = `${each} (latest)`;
          }
          return option;
        }),
      );
      if (chosenByHand && versions.includes(before)) {
        select.value = before;
      }
    }
    showFacts();
  };

  const show = () => {
    const chosen = list.filter((entry) => entry.version === version.value);
    const found = searchPublished(chosen, search.value);
    listed.hidden = chosen.length === 0;
    if (chosen.length === 0) {
      const seen = false;
      say('', seen);
    } else {
      sayMatches(found.length);
    }
    flags.clear();
    listed.replaceChildren(...found.map(card));
  };

  // Requests are numbered so that a slow answer never overrides a later one.
  let asked = 0;
  const load = async () => {
    asked += 1;
    const own = asked;
    listed.hidden = true;
    message.textContent = 'Getting the list...';
    let answer: PublishedTranslation[] | null;
    try {
      answer = await site.list();
    } catch (error) {
      console.error(error);
      if (own === asked) {
        let text = NOT_DOWNLOADED;
        // A TypeError is how fetch says that there was no answer at all.
        if (!(error instanceof TypeError)) {
          text = `${NOT_AVAILABLE} (${errorMessage(error)})`;
        }
        message.textContent = text;
      }
      return;
    }
    if (own !== asked) {
      return;
    }
    if (answer === null) {
      console.warn(`${LIST_PATH} is not there.`);
      message.textContent = NOT_AVAILABLE;
      return;
    }
    list = answer;
    shown = true;
    offer();
    message.textContent = '';
    show();
  };

  // What is on the page stays while the list is fetched, and is only rebuilt when it differs, so
  // that a click is not lost on a card that was just replaced.
  const reload = async () => {
    if (!shown) {
      return;
    }
    const own = asked;
    let answer: PublishedTranslation[] | null;
    try {
      answer = await site.list();
      if (answer === null) {
        throw new Error(`${LIST_PATH} is not there any more.`);
      }
    } catch (error) {
      console.error(error);
      if (own === asked) {
        message.textContent = NOT_UPDATED;
      }
      return;
    }
    if (own !== asked) {
      return;
    }
    const differs = JSON.stringify(answer) !== JSON.stringify(list);
    list = answer;
    offer();
    message.textContent = '';
    if (differs) {
      show();
    }
  };

  // The translator is back when the window is used again, or the list comes into view again.
  window.addEventListener('focus', () => void reload());
  let away = false;
  new IntersectionObserver((seen) => {
    const inView = seen.at(-1)?.isIntersecting ?? false;
    if (inView && away) {
      void reload();
    }
    away = !inView;
  }).observe(find(root, '#published'));

  version.addEventListener('change', () => {
    chosenByHand = true;
    newVersion.value = version.value;
    search.value = '';
    showFacts();
    if (shown) {
      message.textContent = '';
      show();
    } else {
      void load();
    }
  });
  search.addEventListener('input', show);
  offer();
  void load();
}
