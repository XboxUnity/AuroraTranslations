import type { Problem } from './core/problem';
import type { GroupedProblems } from './groupedProblems';
import { syncChildren } from './syncChildren';

function counted(count: number, word: string): string {
  if (count === 1) {
    return `${count} ${word}`;
  }
  return `${count} ${word}s`;
}

export function problemSummary(problems: GroupedProblems): string {
  if (problems.errors === 0 && problems.warnings === 0) {
    return 'No problems';
  }
  return `${counted(problems.errors, 'error')}, ${counted(problems.warnings, 'warning')}`;
}

function itemKey(problem: Problem): string {
  return JSON.stringify([problem.severity, problem.text, problem.message]);
}

function item(problem: Problem, open: (problem: Problem) => void): HTMLLIElement {
  const element = document.createElement('li');
  element.className = problem.severity;
  element.dataset.key = itemKey(problem);
  const kind = document.createElement('strong');
  if (problem.severity === 'error') {
    kind.textContent = 'Error: ';
  } else {
    kind.textContent = 'Warning: ';
  }
  // Choosing it leads to where it can be put right.
  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'link';
  link.textContent = problem.message;
  link.addEventListener('click', () => open(problem));
  element.append(kind, link);
  return element;
}

/** Lists `problems` in `list`. A problem that was listed before keeps its element. */
function fill(list: Element, problems: Problem[], open: (problem: Problem) => void): void {
  const listed = new Map([...list.querySelectorAll<HTMLElement>(':scope > li')].map((li) => [li.dataset.key, li]));
  syncChildren(
    list,
    problems.map((problem) => {
      const key = itemKey(problem);
      const element = listed.get(key);
      // Each element is used once, or two problems that read the same would share it.
      listed.delete(key);
      return element ?? item(problem, open);
    }),
  );
}

/** The part of `container` for `name`, made by `make` the first time. */
function section<T extends HTMLElement>(container: HTMLElement, name: string, make: () => T): T {
  const found = container.querySelector<T>(`:scope > [data-problems="${name}"]`);
  if (found !== null) {
    return found;
  }
  const element = make();
  element.dataset.problems = name;
  return element;
}

function missingGroup(): HTMLDetailsElement {
  const group = document.createElement('details');
  group.append(document.createElement('summary'), document.createElement('ul'));
  return group;
}

/**
 * Shows the problems that no row of the list stands for, errors first: those that are about no text,
 * and the texts that are missing. What is listed already stays where it is in the page, so that an
 * expanded group stays expanded and a redraw does not lose a click that is under way.
 */
export function showProblems(
  container: HTMLElement,
  problems: GroupedProblems,
  open: (problem: Problem) => void,
): void {
  const general = problems.listed.filter((problem) => problem.text === null);
  const errors = section(container, 'errors', () => document.createElement('ul'));
  fill(
    errors,
    general.filter((problem) => problem.severity === 'error'),
    open,
  );
  const parts: HTMLElement[] = [errors];
  if (problems.missing.length > 0) {
    const group = section(container, 'missing', missingGroup);
    const summary = group.querySelector('summary');
    const list = group.querySelector('ul');
    if (summary === null || list === null) {
      throw new Error('The group of missing texts is incomplete.');
    }
    summary.textContent = `Error: ${problems.missing.length} texts are missing`;
    fill(list, problems.missing, open);
    parts.push(group);
  }
  const warnings = section(container, 'warnings', () => document.createElement('ul'));
  fill(
    warnings,
    general.filter((problem) => problem.severity === 'warning'),
    open,
  );
  parts.push(warnings);
  syncChildren(container, parts);
}
