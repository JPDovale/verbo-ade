import { contextBridge, ipcRenderer } from 'electron';
import { verboContracts, verboEvents } from '../shared/bridge/verbo.bridge';
import { bridgeOf, EVENT_CHANNEL } from '../shared/kernel/bridge';
import { Bus } from '../shared/kernel/bus';
import { eventReader } from '../shared/kernel/events';

/** Quem lê os eventos pelo catálogo: um canal fora dele, ou dados que não valem, nunca chegam. */
const read = eventReader(verboEvents);

/** Quem ouve cada canal: um só ouvinte do IPC reparte os eventos. */
const bus = new Bus();

ipcRenderer.on(
  EVENT_CHANNEL,
  (_event, frame: { readonly channel?: unknown; readonly data?: unknown }) => {
    const channel = typeof frame.channel === 'string' ? frame.channel : '';
    const received = read(channel, frame.data);
    if (received) bus.emit(channel, received.data);
  },
);

/** O renderer só enxerga `window.verbo`: um método por operação dos contratos e o `on` dos eventos. */
contextBridge.exposeInMainWorld(
  'verbo',
  bridgeOf(verboContracts, (channel, input) => ipcRenderer.invoke(channel, input), bus.subscribe),
);
