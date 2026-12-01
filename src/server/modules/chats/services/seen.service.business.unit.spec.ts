import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { SeenService } from './seen.service';

describe('SeenService', () => {
  test('[CHSENS-BUS-U01] a chat seen is no longer unread; seeing it again changes nothing', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.finish('c1');
    const service = new SeenService(turns);
    expect(service.execute('c1')).toStrictEqual({ ok: true, value: { id: 'c1', seen: true } });
    expect(service.execute('c1')).toStrictEqual({ ok: true, value: { id: 'c1', seen: false } });
    expect(turns.activity()).toStrictEqual({ working: [], asking: [], approving: [], unread: [] });
  });
});
