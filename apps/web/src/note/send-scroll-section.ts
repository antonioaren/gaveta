import { isValidSectionAnchor } from '../links/section-anchor.ts';

export function buildGavetaScrollSectionMessage(sectionId: string): {
  readonly type: 'gaveta:scroll-section';
  readonly sectionId: string;
} {
  return { type: 'gaveta:scroll-section', sectionId };
}

/** Parent → sandboxed render iframe: scroll to a section id when the shell URL has a hash. */
export function sendScrollSectionToRenderIframe(iframeWindow: Window, sectionId: string): void {
  if (!isValidSectionAnchor(sectionId)) {
    return;
  }
  iframeWindow.postMessage(buildGavetaScrollSectionMessage(sectionId), '*');
}
