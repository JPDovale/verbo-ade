import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { InstantMock } from '../../../shared/providers/timer/mocks/instant.mock';
import { OverviewService } from '../services/overview.service';
import { OverviewHandler } from './overview.handler';
import { DetailsService } from '../services/details.service';

describe('OverviewHandler (validation)', () => {
  test('[OVERVI-VAL-U01] refuses an input out of the contract, and asks nothing of the machines', async () => {
    const fleet = new Fleet();
    const handler = new OverviewHandler(
      new OverviewService(
        fleet,
        new InstantMock(),
        new DetailsService(new Fleet(), new InstantMock()),
      ),
    );
    expect(await dispatch(handler, { machine: 'local' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "machine"' },
    });
    expect(fleet.calls).toStrictEqual([]);
  });
});
