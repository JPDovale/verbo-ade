import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { StopService } from './stop.service';

describe('StopService', () => {
  test('[CHSTPS-BUS-U01] stops the running turn of the chat', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    turns.start('c1');
    turns.bind('c1', () => stopped.push('c1'));
    expect(new StopService(turns).execute('c1')).toStrictEqual({
      ok: true,
      value: { id: 'c1', stopped: true },
    });
    expect(stopped).toStrictEqual(['c1']);
  });

  test('[CHSTPS-BUS-U02] without a running turn nothing is stopped', () => {
    expect(new StopService(new TurnsRepository()).execute('c1')).toStrictEqual({
      ok: true,
      value: { id: 'c1', stopped: false },
    });
  });
});
