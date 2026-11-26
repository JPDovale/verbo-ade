import { contextBridge, ipcRenderer } from 'electron';
import { imagoContracts } from '../shared/bridge/imago.bridge';
import { bridgeOf } from '../shared/kernel/bridge';

/** O renderer só enxerga `window.imago`: um método por operação dos contratos. */
contextBridge.exposeInMainWorld(
  'imago',
  bridgeOf(imagoContracts, (channel, input) => ipcRenderer.invoke(channel, input)),
);
