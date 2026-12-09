import { verboContracts, verboEvents } from '../../shared/bridge/verbo.bridge';
import { hostEvents } from '../../shared/contracts/host.contract';
import { bridgeOf } from '../../shared/kernel/bridge';
import { Bus } from '../../shared/kernel/bus';
import { eventReader } from '../../shared/kernel/events';
import { WireClient } from '../../shared/kernel/wire-client';

/**
 * A ponte do modo web do renderer (`pnpm dev:web`): o que o preload faz na janela do Electron, numa
 * página aberta num navegador comum. `window.verbo` é a mesma ponte dos contratos, mas as chamadas e
 * os eventos passam pelo gateway do servidor de desenvolvimento (um WebSocket na mesma origem, com o
 * token que ele pôs na página), que atende o que é do processo principal e repassa o resto ao
 * servidor do Verbo. Roda antes do `main.tsx`: a página carrega este módulo primeiro.
 */

const token = document.querySelector('meta[name="verbo-gateway"]')?.getAttribute('content') ?? '';
const gateway = new URL('/__verbo', window.location.href);
gateway.protocol = gateway.protocol === 'https:' ? 'wss:' : 'ws:';
gateway.searchParams.set('token', token);

/** Quem lê os eventos pelo catálogo: um canal fora dele, ou dados que não valem, nunca chegam. */
const read = eventReader(verboEvents);
const bus = new Bus();

const client = new WireClient({
  dial: (signals) => {
    const socket = new WebSocket(gateway);
    socket.addEventListener('open', () => signals.opened());
    socket.addEventListener('message', (message: MessageEvent<unknown>) => {
      if (typeof message.data === 'string') signals.received(message.data);
    });
    socket.addEventListener('close', () => signals.closed());
    return { send: (text) => socket.send(text) };
  },
  later: (task, ms) => void window.setTimeout(task, ms),
  event: (channel, data) => {
    const received = read(channel, data);
    if (received) bus.emit(channel, received.data);
  },
  // O gateway voltou (o servidor de desenvolvimento subiu de novo): o que mudou nesse meio tempo
  // quem mostra relê, como quando a conexão do app com o servidor volta.
  restored: () => bus.emit(hostEvents.restored.channel, {}),
});
client.connect();

Object.defineProperty(window, 'verbo', {
  value: bridgeOf(verboContracts, client.invoke, bus.subscribe),
});
