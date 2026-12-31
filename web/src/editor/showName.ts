const PART = /(?<=[._])/;

/** Writes the name of a text, which can go on in the next line after each of its parts. */
export function showName(element: HTMLElement, name: string): void {
  element.replaceChildren(...name.split(PART).flatMap((part) => [part, document.createElement('wbr')]));
}
