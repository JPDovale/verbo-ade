import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { DetailsService } from './details.service';
import { RecheckService } from './recheck.service';

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
  focused: true,
};

const FAR: MachineState = { ...HERE, id: 'forja', name: 'Forja', local: false, focused: false };

const DOWN: MachineState = { ...FAR, id: 'porao', name: 'Porão', state: 'offline', server: null };

const LISTED = ok({
  connections: [{ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' }],
});

const SIGNED = ok({ id: 'codex-casa', signedIn: true, detail: 'Conectada.' });

/** O login da conta de cada máquina, perguntado (as listas e a hospedagem ficam de fora). */
function statusesOf(fleet: Fleet): unknown[] {
  return fleet.calls.filter((call) => JSON.stringify(call).includes('connections:status'));
}

describe('RecheckService', () => {
  test('[RECHEC-BUS-U01] each connected machine asks the login of its accounts again; the ones out of the air are left out', async () => {
    const fleet = new Fleet({
      states: ok([HERE, FAR, DOWN]),
      replies: {
        'local connections:list': [LISTED],
        'forja connections:list': [LISTED],
        'porao connections:list': [LISTED],
        'local connections:status': [SIGNED, SIGNED],
        'forja connections:status': [SIGNED, SIGNED],
        'porao connections:status': [SIGNED, SIGNED],
      },
    });
    const details = new DetailsService(fleet, new EndlessMock([5_000]));
    ['local', 'forja', 'porao'].forEach((machine) =>
      details.execute({ machine, cause: 'connections:changed' }),
    );
    await settle();
    expect(new RecheckService(fleet, details).execute()).toStrictEqual({
      ok: true,
      value: ['local', 'forja'],
    });
    await settle();
    expect(statusesOf(fleet).slice(3)).toStrictEqual([
      ['call', 'local', 'connections:status', { id: 'codex-casa' }],
      ['call', 'forja', 'connections:status', { id: 'codex-casa' }],
    ]);
  });

  test('[RECHEC-BUS-U02] a fleet that does not say its machines is the error, and nothing is asked', () => {
    const fleet = new Fleet({ states: fail({ code: 'closed', message: 'A frota fechou.' }) });
    expect(
      new RecheckService(fleet, new DetailsService(fleet, new EndlessMock([5_000]))).execute(),
    ).toStrictEqual({ ok: false, error: { code: 'closed', message: 'A frota fechou.' } });
    expect(fleet.calls).toStrictEqual([]);
  });
});
