import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Markdown } from './markdown.primitive';

describe('Markdown', () => {
  test('[MRKDWN-BUS-U01] renders headings, lists, emphasis, links and code in the style of the app', () => {
    const { container } = render(
      <Markdown>
        {'# Título\n\n- **um**\n- *dois*\n\n`ls` e [site](https://x.dev)\n\n```sh\nls -la\n```'}
      </Markdown>,
    );
    const view = within(container);
    expect(view.getByRole('heading', { name: 'Título' }).className).toBe(
      'mt-3 text-xl font-semibold text-text',
    );
    expect(view.getByText('um').tagName).toBe('STRONG');
    expect(view.getByText('dois').tagName).toBe('EM');
    expect(view.getByText('ls', { selector: 'code' }).className).toBe(
      'rounded-md border border-line bg-surface px-1 py-0.5 font-mono text-xs text-text',
    );
    expect(container.querySelector('pre')?.className).toBe(
      'overflow-x-auto p-3 font-mono text-xs leading-relaxed',
    );
    expect(view.getByRole('link', { name: 'site' }).getAttribute('target')).toBe('_blank');
  });

  test('[MRKDWN-BUS-U02] tables and task lists come from GFM; raw HTML is not rendered', () => {
    const { container } = render(
      <Markdown>{'| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] feito\n\n<b>cru</b>'}</Markdown>,
    );
    const view = within(container);
    expect(view.getAllByRole('columnheader').map((cell) => cell.textContent)).toStrictEqual([
      'a',
      'b',
    ]);
    expect(view.getByRole('checkbox').hasAttribute('checked')).toBe(true);
    expect(container.querySelector('b')).toBe(null);
  });

  test('[MRKDWN-BUS-U03] images of the chat folder are drawn by whoever knows them; web images show; others only their text', () => {
    const { container } = render(
      <Markdown renderPicture={(path) => <span>{`foto:${path}`}</span>}>
        {'![a](attachments/t1.png) ![b](https://x.dev/b.png) ![c](/tmp/c.png)'}
      </Markdown>,
    );
    const view = within(container);
    expect(view.getByText('foto:attachments/t1.png').tagName).toBe('SPAN');
    expect(view.getByRole('img', { name: 'b' }).getAttribute('src')).toBe('https://x.dev/b.png');
    expect(view.getByText('c').className).toBe('text-faint');
  });

  test('[MRKDWN-BUS-U90] a mention goes in front of the first line, highlighted and leading nowhere', () => {
    const { container } = render(<Markdown mention="Revisor [dois]">faça a revisão</Markdown>);
    const view = within(container);
    expect(view.getByText('@Revisor dois').className).toBe(
      'rounded bg-line px-1 py-0.5 font-medium text-accent',
    );
    expect(view.queryByRole('link')).toBe(null);
    expect(container.textContent).toBe('@Revisor dois faça a revisão');
  });

  test('[MRKDWN-BUS-U91] before a block the mention takes a line of its own, so the block survives', () => {
    const { container } = render(<Markdown mention="Vega">{'# Tarefa'}</Markdown>);
    const view = within(container);
    expect(view.getByRole('heading', { name: 'Tarefa' }).textContent).toBe('Tarefa');
    expect(view.getByText('@Vega').tagName).toBe('SPAN');
  });

  test('[MRKDWN-BUS-U92] code blocks are highlighted, and an answer that is only JSON becomes one', () => {
    const fenced = render(<Markdown>{'```ts\nconst a = 1;\n```'}</Markdown>);
    expect(fenced.container.querySelector('.text-syntax-keyword')?.textContent).toBe('const');
    const json = render(<Markdown>{'{"ok": true}'}</Markdown>);
    expect(json.container.querySelector('pre code')?.textContent).toBe('{\n  "ok": true\n}');
    expect(json.container.querySelector('.text-syntax-property')?.textContent).toBe('"ok"');
  });

  test('[MRKDWN-BUS-U93] a code block has a strip on top with the language and the copy button of whoever uses the text', () => {
    const copied: string[] = [];
    const { container } = render(
      <Markdown
        renderCopy={(text) => (
          <button onClick={() => copied.push(text)} type="button">
            copiar
          </button>
        )}
      >
        {'```sh\nls -la\n```'}
      </Markdown>,
    );
    const view = within(container);
    const frame = container.querySelector('pre')?.parentElement;
    expect(frame?.className).toBe(
      'flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-chrome',
    );
    expect(frame?.firstElementChild?.textContent).toBe('shcopiar');
    view.getByRole('button', { name: 'copiar' }).click();
    expect(copied).toStrictEqual(['ls -la']);
    const bare = render(<Markdown>{'```\nx\n```'}</Markdown>);
    expect(bare.container.querySelector('button')).toBe(null);
  });

  test('[MRKDWN-BUS-U94] a table sits in a frame, the header stands out and each column keeps the alignment the text asks', () => {
    const { container } = render(
      <Markdown>{'| nome | total |\n| :- | -: |\n| a | 10 |\n| b | 200 |'}</Markdown>,
    );
    const view = within(container);
    expect(container.querySelector('table')?.parentElement?.className).toBe(
      'min-w-0 overflow-x-auto rounded-xl border border-line',
    );
    expect(container.querySelector('thead')?.className).toBe('bg-surface');
    expect(view.getAllByRole('columnheader').map((cell) => cell.className)).toStrictEqual([
      'px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-muted',
      'px-3 py-2 text-right text-xs font-medium whitespace-nowrap text-muted',
    ]);
    expect(view.getByText('200').className).toBe('px-3 py-2 text-right align-top');
    expect(view.getByText('a').className).toBe('px-3 py-2 text-left align-top');
  });
});
