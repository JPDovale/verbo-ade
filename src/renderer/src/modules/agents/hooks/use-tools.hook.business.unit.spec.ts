import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useTiles } from './use-tiles.hook';
import { useTools } from './use-tools.hook';

/** As janelas do lugar dado, com as abas de verdade. */
function toolsOf(root: string | undefined, title: string) {
  return renderHook(() => {
    const tiles = useTiles();
    return {
      tiles,
      tools: useTools({ root, sandboxes: [], folders: [], header: { title } }, tiles),
    };
  });
}

describe('useTools', () => {
  test('[AGTOOH-BUS-U01] a project gives its agents and rooms, tests, metrics, command queue and its settings, each opening for its root', () => {
    document.documentElement.lang = 'en';
    const { result } = toolsOf('/loja', 'Loja');
    expect(result.current.tools).toStrictEqual([
      {
        icon: 'gallery',
        label: 'Agents and rooms of Loja',
        context: { kind: 'gallery', project: '/loja' },
        open: false,
      },
      {
        icon: 'lab',
        label: 'Tests of Loja',
        context: { kind: 'tests', slug: '/loja' },
        open: false,
      },
      {
        icon: 'metrics',
        label: 'Metrics for Loja',
        context: { kind: 'metrics', slug: '/loja' },
        open: false,
      },
      {
        icon: 'queued',
        label: 'Command queue of Loja',
        context: { kind: 'commands', slug: '/loja' },
        open: false,
      },
      {
        icon: 'projectSettings',
        label: 'Project settings',
        context: { kind: 'mine', slug: '/loja' },
        open: false,
      },
    ]);
  });

  test('[AGTOOH-BUS-U02] the personal folder gives only its agents and rooms', () => {
    document.documentElement.lang = 'pt';
    const { result } = toolsOf(undefined, 'Pessoal');
    expect(result.current.tools.map(({ label }) => label)).toStrictEqual([
      'Agentes e salas de Pessoal',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[AGTOOH-BUS-U03] a window is open while a tab shows it, and only the one of that place', () => {
    document.documentElement.lang = 'en';
    const { result } = toolsOf('/loja', 'Loja');
    act(() => result.current.tiles.open({ kind: 'tests', slug: '/loja' }));
    act(() => result.current.tiles.open({ kind: 'gallery', project: undefined }));
    expect(result.current.tools.map(({ icon, open }) => `${icon}:${open}`)).toStrictEqual([
      'gallery:false',
      'lab:true',
      'metrics:false',
      'queued:false',
      'projectSettings:false',
    ]);
  });
});
