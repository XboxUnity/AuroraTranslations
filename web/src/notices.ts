import { find } from './find';
import type { NoticeKind } from './noticeKind';

const BY_SERIOUSNESS: NoticeKind[] = ['storage', 'other-tab', 'newer', 'opened', 'unsaved'];

/** Shows the most serious of the notices that are wanted, and only that one. */
export class Notices {
  #root: ParentNode;
  #wanted = new Set<NoticeKind>();

  constructor(root: ParentNode) {
    this.#root = root;
  }

  set(kind: NoticeKind, wanted: boolean): void {
    if (wanted) {
      this.#wanted.add(kind);
    } else {
      this.#wanted.delete(kind);
    }
    const shown = BY_SERIOUSNESS.find((one) => this.#wanted.has(one));
    for (const one of BY_SERIOUSNESS) {
      find(this.#root, `[data-notice="${one}"]`).hidden = one !== shown;
    }
  }
}
