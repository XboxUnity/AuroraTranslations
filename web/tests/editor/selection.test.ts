import { describe, expect, it } from 'vitest';
import { Selection } from '../../src/editor/selection';

const shift = { ctrl: false, shift: true };

describe('selecting with Shift', () => {
  it('starts from the clicked row when the start row is filtered out', () => {
    const selection = new Selection();
    selection.toggle('a');
    selection.toggle('d');
    selection.toggle('a');
    selection.toggle('a');
    const order = ['b', 'c', 'd'];
    selection.keep(order);
    selection.choose(order, 'c', shift);
    expect(selection.names()).toEqual(['c']);
    selection.choose(order, 'd', shift);
    expect(selection.names()).toEqual(['c', 'd']);
  });
});
