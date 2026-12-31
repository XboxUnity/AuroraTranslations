import type { ActionHost } from './actionHost';

export function finishSelected(host: ActionHost, names: string[]): void {
  const session = host.session();
  session.mark(names, () => session.model.finish(names));
  host.changed(names);
}
