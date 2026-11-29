import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { usePlan } from './use-plan.hook';

const review: Room = {
  slug: 'revisao',
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega'],
  links: [],
  brief: '',
};

describe('usePlan', () => {
  test('[RMPLNK-BUS-U01] starts empty, with no room to save', () => {
    const { result } = renderHook(() => usePlan([]));
    expect(result.current.plan).toStrictEqual({
      name: '',
      brief: '',
      lead: '',
      members: [],
      links: [],
    });
    expect(result.current.room).toBe(undefined);
  });

  test('[RMPLNK-BUS-U02] the first agent in leads; a name and an agent make a room, trimmed', () => {
    const { result } = renderHook(() => usePlan([]));
    act(() => result.current.change({ name: ' Revisão de PRs ', brief: ' Revisar. ' }));
    act(() => result.current.toggleMember('vega'));
    act(() => result.current.toggleMember('sirius'));
    expect(result.current.room).toStrictEqual({
      slug: 'revisao-de-prs',
      name: 'Revisão de PRs',
      description: '',
      lead: 'vega',
      members: ['vega', 'sirius'],
      links: [],
      brief: 'Revisar.',
    });
  });

  test('[RMPLNK-BUS-U03] links toggle on and off, call and report apart', () => {
    const { result } = renderHook(() => usePlan([]));
    act(() => result.current.toggleLink('vega', 'sirius', 'call'));
    act(() => result.current.toggleLink('sirius', 'vega', 'report'));
    act(() => result.current.toggleLink('vega', 'sirius', 'report'));
    act(() => result.current.toggleLink('vega', 'sirius', 'report'));
    expect(result.current.plan.links).toStrictEqual([
      { from: 'vega', to: 'sirius', kind: 'call' },
      { from: 'sirius', to: 'vega', kind: 'report' },
    ]);
    expect(result.current.hasLink('vega', 'sirius', 'call')).toBe(true);
    expect(result.current.hasLink('vega', 'sirius', 'report')).toBe(false);
  });

  test('[RMPLNK-BUS-U04] an agent that leaves takes its links; if it led, the next one leads', () => {
    const { result } = renderHook(() => usePlan([]));
    act(() => result.current.toggleMember('vega'));
    act(() => result.current.toggleMember('sirius'));
    act(() => result.current.toggleMember('altair'));
    act(() => result.current.toggleLink('vega', 'sirius', 'call'));
    act(() => result.current.toggleLink('altair', 'sirius', 'report'));
    act(() => result.current.toggleMember('vega'));
    expect(result.current.plan.lead).toBe('sirius');
    expect(result.current.plan.members).toStrictEqual(['sirius', 'altair']);
    expect(result.current.plan.links).toStrictEqual([
      { from: 'altair', to: 'sirius', kind: 'report' },
    ]);
    act(() => result.current.makeLead('altair'));
    expect(result.current.plan.lead).toBe('altair');
  });

  test('[RMPLNK-BUS-U05] a name already taken by a room makes no room', () => {
    const { result } = renderHook(() => usePlan([review]));
    act(() => result.current.change({ name: 'Revisão' }));
    act(() => result.current.toggleMember('vega'));
    expect(result.current.taken).toBe(true);
    expect(result.current.room).toBe(undefined);
  });

  test('[RMPLNK-BUS-U06] reset starts over', () => {
    const { result } = renderHook(() => usePlan([]));
    act(() => result.current.change({ name: 'Sala' }));
    act(() => result.current.toggleMember('vega'));
    act(() => result.current.reset());
    expect(result.current.plan.members).toStrictEqual([]);
    expect(result.current.room).toBe(undefined);
  });

  test('[RMPLNK-BUS-U07] reset with an agent starts the room with it leading', () => {
    const { result } = renderHook(() => usePlan([]));
    act(() => result.current.reset('vega'));
    expect(result.current.plan.members).toStrictEqual(['vega']);
    expect(result.current.plan.lead).toBe('vega');
  });

  test('[RMPLNK-BUS-U08] leaving the space takes the agents out and keeps the name and the mission', () => {
    const { result } = renderHook(() => usePlan([]));
    act(() => result.current.change({ name: 'Triagem', brief: 'Triar.' }));
    act(() => result.current.toggleMember('vega'));
    act(() => result.current.leave());
    expect(result.current.plan).toStrictEqual({
      name: 'Triagem',
      brief: 'Triar.',
      lead: '',
      members: [],
      links: [],
    });
  });
});
