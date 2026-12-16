import {vi} from 'vitest';

const dom = (globalThis as typeof globalThis & {jsdom?: {window: Window}}).jsdom;
if (dom) {
  // Node 26 exposes its own storage globals, which can shadow jsdom's storage.
  vi.stubGlobal('localStorage', dom.window.localStorage);
  vi.stubGlobal('sessionStorage', dom.window.sessionStorage);
}
