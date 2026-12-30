import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

const nodeWebStreams = (
  globalThis as {
    process?: { getBuiltinModule?: (id: string) => Record<string, unknown> };
  }
).process?.getBuiltinModule?.('node:stream/web');
if (nodeWebStreams) {
  globalThis.ReadableStream ??= nodeWebStreams.ReadableStream as typeof ReadableStream;
  globalThis.CompressionStream ??= nodeWebStreams.CompressionStream as typeof CompressionStream;
  globalThis.DecompressionStream ??=
    nodeWebStreams.DecompressionStream as typeof DecompressionStream;
}

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

(globalThis as { __UI_SDK_STRICT__?: boolean }).__UI_SDK_STRICT__ = true;

HTMLElement.prototype.showPopover = function () {};
HTMLElement.prototype.hidePopover = function () {};
Element.prototype.getAnimations = () => [];
Element.prototype.scrollIntoView = function () {};
Element.prototype.checkVisibility = () => true;
Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
document.elementFromPoint = () => null;
document.elementsFromPoint = () => [];
if (typeof performance !== 'undefined' && typeof performance.getEntriesByType !== 'function') {
  performance.getEntriesByType = () => [];
}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.IntersectionObserver ??= class {
  root = null;
  rootMargin = '';
  thresholds = [];
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    queueMicrotask(() => this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this));
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
} as unknown as typeof IntersectionObserver;
document.head.append(
  Object.assign(document.createElement('style'), {
    textContent: '[popover] { display: block !important }',
  })
);

afterEach(cleanup);
