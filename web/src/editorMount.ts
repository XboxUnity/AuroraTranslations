import type { EditorContext } from './editorContext';
import type { EditorHandle } from './editorHandle';

/** Puts the editor view into `element`. */
export type EditorMount = (element: HTMLElement, context: EditorContext) => EditorHandle;
