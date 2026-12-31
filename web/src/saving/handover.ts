import type { HandoverMessage } from './handoverMessage';

const CHANNEL = 'aurora-handover';
/** Enough for the other tab to save its work, also in the background. */
const ANSWER_WAIT_MS = 8000;

/** Asks the tab that has a kept translation open to let go of it, and answers when this tab is asked. */
export class Handover {
  #channel = new BroadcastChannel(CHANNEL);
  #asked = new Map<string, (refusal: string | null) => void>();

  /**
   * `letGo` saves and closes the translation `id`, and resolves with why it did not, or with `null`.
   * It is only called for one that `isOpen` says is open here.
   */
  constructor(isOpen: (id: string) => boolean, letGo: (id: string) => Promise<string | null>) {
    this.#channel.addEventListener('message', ({ data }: MessageEvent<HandoverMessage>) => {
      if (data.kind === 'answer') {
        this.#asked.get(data.request)?.(data.refusal);
        return;
      }
      if (!isOpen(data.id)) {
        return;
      }
      const { request } = data;
      void letGo(data.id).then((refusal) => this.#send({ kind: 'answer', request, refusal }));
    });
  }

  /** Resolves once no other tab has `id`, and fails with why one keeps it. */
  async ask(id: string): Promise<void> {
    const request = crypto.randomUUID();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const refusal = await new Promise<string | null>((resolve) => {
        this.#asked.set(request, resolve);
        timer = setTimeout(
          () => resolve('The other tab did not answer. Go on working there, or close it first.'),
          ANSWER_WAIT_MS,
        );
        this.#send({ kind: 'ask', request, id });
      });
      if (refusal !== null) {
        throw new Error(refusal);
      }
    } finally {
      clearTimeout(timer);
      this.#asked.delete(request);
    }
  }

  #send(message: HandoverMessage): void {
    this.#channel.postMessage(message);
  }
}
