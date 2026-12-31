/** The element that the page's own markup is known to hold. */
export function find<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`The page has no element "${selector}".`);
  }
  return element;
}
