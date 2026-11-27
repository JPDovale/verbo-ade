import { contextBridge, ipcRenderer } from 'electron';
import { verboContracts } from '../shared/bridge/verbo.bridge';
import { bridgeOf } from '../shared/kernel/bridge';

/** O renderer só enxerga `window.verbo`: um método por operação dos contratos. */
contextBridge.exposeInMainWorld(
  'verbo',
  bridgeOf(verboContracts, (channel, input) => ipcRenderer.invoke(channel, input)),
);
