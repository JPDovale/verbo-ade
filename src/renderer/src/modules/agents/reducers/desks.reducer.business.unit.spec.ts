import { describe, expect, test } from 'vitest';
import { desksReducer, type DesksAction, type DesksState, type Known } from './desks.reducer';
import type { Context, TilesState } from './tiles.reducer';

const SHOP = '/home/ana/loja';
const BLOG = '/home/ana/blog';

const EMPTY: DesksState = { desks: {}, claimed: {}, shown: {}, browsing: [] };

/** As mesas depois das ações, a partir de nenhuma. */
function play(...actions: DesksAction[]): DesksState {
  return actions.reduce(desksReducer, EMPTY);
}

/** De cada mesa, as janelas como colunas; cada janela, as abas como `id:o que mostra` e a da vez. */
function layoutOf(state: DesksState): Record<string, string[][]> {
  return Object.fromEntries(
    Object.entries(state.desks).map(([key, desk]) => [
      key,
      desk.columns.map((column) =>
        column.map((id) =>
          [
            ...(desk.frames[id]?.tabs ?? []).map((tab) =>
              [tab, ...Object.values(desk.contexts[tab] ?? {})].join(':'),
            ),
            `@${desk.frames[id]?.active ?? ''}`,
          ].join(' '),
        ),
      ),
    ]),
  );
}

/** O dono pelo último campo do que a aba mostra (o projeto, ou o sandbox): a loja, o blog, a Pessoal. */
const OWNERS: Readonly<Record<string, string>> = { [SHOP]: SHOP, [BLOG]: BLOG, login: SHOP };

function ownerOf(context: Context): string {
  return OWNERS[String(Object.values(context).at(-1))] ?? '';
}

/** Ninguém sabe ainda de quem é nada (as listas carregam). */
const UNREAD: Readonly<Record<string, string>> = {};

function unsure(): string | undefined {
  return UNREAD['dono'];
}

const open = (key: string, context: Context, owner: string | null | undefined): DesksAction => ({
  type: 'open',
  key,
  context,
  owner,
});

/** Abre no modo foco (sem dividir a tela) e, com `behind`, numa aba por trás. */
const focused = (
  key: string,
  context: Context,
  owner: string | null | undefined,
  behind = false,
): DesksAction => ({ type: 'open', key, context, owner, single: true, behind });

/** Tudo lido: os contextos abertos, os chats e os sandboxes dados, e os donos pelo projeto. */
function known(overrides: Partial<Known> = {}): Known {
  return {
    contexts: [SHOP, BLOG],
    chats: new Set(['a', 'b']),
    sandboxes: new Set(['login']),
    ownerOf,
    ...overrides,
  };
}

const saved: TilesState = {
  columns: [['w0', 'w2'], ['w1']],
  frames: {
    w0: { tabs: ['t0', 't3'], active: 't3' },
    w1: { tabs: ['t1'], active: 't1' },
    w2: { tabs: ['t2'], active: 't2' },
  },
  contexts: {
    t0: { kind: 'chat', slug: 'a', project: SHOP },
    t1: { kind: 'sandbox', slug: 'login' },
    t2: { kind: 'test-run', slug: 'r1', project: SHOP },
    t3: { kind: 'new-agent', project: SHOP },
  },
  next: 4,
  focused: 'w1',
  maximized: 'w1',
  widths: [0.6, 0.4],
  heights: { w0: 0.7, w2: 0.3 },
};

describe('desksReducer', () => {
  test('[DESKS-BUS-U01] opening on the current desk leaves the desk of another context as it was', () => {
    const before = play(open(BLOG, { kind: 'gallery', project: BLOG }, BLOG));
    const after = desksReducer(
      before,
      open(SHOP, { kind: 'chat', slug: 'a', project: SHOP }, SHOP),
    );
    expect(layoutOf(after)).toStrictEqual({
      [BLOG]: [['t0:gallery:/home/ana/blog @t0']],
      [SHOP]: [['t0:chat:a:/home/ana/loja @t0']],
    });
    expect(after.desks[BLOG]).toBe(before.desks[BLOG]);
  });

  test('[DESKS-BUS-U02] opening what is of another context, or of none, changes nothing on the current desk', () => {
    const before = play(open(SHOP, { kind: 'gallery', project: SHOP }, SHOP));
    expect(desksReducer(before, open(SHOP, { kind: 'chat', slug: 'b', project: BLOG }, BLOG))).toBe(
      before,
    );
    expect(desksReducer(before, open(SHOP, { kind: 'tests', slug: '/sumiu' }, null))).toBe(before);
    expect(
      desksReducer(before, open(SHOP, { kind: 'test-run', slug: 'r1', project: BLOG }, BLOG)),
    ).toBe(before);
  });

  test('[DESKS-BUS-U03] an unknown owner neither opens nor closes', () => {
    const before = play(open(SHOP, { kind: 'chat', slug: 'a', project: SHOP }, SHOP));
    expect(desksReducer(before, open(SHOP, { kind: 'sandbox', slug: 'x' }, unsure()))).toBe(before);
    expect(desksReducer(before, { type: 'settle', known: known({ ownerOf: unsure }) })).toBe(
      before,
    );
  });

  test('[DESKS-BUS-U04] the welcome, a new chat, the browser and the automations always open on the current desk', () => {
    const state = play(
      open(SHOP, { kind: 'browser' }, unsure()),
      open(SHOP, { kind: 'automations' }, null),
      open(SHOP, { kind: 'new-chat', project: BLOG }, BLOG),
    );
    expect(layoutOf(state)).toStrictEqual({
      [SHOP]: [['t0:browser @t0'], ['t1:automations @t1'], ['t2:new-chat:/home/ana/blog @t2']],
    });
  });

  test('[DESKS-BUS-U05] switching away and back gives back the windows, tabs, widths, heights and the maximized one', () => {
    const arranged = play({
      type: 'restore',
      saved: {
        [SHOP]: {
          ...saved,
          contexts: { ...saved.contexts, t3: { kind: 'gallery', project: SHOP } },
        },
      },
    });
    const away = desksReducer(arranged, { type: 'switch', from: SHOP, to: BLOG });
    const blog = desksReducer(away, open(BLOG, { kind: 'gallery', project: BLOG }, BLOG));
    const back = desksReducer(blog, { type: 'switch', from: BLOG, to: SHOP });
    expect(back.desks[SHOP]).toBe(arranged.desks[SHOP]);
    expect(back.desks[SHOP]?.widths).toStrictEqual([0.6, 0.4]);
    expect(back.desks[SHOP]?.heights).toStrictEqual({ w0: 0.7, w2: 0.3 });
    expect(back.desks[SHOP]?.maximized).toBe('w1');
    expect(layoutOf(back)[SHOP]).toStrictEqual([
      [
        't0:chat:a:/home/ana/loja t3:gallery:/home/ana/loja @t3',
        't2:test-run:r1:/home/ana/loja @t2',
      ],
      ['t1:sandbox:login @t1'],
    ]);
  });

  test('[DESKS-BUS-U06] the creations of an agent and of a room are undone when leaving their context', () => {
    const state = play(
      open(SHOP, { kind: 'new-agent', project: SHOP }, SHOP),
      open(SHOP, { kind: 'new-room', project: SHOP }, SHOP),
      open(SHOP, { kind: 'gallery', project: SHOP }, SHOP),
      { type: 'switch', from: SHOP, to: '' },
    );
    expect(layoutOf(state)).toStrictEqual({ [SHOP]: [['t2:gallery:/home/ana/loja @t2']] });
  });

  test('[DESKS-BUS-U07] forgetting a context drops its desk, and only it', () => {
    const state = play(
      open(SHOP, { kind: 'gallery', project: SHOP }, SHOP),
      open('', { kind: 'gallery' }, ''),
    );
    const forgotten = desksReducer(state, { type: 'forget', key: SHOP });
    expect(Object.keys(forgotten.desks)).toStrictEqual(['']);
    expect(desksReducer(forgotten, { type: 'forget', key: SHOP })).toBe(forgotten);
  });

  test('[DESKS-BUS-U08] a context that goes to another repository takes its desk and what the browser remembers of it', () => {
    const state = play(
      open(SHOP, { kind: 'gallery', project: SHOP }, SHOP),
      { type: 'claim', key: SHOP, tabs: ['b1'] },
      { type: 'show-tab', key: SHOP, tab: 'b1' },
      { type: 'drive', key: SHOP },
      { type: 'move', from: SHOP, to: BLOG },
    );
    expect(Object.keys(state.desks)).toStrictEqual([BLOG]);
    expect(state.claimed).toStrictEqual({ b1: BLOG });
    expect(state.shown).toStrictEqual({ [BLOG]: 'b1' });
    expect(state.browsing).toStrictEqual([BLOG]);
    expect(desksReducer(state, { type: 'move', from: BLOG, to: BLOG })).toBe(state);
  });

  test('[DESKS-BUS-U09] restores a saved desk as it was, without the creations', () => {
    const state = play({ type: 'restore', saved: { [SHOP]: saved } });
    expect(layoutOf(state)).toStrictEqual({
      [SHOP]: [
        ['t0:chat:a:/home/ana/loja @t0', 't2:test-run:r1:/home/ana/loja @t2'],
        ['t1:sandbox:login @t1'],
      ],
    });
    expect(state.desks[SHOP]?.widths).toStrictEqual([0.6, 0.4]);
    expect(state.desks[SHOP]?.maximized).toBe('w1');
    expect(state.desks[SHOP]?.next).toBe(4);
  });

  test('[DESKS-BUS-U10] an incoherent saved desk starts on the welcome; an empty save restores nothing', () => {
    const state = play({
      type: 'restore',
      saved: {
        [SHOP]: { ...saved, columns: [['w0', 'w9']] },
        [BLOG]: { ...saved, frames: { ...saved.frames, w1: { tabs: ['t7'], active: 't7' } } },
        '': { ...saved, next: 2 },
      },
    });
    expect(layoutOf(state)).toStrictEqual({
      [SHOP]: [['t0:welcome @t0']],
      [BLOG]: [['t0:welcome @t0']],
      '': [['t0:welcome @t0']],
    });
    expect(play({ type: 'restore', saved: {} })).toStrictEqual(EMPTY);
  });

  test('[DESKS-BUS-U11] with the lists read, chats and sandboxes that are gone close, a closed context is forgotten and a test run stays', () => {
    const state = play(
      { type: 'restore', saved: { [SHOP]: saved, '/home/ana/fechado': saved } },
      { type: 'settle', known: known({ chats: new Set(['b']), sandboxes: new Set() }) },
    );
    expect(layoutOf(state)).toStrictEqual({
      [SHOP]: [['t2:test-run:r1:/home/ana/loja @t2']],
    });
  });

  test('[DESKS-BUS-U12] a list still loading or that failed neither closes a tab nor forgets a desk', () => {
    const before = play({ type: 'restore', saved: { [SHOP]: saved, '/home/ana/fechado': saved } });
    const unread = known({
      contexts: undefined,
      chats: undefined,
      sandboxes: undefined,
      ownerOf: unsure,
    });
    expect(desksReducer(before, { type: 'settle', known: unread })).toBe(before);
    expect(
      Object.keys(desksReducer(before, { type: 'settle', known: unread }).desks),
    ).toStrictEqual([SHOP, '/home/ana/fechado']);
  });

  test('[DESKS-BUS-U13] a tab whose content becomes of another context closes on this desk', () => {
    const state = play(
      open(SHOP, { kind: 'chat', slug: 'a', project: SHOP }, SHOP),
      open(SHOP, { kind: 'chat', slug: 'b', project: SHOP }, SHOP),
      {
        type: 'settle',
        known: known({
          ownerOf: (context) => ({ b: BLOG })[String(Object.values(context)[1])] ?? SHOP,
        }),
      },
    );
    expect(layoutOf(state)).toStrictEqual({ [SHOP]: [['t0:chat:a:/home/ana/loja @t0']] });
  });

  test('[DESKS-BUS-U14] the browser memory is per context: the person tabs, the last one shown and the sign of an agent', () => {
    const state = play(
      { type: 'claim', key: SHOP, tabs: ['b1', 'b2'] },
      { type: 'claim', key: BLOG, tabs: ['b2', 'b3'] },
      { type: 'show-tab', key: SHOP, tab: 'b2' },
      { type: 'show-tab', key: BLOG, tab: 'b3' },
      { type: 'drive', key: BLOG },
      { type: 'drive', key: BLOG },
    );
    expect(state.claimed).toStrictEqual({ b1: SHOP, b2: SHOP, b3: BLOG });
    expect(state.shown).toStrictEqual({ [SHOP]: 'b2', [BLOG]: 'b3' });
    expect(state.browsing).toStrictEqual([BLOG]);
    expect(desksReducer(state, { type: 'switch', from: SHOP, to: BLOG }).browsing).toStrictEqual(
      [],
    );
  });

  test('[DESKS-BUS-U15] a closed or forgotten context takes what the browser remembers of it, and the person tabs seen in it are free again', () => {
    const closed = '/home/ana/fechado';
    const state = play(
      open(SHOP, { kind: 'gallery', project: SHOP }, SHOP),
      { type: 'claim', key: SHOP, tabs: ['b1'] },
      { type: 'claim', key: closed, tabs: ['b2'] },
      { type: 'claim', key: '', tabs: ['b3'] },
      { type: 'show-tab', key: closed, tab: 'b2' },
      { type: 'show-tab', key: SHOP, tab: 'b1' },
      { type: 'drive', key: closed },
      { type: 'settle', known: known() },
    );
    expect(state.claimed).toStrictEqual({ b1: SHOP, b3: '' });
    expect(state.shown).toStrictEqual({ [SHOP]: 'b1' });
    expect(state.browsing).toStrictEqual([]);
    expect(Object.keys(state.desks)).toStrictEqual([SHOP]);
    const forgotten = desksReducer(state, { type: 'forget', key: SHOP });
    expect(forgotten).toStrictEqual({ desks: {}, claimed: { b3: '' }, shown: {}, browsing: [] });
    expect(desksReducer(forgotten, { type: 'settle', known: known() })).toBe(forgotten);
  });

  test('[DESKS-BUS-U16] in focus mode, opening reaches the desk without splitting, and behind it opens without changing the tab in view', () => {
    const state = play(
      open(SHOP, { kind: 'chat', slug: 'a', project: SHOP }, SHOP),
      focused(SHOP, { kind: 'gallery', project: SHOP }, SHOP),
      focused(SHOP, { kind: 'browser' }, unsure(), true),
    );
    expect(layoutOf(state)).toStrictEqual({
      [SHOP]: [['t0:chat:a:/home/ana/loja t1:gallery:/home/ana/loja t2:browser @t1']],
    });
  });

  test('[DESKS-BUS-U17] in focus mode, what is of another context still does not open', () => {
    const before = play(open(SHOP, { kind: 'gallery', project: SHOP }, SHOP));
    const other: Context = { kind: 'chat', slug: 'b', project: BLOG };
    expect(desksReducer(before, focused(SHOP, other, BLOG))).toBe(before);
    expect(desksReducer(before, focused(SHOP, other, BLOG, true))).toBe(before);
  });
});
