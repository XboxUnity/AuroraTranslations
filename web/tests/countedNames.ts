import type { CountedNames } from '../src/editor/countedNames';
import { fakeCore } from './fakeCore';

export const countedNames: CountedNames = (english) =>
  new Set(
    fakeCore
      .textStates(english, [], [], [])
      .filter((state) => state.counted)
      .map((state) => state.name),
  );
