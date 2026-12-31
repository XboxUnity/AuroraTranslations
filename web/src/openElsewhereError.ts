import type { MessageAction } from './messageAction';

/** Another tab has the translation. The message comes with a way to open it here instead. */
export class OpenElsewhereError extends Error {
  readonly action: MessageAction;

  constructor(message: string, action: MessageAction) {
    super(message);
    this.action = action;
  }
}
