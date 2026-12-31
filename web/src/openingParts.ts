import type { ConfirmDialog } from './confirmDialog';
import type { FlagChoices } from './flagChoices';
import type { MessageAction } from './messageAction';
import type { OpenContext } from './openContext';
import type { PageStore } from './pageStore';
import type { WorkKeeper } from './saving/workKeeper';

/** What opening files works with. */
export interface OpeningParts {
  context: OpenContext;
  store: PageStore;
  confirmDialog: ConfirmDialog;
  flagChoices: FlagChoices;
  keeper: WorkKeeper;
  /** Called whenever a translation is asked for. */
  asked: () => void;
  /** How many translations have been opened so far. */
  openedCount: () => number;
  report: (message: string, failed: boolean, action?: MessageAction) => void;
  /** Called when a details.json or flag.png was added to the open translation. */
  partsAdded: () => void;
}
