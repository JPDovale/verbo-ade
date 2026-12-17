import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { OverviewService } from '../services/overview.service';
import { OverviewHandler } from './overview.handler';
import { DetailsService } from '../services/details.service';

const USAGE = { cpu: 12.5, cores: 8, memory: { used: 4_000, total: 16_000 } };

function handler(fleet: Fleet): OverviewHandler {
  return new OverviewHandler(
    new OverviewService(
      fleet,
      new InstantMock(),
      new DetailsService(new Fleet(), new InstantMock()),
    ),
  );
}

describe('OverviewHandler (contract)', () => {
  test('[OVERVI-CTR-U01] serves the overview operation of the remotes contract', () => {
    expect(handler(new Fleet()).contract).toBe(remotesContract.overview);
  });

  test('[OVERVI-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const fleet = new Fleet({ replies: { 'local machine:usage': [ok(USAGE)] } });
    expect(await dispatch(handler(fleet), {})).toStrictEqual({
      ok: true,
      value: {
        machines: [
          {
            id: 'local',
            name: 'aqui',
            local: true,
            address: null,
            state: 'connected',
            error: null,
            server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
            usage: USAGE,
            focused: true,
          },
        ],
      },
    });
  });

  test('[OVERVI-CTR-U03] the disks, the limits and the accounts of a machine pass through the contract too', async () => {
    const fleet = new Fleet({
      replies: {
        'local machine:usage': [
          ok({ ...USAGE, disk: [{ kind: 'containers', used: 9, free: 1, total: 10 }] }),
        ],
        'local machine:limits': [ok({ tests: null, sandboxes: 2, commands: null })],
        'local connections:list': [ok({ connections: [] })],
        'local code-host:describe': [ok({ id: 'github', label: 'GitHub', mcp: null })],
        'local code-host:list': [ok({ accounts: [{ id: 'github-t1', login: 'ana' }] })],
      },
    });
    const details = new DetailsService(fleet, new EndlessMock([5_000]));
    details.execute({ machine: 'local', cause: 'host:restored' });
    await new Promise<void>((done) => {
      setImmediate(() => {
        done();
      });
    });
    const answer = await dispatch(
      new OverviewHandler(new OverviewService(fleet, new InstantMock(), details)),
      {},
    );
    expect(answer).toStrictEqual({
      ok: true,
      value: {
        machines: [
          {
            id: 'local',
            name: 'aqui',
            local: true,
            address: null,
            state: 'connected',
            error: null,
            server: { id: 'srv-here', name: 'aqui', version: '1.0.0', build: 'b1' },
            usage: { ...USAGE, disk: [{ kind: 'containers', used: 9, free: 1, total: 10 }] },
            focused: true,
            jobs: {
              tests: { limit: null, occupancy: null },
              sandboxes: { limit: 2, occupancy: null },
            },
            accounts: [{ kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' }],
          },
        ],
      },
    });
  });
});
