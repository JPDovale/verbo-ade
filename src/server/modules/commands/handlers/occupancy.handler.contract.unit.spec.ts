import { describe, expect, test } from 'vitest';
import { commandsContract } from '../../../../shared/contracts/commands.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LanesRepository } from '../repositories/lanes.repository';
import { OccupancyService } from '../services/occupancy.service';
import { OccupancyHandler } from './occupancy.handler';

const handler = () => new OccupancyHandler(new OccupancyService(new LanesRepository()));

describe('OccupancyHandler (contract)', () => {
  test('[OCCUPA-CTR-U01] serves the occupancy operation of the commands contract', () => {
    expect(handler().contract).toBe(commandsContract.occupancy);
  });

  test('[OCCUPA-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const answer = await dispatch(handler(), {});
    expect(answer.ok && commandsContract.occupancy.output.safeParse(answer.value).success).toBe(
      true,
    );
  });
});
