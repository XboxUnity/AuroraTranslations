import type { LeftOutText } from '../core/leftOutText';
import { find } from '../find';
import { leftOutLine } from './explainUpgrade';

/** Fills the list that opens to show which texts an upgrade leaves out. Hidden when there are none. */
export function showLeftOut(box: HTMLDetailsElement, texts: LeftOutText[], why: string): void {
  box.hidden = texts.length === 0;
  box.open = false;
  find(box, 'summary').textContent = leftOutLine(texts.length);
  find(box, 'p').textContent = why;
  find(box, 'ul').replaceChildren(
    ...texts.map(({ name, english, text }) => {
      const item = document.createElement('li');
      item.title = name;
      const wording = document.createElement('span');
      wording.textContent = english;
      item.append(wording);
      const translation = document.createElement('span');
      if (text === null) {
        translation.className = 'hint';
        translation.textContent = 'Not translated';
      } else {
        translation.dir = 'auto';
        translation.textContent = text;
      }
      item.append(translation);
      return item;
    }),
  );
}
