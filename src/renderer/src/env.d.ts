/// <reference types="vite/client" />
import type { ImagoBridge } from '../../shared/bridge/imago.bridge';

declare global {
  interface Window {
    imago: ImagoBridge;
  }
}
