import { describe, expect, test } from 'vitest';
import {
  tilesReducer,
  type Context,
  type Drop,
  type TilesAction,
  type TilesState,
} from './tiles.reducer';

const START: TilesState = {
  columns: [['w0']],
  frames: { w0: { tabs: ['t0'], active: 't0' } },
  contexts: { t0: { kind: 'welcome' } },
  next: 1,
};

/** O layout depois das ações, a partir de uma janela só, nas boas-vindas. */
function play(...actions: TilesAction[]): TilesState {
  return actions.reduce(tilesReducer, START);
}

/** As janelas como colunas; cada janela, as abas como `id:o que mostra` e, depois do `@`, a da vez. */
function layoutOf(state: TilesState): string[][] {
  return state.columns.map((column) =>
    column.map((id) =>
      [
        ...(state.frames[id]?.tabs ?? []).map((tab) =>
          [tab, ...Object.values(state.contexts[tab] ?? {})].join(':'),
        ),
        `@${state.frames[id]?.active ?? ''}`,
      ].join(' '),
    ),
  );
}

/** Um palco onde cabem `count` janelas (de 520 pixels, com as divisas de 8), e não mais. */
function roomFor(count: number): number {
  return 720 * count + 8 * (count - 1);
}

const open = (context: Context): TilesAction => ({ type: 'open', context });
const close = (tab: string): TilesAction => ({ type: 'close', tab });
const select = (tab: string): TilesAction => ({ type: 'select', tab });
const focus = (id: string): TilesAction => ({ type: 'focus', id });
const maximize = (id: string): TilesAction => ({ type: 'toggle-maximize', id });
const measure = (room: number, tall?: number): TilesAction => ({ type: 'measure', room, tall });
const move = (id: string, target: string, drop: Drop): TilesAction => ({
  type: 'move',
  id,
  target,
  drop,
});
const moveTab = (tab: string, target: string, drop: Drop): TilesAction => ({
  type: 'move-tab',
  tab,
  target,
  drop,
});
const chat = (slug: string): TilesAction => open({ kind: 'chat', slug });
/** Abre um chat no modo foco, sem nunca dividir a tela. */
const single = (slug: string): TilesAction => ({
  type: 'open',
  context: { kind: 'chat', slug },
  single: true,
});
/** Abre algo numa aba por trás, sem trocar o que está à mostra. */
const behind = (context: Context): TilesAction => ({
  type: 'open',
  context,
  single: true,
  behind: true,
});

describe('tilesReducer', () => {
  test('[TILES-BUS-U01] opening takes the welcome, and then never takes the place of what is open', () => {
    const state = play(
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'room', slug: 'review' }),
    );
    expect(layoutOf(state)).toStrictEqual([['t0:agent:vega @t0'], ['t1:room:review @t1']]);
  });

  test('[TILES-BUS-U02] a creation opens beside what is open, and never twice', () => {
    const state = play(
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'new-room' }),
      open({ kind: 'new-room' }),
    );
    expect(layoutOf(state)).toStrictEqual([['t0:agent:vega @t0'], ['t1:new-room @t1']]);
  });

  test('[TILES-BUS-U03] closing a window leaves the others; closing the last brings the welcome back', () => {
    const two = play(
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'new-agent' }),
      close('t0'),
    );
    expect(layoutOf(two)).toStrictEqual([['t1:new-agent @t1']]);
    expect(layoutOf(tilesReducer(two, close('t1')))).toStrictEqual([['t2:welcome @t2']]);
  });

  test('[TILES-BUS-U04] a window moves to any side of another: left, right, above or below', () => {
    const three = play(
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'new-agent' }),
      open({ kind: 'new-room' }),
    );
    const above = tilesReducer(three, move('w2', 'w0', 'top'));
    expect(above.columns).toStrictEqual([['w2', 'w0'], ['w1']]);
    const below = tilesReducer(above, move('w1', 'w0', 'bottom'));
    expect(below.columns).toStrictEqual([['w2', 'w0', 'w1']]);
    const sides = [move('w0', 'w2', 'left'), move('w1', 'w2', 'right')].reduce(tilesReducer, below);
    expect(sides.columns).toStrictEqual([['w0'], ['w2'], ['w1']]);
    expect(tilesReducer(sides, move('w1', 'w1', 'left'))).toBe(sides);
  });

  test('[TILES-BUS-U05] creating a sandbox opens beside, once per project; past three columns, a sandbox opens as a tab', () => {
    const state = play(
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'new-sandbox', slug: '/home/ana/loja' }),
      open({ kind: 'new-sandbox', slug: '/home/ana/loja' }),
      open({ kind: 'new-sandbox', slug: '/home/ana/blog' }),
      open({ kind: 'sandbox', slug: 'login' }),
    );
    expect(layoutOf(state)).toStrictEqual([
      ['t0:agent:vega @t0'],
      ['t1:new-sandbox:/home/ana/loja @t1'],
      ['t2:new-sandbox:/home/ana/blog t3:sandbox:login @t3'],
    ]);
  });

  test('[TILES-BUS-U06] opening what is already open, in a hidden tab, brings that tab back and changes nothing else', () => {
    const state = play(
      measure(roomFor(1)),
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'tests', slug: '/home/ana/loja' }),
    );
    expect(layoutOf(state)).toStrictEqual([['t0:agent:vega t1:tests:/home/ana/loja @t1']]);
    const back = tilesReducer(state, open({ kind: 'agent', slug: 'vega' }));
    expect(layoutOf(back)).toStrictEqual([['t0:agent:vega t1:tests:/home/ana/loja @t0']]);
    expect(tilesReducer(back, open({ kind: 'agent', slug: 'vega' }))).toBe(back);
  });

  test('[TILES-BUS-U07] the browser opens beside (or in the welcome); opening it again brings it back', () => {
    expect(layoutOf(play(open({ kind: 'browser' })))).toStrictEqual([['t0:browser @t0']]);
    const three = play(
      open({ kind: 'browser' }),
      open({ kind: 'agent', slug: 'vega' }),
      open({ kind: 'browser' }),
      open({ kind: 'room', slug: 'revisao' }),
    );
    expect(layoutOf(three)).toStrictEqual([
      ['t0:browser @t0'],
      ['t1:agent:vega @t1'],
      ['t2:room:revisao @t2'],
    ]);
    const again = [close('t0'), open({ kind: 'browser' })].reduce(tilesReducer, three);
    expect(layoutOf(again)).toStrictEqual([
      ['t1:agent:vega @t1'],
      ['t2:room:revisao @t2'],
      ['t3:browser @t3'],
    ]);
  });

  test('[TILES-BUS-U08] agents with the same name of different projects are different tabs; the draft moves to the project asked', () => {
    const state = play(
      open({ kind: 'new-agent', project: '/loja' }),
      open({ kind: 'agent', slug: 'vega', project: '/loja' }),
      open({ kind: 'new-agent', project: '/blog' }),
      open({ kind: 'agent', slug: 'vega', project: '/blog' }),
    );
    expect(layoutOf(state)).toStrictEqual([
      ['t0:new-agent:/blog @t0'],
      ['t1:agent:vega:/loja @t1'],
      ['t2:agent:vega:/blog @t2'],
    ]);
  });

  test('[TILES-BUS-U09] discarding closes every tab of what left', () => {
    const state = play(open({ kind: 'new-agent', project: '/loja' }), open({ kind: 'browser' }), {
      type: 'discard',
      gone: (context) => context.kind !== 'browser',
    });
    expect(layoutOf(state)).toStrictEqual([['t1:browser @t1']]);
  });

  test('[TILES-BUS-U10] on a wide stage a new thing splits into a window beside; when no other fits, it becomes a tab of the window in use', () => {
    const state = play(measure(roomFor(2)), chat('um'), chat('dois'), chat('tres'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um @t0'], ['t1:chat:dois t2:chat:tres @t2']]);
    const focused = [focus('w0'), chat('quatro')].reduce(tilesReducer, state);
    expect(layoutOf(focused)).toStrictEqual([
      ['t0:chat:um t3:chat:quatro @t3'],
      ['t1:chat:dois t2:chat:tres @t2'],
    ]);
    const wider = [measure(roomFor(3)), open({ kind: 'browser' })].reduce(tilesReducer, focused);
    expect(wider.columns).toHaveLength(3);
  });

  test('[TILES-BUS-U11] closing the tab in view shows its neighbour; selecting a tab shows it and puts its window in use', () => {
    const state = play(measure(roomFor(1)), chat('um'), chat('dois'), chat('tres'), select('t1'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t1:chat:dois t2:chat:tres @t1']]);
    const closed = tilesReducer(state, close('t1'));
    expect(layoutOf(closed)).toStrictEqual([['t0:chat:um t2:chat:tres @t2']]);
    expect(layoutOf(tilesReducer(closed, close('t2')))).toStrictEqual([['t0:chat:um @t0']]);
  });

  test('[TILES-BUS-U12] with a window maximized, a new thing becomes a tab of it instead of splitting; showing a hidden one brings the others back', () => {
    const state = play(chat('um'), chat('dois'), maximize('w0'), chat('tres'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t2:chat:tres @t2'], ['t1:chat:dois @t1']]);
    expect(state.maximized).toBe('w0');
    expect(tilesReducer(state, chat('dois')).maximized).toBe(undefined);
  });

  test('[TILES-BUS-U13] closing the maximized window brings the others back', () => {
    const state = play(chat('um'), chat('dois'), maximize('w1'), maximize('w1'), maximize('w0'));
    expect(state.maximized).toBe('w0');
    expect(tilesReducer(state, close('t0')).maximized).toBe(undefined);
  });

  test('[TILES-BUS-U14] a tab dragged to a side becomes a window; to the centre of another, a tab of it', () => {
    const state = play(
      measure(roomFor(1)),
      chat('um'),
      chat('dois'),
      chat('tres'),
      moveTab('t2', 'w0', 'right'),
    );
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t1:chat:dois @t1'], ['t2:chat:tres @t2']]);
    const joined = tilesReducer(state, moveTab('t0', 'w3', 'center'));
    expect(layoutOf(joined)).toStrictEqual([['t1:chat:dois @t1'], ['t2:chat:tres t0:chat:um @t0']]);
    expect(layoutOf(tilesReducer(joined, moveTab('t1', 'w3', 'center')))).toStrictEqual([
      ['t2:chat:tres t0:chat:um t1:chat:dois @t1'],
    ]);
  });

  test('[TILES-BUS-U15] a window dropped on the centre of another joins its tabs, keeping its own in view', () => {
    const state = play(chat('um'), chat('dois'), move('w1', 'w0', 'center'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t1:chat:dois @t1']]);
  });

  test('[TILES-BUS-U16] even on a huge stage it splits into three columns at most, and never one below another on its own: then tabs of the window in use', () => {
    const five = play(
      measure(roomFor(6), 1000),
      chat('um'),
      chat('dois'),
      chat('tres'),
      chat('quatro'),
      chat('cinco'),
    );
    expect(layoutOf(five)).toStrictEqual([
      ['t0:chat:um @t0'],
      ['t1:chat:dois @t1'],
      ['t2:chat:tres t3:chat:quatro t4:chat:cinco @t4'],
    ]);
  });

  test('[TILES-BUS-U17] a window narrower than a chat reads comfortably is not split off: on a stage for one and a half, the second thing is a tab', () => {
    const state = play(measure(1100, 1000), chat('um'), chat('dois'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t1:chat:dois @t1']]);
  });

  test('[TILES-BUS-U18] dragging a column divider trades width with the next, never below a fifth; a new window resets the widths', () => {
    const state = play(chat('um'), chat('dois'), {
      type: 'resize-column',
      index: 0,
      fraction: 0.5,
    });
    expect(state.widths).toStrictEqual([0.8, 0.2]);
    expect(tilesReducer(state, chat('tres')).widths).toBe(undefined);
  });

  test('[TILES-BUS-U19] dragging a row divider trades height with the window dragged below, in its column', () => {
    const state = play(
      measure(roomFor(2), 1000),
      chat('um'),
      chat('dois'),
      move('w1', 'w0', 'bottom'),
      {
        type: 'resize-row',
        id: 'w0',
        fraction: -0.1,
      },
    );
    expect(state.columns).toStrictEqual([['w0', 'w1']]);
    expect(state.heights).toStrictEqual({ w0: 0.4, w1: 0.6 });
  });

  test('[TILES-BUS-U20] measuring the same stage, or focusing the window in use, changes nothing', () => {
    const state = play(measure(roomFor(2), 900), chat('um'));
    expect(tilesReducer(state, measure(roomFor(2), 900))).toBe(state);
    expect(tilesReducer(state, focus('w0'))).toBe(state);
  });

  test('[TILES-BUS-U21] in focus mode, opening on a wide stage never splits: it becomes a tab, in view, of the window in use', () => {
    const state = play(measure(roomFor(3)), chat('um'), chat('dois'), single('tres'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um @t0'], ['t1:chat:dois t2:chat:tres @t2']]);
    expect(state.focused).toBe('w1');
    expect(state.widths).toBe(undefined);
    const focused = [focus('w0'), single('quatro')].reduce(tilesReducer, state);
    expect(layoutOf(focused)).toStrictEqual([
      ['t0:chat:um t3:chat:quatro @t3'],
      ['t1:chat:dois t2:chat:tres @t2'],
    ]);
  });

  test('[TILES-BUS-U22] in focus mode, opening takes the welcome, and what is open in another window comes back in view there, that window in use', () => {
    const first = play(measure(roomFor(3)), single('um'));
    expect(layoutOf(first)).toStrictEqual([['t0:chat:um @t0']]);
    const state = [chat('dois'), focus('w0'), single('tres'), single('dois')].reduce(
      tilesReducer,
      first,
    );
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t2:chat:tres @t2'], ['t1:chat:dois @t1']]);
    expect(state.focused).toBe('w1');
  });

  test('[TILES-BUS-U23] in focus mode, with a window maximized, a new thing becomes a tab of it', () => {
    const state = play(chat('um'), chat('dois'), maximize('w0'), focus('w1'), single('tres'));
    expect(layoutOf(state)).toStrictEqual([['t0:chat:um t2:chat:tres @t2'], ['t1:chat:dois @t1']]);
    expect(state.maximized).toBe('w0');
    expect(state.focused).toBe('w0');
  });

  test('[TILES-BUS-U24] opening behind adds a tab at the end of the window in use, without changing the one in view nor the focus', () => {
    const state = play(measure(roomFor(3)), chat('um'), chat('dois'), focus('w0'));
    const browsed = tilesReducer(state, behind({ kind: 'browser' }));
    expect(layoutOf(browsed)).toStrictEqual([['t0:chat:um t2:browser @t0'], ['t1:chat:dois @t1']]);
    expect(browsed.focused).toBe('w0');
    expect(browsed.next).toBe(3);
    const maximized = play(chat('um'), chat('dois'), maximize('w1'), focus('w0'));
    const hidden = tilesReducer(maximized, behind({ kind: 'browser' }));
    expect(layoutOf(hidden)).toStrictEqual([['t0:chat:um @t0'], ['t1:chat:dois t2:browser @t1']]);
    expect(hidden.focused).toBe('w0');
    expect(hidden.maximized).toBe('w1');
  });

  test('[TILES-BUS-U25] opening behind what is already open changes nothing, even in another window', () => {
    const state = play(chat('um'), chat('dois'), focus('w0'));
    expect(tilesReducer(state, behind({ kind: 'chat', slug: 'dois' }))).toBe(state);
    expect(tilesReducer(state, behind({ kind: 'chat', slug: 'um' }))).toBe(state);
  });
});
