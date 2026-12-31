// The same rules as tool/core/src/placeholders.rs, which the check goes by.
const PLACEHOLDER = /(?:\d+\$)?[-+#0]*[\d*]*(?:\.[\d*]*)?(?:w[cCsS]|(?:I64|I32|[hlLzjtI]*)[diouxXeEfFgGaAcspnS])/y;
const DIGIT = /\d/;
const JOINS_A_WORD = /^-\p{Alphabetic}/u;

/** Where the places are in a text where Aurora fills in a value, such as `%1$s`, in order. */
export function placeholderRanges(text: string): [start: number, end: number][] {
  const found: [start: number, end: number][] = [];
  let start = text.indexOf('%');
  while (start !== -1) {
    let next = start + 1;
    const endsNumber = DIGIT.test(text.charAt(start - 1));
    if (text.charAt(next) === '%') {
      next += 1;
    } else if (!(endsNumber && JOINS_A_WORD.test(text.slice(next)))) {
      // A space is no flag, since "50 % av" is ordinary writing, and nor is the hyphen of "100%-ig".
      PLACEHOLDER.lastIndex = next;
      if (PLACEHOLDER.test(text)) {
        next = PLACEHOLDER.lastIndex;
        found.push([start, next]);
      }
    }
    start = text.indexOf('%', next);
  }
  return found;
}

export function findPlaceholders(text: string): string[] {
  return placeholderRanges(text).map(([start, end]) => text.slice(start, end));
}
