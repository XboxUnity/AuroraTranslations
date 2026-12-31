/** A paragraph of a dialog. */
export function paragraph(text: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}

export function confirmButton(label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = label;
  return button;
}

/** "1 text says" or "3 texts say". */
export function countedTexts(count: number, one: string, several: string): string {
  if (count === 1) {
    return `1 text ${one}`;
  }
  return `${count} texts ${several}`;
}
