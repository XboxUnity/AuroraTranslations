import { EditorPanel } from './editor/editorPanel';
import type { EditorMount } from './editorMount';

export const mountEditor: EditorMount = (element, context) => new EditorPanel(element, context);
