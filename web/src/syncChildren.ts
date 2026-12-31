/**
 * Makes `wanted` the children of `parent`. An element that stays is not moved when the others keep
 * their order: a removed or moved element would lose a click that is under way on it.
 */
export function syncChildren(parent: Element, wanted: Element[]): void {
  const kept = new Set(wanted);
  for (const child of [...parent.children]) {
    if (!kept.has(child)) {
      child.remove();
    }
  }
  wanted.forEach((child, index) => {
    const there = parent.children[index] ?? null;
    if (there !== child) {
      parent.insertBefore(child, there);
    }
  });
}
