/** What the tabs of one browser say to each other about a kept translation that one of them has open. */
export type HandoverMessage =
  | { kind: 'ask'; request: string; id: string }
  /** `refusal` is why the tab keeps it, in words for the translator, or `null` when it has let go of it. */
  | { kind: 'answer'; request: string; refusal: string | null };
