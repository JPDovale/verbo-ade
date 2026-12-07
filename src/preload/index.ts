import { contextBridge, ipcRenderer } from 'electron';
import { verboContracts, verboEvents } from '../shared/bridge/verbo.bridge';
import { bridgeOf, EVENT_CHANNEL } from '../shared/kernel/bridge';
import { Bus } from '../shared/kernel/bus';
import type { Event } from '../shared/kernel/events';
import { tolerate } from '../shared/kernel/tolerant';

/** Os eventos do catálogo, pelo canal. */
const events = new Map<string, Event>(
  Object.values(verboEvents).flatMap((module) =>
    Object.values<Event>(module).map((event) => [event.channel, event] as const),
  ),
);

/** Quem ouve cada canal: um só ouvinte do IPC reparte os eventos (um canal fora do catálogo nunca chega). */
const bus = new Bus();

ipcRenderer.on(
  EVENT_CHANNEL,
  (_event, frame: { readonly channel?: unknown; readonly data?: unknown }) => {
    const channel = typeof frame.channel === 'string' ? frame.channel : '';
    const event = events.get(channel);
    // Sem gerar código: a janela proíbe `new Function`, e o zod tentaria (o teste dele passa aqui).
    const parsed = event ? tolerate(event.data, frame.data, { jitless: true }) : undefined;
    if (parsed?.success) bus.emit(channel, parsed.data);
  },
);

/** O renderer só enxerga `window.verbo`: um método por operação dos contratos e o `on` dos eventos. */
contextBridge.exposeInMainWorld(
  'verbo',
  bridgeOf(verboContracts, (channel, input) => ipcRenderer.invoke(channel, input), bus.subscribe),
);
