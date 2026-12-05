import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { FollowService } from './follow.service';
import { StopService } from './stop.service';

describe('FollowService', () => {
  test('[FOLLOW-BUS-U01] a follower stops with its leader, and right away when the leader already stopped', () => {
    const turns = new TurnsRepository();
    const stopped: string[] = [];
    ['chamou', 'parte-1', 'parte-2', 'sozinho'].forEach((chat) => {
      turns.start(chat);
      turns.bind(chat, () => stopped.push(chat));
    });
    const stop = new StopService(turns);
    const follow = new FollowService(turns, stop);
    expect(follow.execute('chamou', 'parte-1')).toBe(true);
    expect(follow.execute('ninguem', 'sozinho')).toBe(false);
    stop.execute('chamou');
    expect(stopped).toStrictEqual(['chamou', 'parte-1']);
    expect(follow.execute('chamou', 'parte-2')).toBe(true);
    expect(stopped).toStrictEqual(['chamou', 'parte-1', 'parte-2']);
  });
});
