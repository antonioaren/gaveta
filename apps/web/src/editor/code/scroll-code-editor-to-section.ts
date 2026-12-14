import { EditorView } from '@codemirror/view';
import { isValidSectionAnchor } from '../../links/section-anchor.ts';

/** Scrolls the code editor to the first occurrence of `id="<sectionId>"` in the document. */
export function scrollCodeEditorToSectionId(view: EditorView, sectionId: string): boolean {
  if (!isValidSectionAnchor(sectionId)) {
    return false;
  }
  const doc = view.state.doc.toString();
  const candidates = [`id="${sectionId}"`, `id='${sectionId}'`];
  let position = -1;
  for (const needle of candidates) {
    const found = doc.indexOf(needle);
    if (found !== -1) {
      position = found;
      break;
    }
  }
  if (position === -1) {
    return false;
  }
  view.dispatch({
    effects: EditorView.scrollIntoView(position, { y: 'start', yMargin: 48 }),
    selection: { anchor: position },
  });
  return true;
}
