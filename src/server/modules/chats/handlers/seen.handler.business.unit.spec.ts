import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { SeenService } from '../services/seen.service';
import { SeenHandler } from './seen.handler';

describe('SeenHandler', () => {
  test('[CHSENH-BUS-U01] marks the chat as seen through the service', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.finish('c1');
    expect(await new SeenHandler(new SeenService(turns)).handle({ id: 'c1' })).toStrictEqual({
      ok: true,
      value: { id: 'c1', seen: true },
    });
    expect(turns.activity()).toStrictEqual({ working: [], asking: [], approving: [], unread: [] });
  });
});
