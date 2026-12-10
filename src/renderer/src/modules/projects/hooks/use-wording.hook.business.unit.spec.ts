import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import type { Queue } from './use-queue.hook';
import { useWording } from './use-wording.hook';

describe('useWording (projects)', () => {
  test('[PJWRDK-BUS-U01] speaks English by default', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.personal).toBe('Personal');
    expect(result.current.closeProject('Loja')).toBe('Close Loja');
    expect(result.current.noAccountFor('Codex')).toBe(
      'No Codex account is connected here: pick another provider below or connect one.',
    );
    expect(result.current.whoYouAre('ana')).toBe(
      'Saved in .verbo/people/ana.yaml, versioned with the project.',
    );
  });

  test('[PJWRDK-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.personal).toBe('Pessoal');
    expect(result.current.yours).toBe('O seu');
    expect(result.current.noAccountFor('Claude Code')).toBe(
      'Nenhuma conta do Claude Code conectada aqui: escolha outro provedor abaixo ou conecte uma.',
    );
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U03] names the base branch and the sandboxes in English', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.base).toBe('Base branch');
    expect(result.current.newSandbox).toBe('New sandbox');
    expect(result.current.openSandbox('Login')).toBe('Open Login');
    expect(result.current.status('running')).toBe('running');
    expect(result.current.status('failed')).toBe('failed');
    expect(result.current.detached('main')).toBe('detached at main');
    expect(result.current.createSandbox).toBe('Start here');
    expect(result.current.recipeSaved).toBe('Recipe saved.');
  });

  test('[PJWRDK-BUS-U04] names the base branch and the sandboxes in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.base).toBe('Branch base');
    expect(result.current.newSandbox).toBe('Novo sandbox');
    expect(result.current.openSandbox('Login')).toBe('Abrir Login');
    expect(result.current.status('running')).toBe('no ar');
    expect(result.current.status('stopped')).toBe('parado');
    expect(result.current.status('failed')).toBe('caiu');
    expect(result.current.detached('main')).toBe('solta em main');
    expect(result.current.createSandbox).toBe('Subir aqui');
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U05] names the tests, the runs and their suites in English', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    const run: TestRun = {
      id: 't-t1',
      project: '/home/ana/loja',
      source: '/home/ana/loja',
      branch: 'main',
      commit: 'abc123',
      base: null,
      suites: ['unit'],
      requester: null,
      status: 'queued',
      slot: null,
      ahead: 2,
      created: '2026-11-26T12:00:00.000Z',
      started: null,
      finished: null,
      results: [],
      error: null,
    };
    expect(result.current.tests).toBe('Tests');
    expect(result.current.board.took('3min')).toBe('took 3min');
    expect(result.current.runStatus('cancelled')).toBe('cancelled');
    expect(result.current.runLine(run)).toBe('main · queued (2 ahead)');
    expect(result.current.runLine({ ...run, branch: null, status: 'running', slot: 1 })).toBe(
      'detached · running · slot 1',
    );
    expect(
      result.current.suiteLine({
        suite: 'e2e',
        status: 'timeout',
        code: null,
        seconds: 9,
        tail: '',
      }),
    ).toBe('e2e: timed out in 9s');
    expect(result.current.byYou).toBe('asked by you');
    expect(result.current.askedBy('rigel', 'c1')).toBe(
      'asked by the agent rigel (conversation c1)',
    );
    expect(result.current.askedBy(undefined, 'c1')).toBe('asked by a chat (conversation c1)');
  });

  test('[PJWRDK-BUS-U06] names the tests, the runs and their suites in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    const run: TestRun = {
      id: 't-t1',
      project: '/home/ana/loja',
      source: '/home/ana/loja',
      branch: 'main',
      commit: 'abc123',
      base: null,
      suites: ['unit'],
      requester: 'chat-1',
      status: 'queued',
      slot: null,
      ahead: 0,
      created: '2026-11-26T12:00:00.000Z',
      started: null,
      finished: null,
      results: [],
      error: null,
    };
    expect(result.current.tests).toBe('Testes');
    expect(result.current.board.fields.who).toBe('Quem pediu');
    expect(result.current.runStatus('passed')).toBe('passou');
    expect(result.current.runLine(run)).toBe('main · na fila (0 na frente)');
    expect(result.current.runLine({ ...run, branch: null, status: 'error', slot: 2 })).toBe(
      'solta · erro · vaga 2',
    );
    expect(
      result.current.suiteLine({
        suite: 'unit',
        status: 'skipped',
        code: null,
        seconds: 0,
        tail: '',
      }),
    ).toBe('unit: pulada em 0s');
    expect(result.current.askedBy('rigel', 'c1')).toBe('pedida pelo agente rigel (conversa c1)');
    expect(result.current.askedBy(undefined, 'c1')).toBe('pedida por um chat (conversa c1)');
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U07] names the project settings and the pending agents in English', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.projectSettings).toBe('Project settings');
    expect(result.current.pending).toBe('Pending: choose the account');
    expect(result.current.pendingWhere).toBe(
      'Choose it in the model picker, in the edition of the agent.',
    );
    expect(result.current.noAccount('Codex')).toBe('No Codex account is connected here.');
    expect(result.current.pendingHint('Codex')).toBe(
      'You have more than one Codex account: the agent only runs once you choose one.',
    );
    expect(result.current.onlyAccount('Casa')).toBe('Casa, the only account of this provider');
  });

  test('[PJWRDK-BUS-U08] names the project settings and the pending agents in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.pending).toBe('Pendente: escolha a conta');
    expect(result.current.projectSettings).toBe('Configurações do projeto');
    expect(result.current.pendingWhere).toBe('Escolha no seletor do modelo, na edição do agente.');
    expect(result.current.noAccount('Claude Code')).toBe(
      'Nenhuma conta do Claude Code conectada aqui.',
    );
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U90] how long a suite took reads in seconds, minutes or hours', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    const took = (seconds: number) =>
      result.current.took({ suite: 'unit', status: 'passed', code: 0, seconds, tail: '' });
    expect([0, 0.1, 41.4, 60, 125, 3600, 3900, 7322].map(took)).toStrictEqual([
      '0s',
      '<1s',
      '41s',
      '1min',
      '2min 5s',
      '1h',
      '1h 5min',
      '2h 2min',
    ]);
    expect(
      result.current.took({ suite: 'unit', status: 'skipped', code: null, seconds: 0, tail: '' }),
    ).toBe('skipped');
  });

  test('[PJWRDK-BUS-U91] the narrow line of a run says its state without the slot, and how many items', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    const run: TestRun = {
      id: 't',
      project: '/loja',
      source: '/loja',
      branch: 'main',
      commit: 'abc',
      base: null,
      suites: ['unit'],
      requester: null,
      status: 'queued',
      slot: 2,
      ahead: 1,
      created: '2026-11-26T12:00:00.000Z',
      started: null,
      finished: null,
      results: [],
      error: null,
    };
    expect([
      result.current.runState(run),
      result.current.suiteCount(1),
      result.current.suiteCount(14),
    ]).toStrictEqual(['na fila (1 na frente)', '1 item', '14 itens']);
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U09] the queue line counts only what there is, and the person who asked is you', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    const run: Queue['running'][number] = {
      id: 't',
      project: '/loja',
      source: '/loja',
      branch: 'main',
      commit: 'abc',
      base: null,
      suites: ['unit', 'e2e'],
      requester: null,
      status: 'running',
      slot: 2,
      ahead: 0,
      created: '2026-11-26T12:00:00.000Z',
      started: null,
      finished: null,
      results: [{ suite: 'unit', status: 'passed', code: 0, seconds: 1, tail: '' }],
      error: null,
      failed: 0,
    };
    const none = { passed: 0, failed: 0, pending: 0 };
    expect([
      result.current.queueLine({
        running: [run],
        queued: [run, run],
        suites: { passed: 3, failed: 2, pending: 4 },
      }),
      result.current.queueLine({ running: [], queued: [run], suites: { ...none, pending: 1 } }),
      result.current.queueLine({ running: [run], queued: [], suites: { ...none, failed: 1 } }),
      result.current.you,
    ]).toStrictEqual([
      '1 running · 2 queued · 4 suites left · 2 failures',
      '1 queued · 1 suite left',
      '1 running · 1 failure',
      'you',
    ]);
  });

  test('[PJWRDK-BUS-U10] the queue line and the person who asked in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    const run: Queue['running'][number] = {
      id: 't',
      project: '/loja',
      source: '/loja',
      branch: 'main',
      commit: 'abc',
      base: null,
      suites: ['unit'],
      requester: 'c1',
      status: 'queued',
      slot: null,
      ahead: 3,
      created: '2026-11-26T12:00:00.000Z',
      started: null,
      finished: null,
      results: [],
      error: null,
      failed: 0,
    };
    expect([
      result.current.queueLine({
        running: [run, run],
        queued: [run],
        suites: { passed: 0, failed: 1, pending: 1 },
      }),
      result.current.queueLine({
        running: [],
        queued: [run, run],
        suites: { passed: 0, failed: 3, pending: 6 },
      }),
      result.current.you,
    ]).toStrictEqual([
      '2 rodando · 1 na fila · 1 bateria falta · 1 falha',
      '2 na fila · 6 baterias faltam · 3 falhas',
      'você',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U11] writes the usage, the ports, the lines of sandboxes and the PR checks in English', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    const { pull } = result.current;
    expect([
      result.current.usage(4, 1.5 * 1024 ** 3, 16 * 1024 ** 3),
      result.current.cpuShare(37.6),
      result.current.memoryShare(512 * 1024 ** 2, 16 * 1024 ** 3),
      result.current.upCount(2),
      result.current.sandboxesLine(2, 1),
      result.current.portName('COMPOSE_MY_DB_5432'),
      result.current.openPort(5432),
      result.current.openServicePort(15432, '5432'),
      result.current.localhost(5173),
      result.current.contextUsed('12k'),
      result.current.contextUsed('12k', '200k', 6),
      result.current.moreRuns(10, 25),
      result.current.waiting,
      result.current.suiteLine({
        suite: 'unit',
        status: 'passed',
        code: 0,
        seconds: 61,
        tail: '',
        reused: 't-1',
      }),
      pull.checksDetail({ passed: 3, failed: 0, pending: 1, skipped: 0 }),
    ]).toStrictEqual([
      'CPU 4.0% of the machine · memory 1.5 GB of 16.0 GB',
      '38% of the machine',
      '512 MB of 16.0 GB',
      '2 running',
      '2 up · 1 changing',
      'my-db · 5432',
      'Open port 5432 in the browser',
      "Open port 15432 (the service's 5432) in the browser",
      'localhost:5173',
      '12k',
      '12k / 200k · 6%',
      'Show more (10 of 25)',
      'waiting',
      'unit: passed in 1min 1s · reused from t-1',
      '3 passed · 1 running',
    ]);
  });

  test('[PJWRDK-BUS-U12] writes the lines of sandboxes and the PR checks in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    const { pull } = result.current;
    expect([
      result.current.usage(12, 512 * 1024 ** 2, 8 * 1024 ** 3),
      result.current.sandboxesLine(0, 3),
      result.current.status('queued'),
      result.current.runStatus('cancelled'),
      result.current.waiting,
      result.current.took({ suite: 'e2e', status: 'failed', code: 1, seconds: 0.5, tail: '' }),
      pull.checksDetail({ passed: 1, failed: 2, pending: 0, skipped: 0 }),
    ]).toStrictEqual([
      'CPU 12% da máquina · memória 512 MB de 8,0 GB',
      '3 mudando',
      'na fila',
      'cancelada',
      'esperando',
      '<1s',
      '1 passou · 2 falharam',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[PJWRDK-BUS-U13] the state of a sandbox queued only by the limit of the machine is the machine queue; otherwise, its status', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect([
      result.current.sandboxState({ status: 'queued', waitsFor: 'machine' }),
      result.current.sandboxState({ status: 'queued', waitsFor: 'project' }),
      result.current.sandboxState({ status: 'queued' }),
      result.current.sandboxState({ status: 'running' }),
    ]).toStrictEqual(['In the machine queue', 'queued', 'queued', 'running']);
  });

  test('[PJWRDK-BUS-U14] the state of a sandbox in the machine queue in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect([
      result.current.sandboxState({ status: 'queued', waitsFor: 'machine' }),
      result.current.sandboxState({ status: 'queued', waitsFor: 'project' }),
      result.current.sandboxState({ status: 'stopped' }),
    ]).toStrictEqual(['Na fila da máquina', 'na fila', 'parado']);
    document.documentElement.lang = 'en';
  });
});
