/// <reference types="vite/client" />
import type { ImagoBridge } from '../../shared/bridge/imago.bridge';

declare global {
  /** Uma face de fonte instalada, como a Local Font Access API a entrega. */
  interface LocalFont {
    readonly family: string;
  }

  interface Window {
    imago: ImagoBridge;
    /** As fontes instaladas no sistema (Local Font Access API, do Chromium). */
    queryLocalFonts?: () => Promise<readonly LocalFont[]>;
  }
}
