import { fireEvent, render, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useOpener, type Target } from '../hooks/use-opener.hook';
import { OwnToolComponent } from './own-tool.component';

const at = '2026-12-08T10:00:00.000Z';
type ToolEvent = Extract<ChatEvent, { type: 'tool' }>;
type ResultEvent = Extract<ChatEvent, { type: 'result' }>;

function tool(name: string, input = '{}'): ToolEvent {
  return { type: 'tool', at, call: 'c1', name: `mcp__verbo__${name}`, input };
}

function result(summary: string, ok = true): ResultEvent {
  return { type: 'result', at, call: 'c1', ok, summary };
}

/** A faixa numa janela que sabe abrir, anotando o que foi aberto. */
function Shown({
  event,
  done,
  opened,
}: {
  readonly event: ToolEvent;
  readonly done: ResultEvent | undefined;
  readonly opened: Target[];
}): ReactElement {
  const { Provider } = useOpener();
  return (
    <Provider value={(target) => opened.push(target)}>
      <OwnToolComponent chat="ola" result={done} tool={event} />
    </Provider>
  );
}

describe('OwnToolComponent', () => {
  test('[OWNTOO-BUS-U01] a sandbox started: its name, the branch, up, and pressing opens it beside', () => {
    document.documentElement.lang = 'pt';
    const opened: Target[] = [];
    const { container } = render(
      <Shown
        done={result('Sandbox Loja (loja-e80263), branch verbo/busca: running')}
        event={tool('sandbox_start')}
        opened={opened}
      />,
    );
    const line = within(container).getByRole('button');
    expect(line.textContent).toBe('Lojaverbo/buscaNo arAbrir o sandbox');
    fireEvent.click(line);
    expect(opened).toStrictEqual([{ kind: 'sandbox', id: 'loja-e80263' }]);
  });

  test('[OWNTOO-BUS-U02] while the sandbox starts, the line says so and spins', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <Shown done={undefined} event={tool('sandbox_start')} opened={[]} />,
    );
    expect(container.textContent).toBe('Subindo o sandbox');
    expect(container.querySelector('[data-icon="loading"]')).not.toBeNull();
  });

  test('[OWNTOO-BUS-U03] tests: the run and how it ended; pressing opens the run, with the chat for its project', () => {
    document.documentElement.lang = 'pt';
    const opened: Target[] = [];
    const { container } = render(
      <Shown
        done={result('Execução t-5439b490: failed')}
        event={tool('run_tests')}
        opened={opened}
      />,
    );
    const line = within(container).getByRole('button');
    expect(line.textContent).toBe('Testest-5439b490FalharamAbrir a execução');
    expect(within(container).getByText('Falharam').className).toBe(
      'shrink-0 text-xs font-medium text-danger',
    );
    fireEvent.click(line);
    expect(opened).toStrictEqual([{ kind: 'test-run', id: 't-5439b490', chat: 'ola' }]);
  });

  test('[OWNTOO-BUS-U04] waiting on a run by its id, the line already says which and opens it', () => {
    document.documentElement.lang = 'pt';
    const opened: Target[] = [];
    const { container } = render(
      <Shown
        done={undefined}
        event={tool('test_run', '{"id":"t-a447e7af","wait":true}')}
        opened={opened}
      />,
    );
    fireEvent.click(within(container).getByRole('button'));
    expect(opened).toStrictEqual([{ kind: 'test-run', id: 't-a447e7af', chat: 'ola' }]);
  });

  test('[OWNTOO-BUS-U05] a pull request opened: its number, from where to where, a link to GitHub', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <Shown
        done={result('Pull request de busca para features: https://github.com/a/b/pull/393')}
        event={tool('open_pull_request')}
        opened={[]}
      />,
    );
    const link = within(container).getByRole('link');
    expect(link.textContent).toBe('Pull request #393busca → featuresAbertoAbrir no GitHub');
    expect(link.getAttribute('href')).toBe('https://github.com/a/b/pull/393');
  });

  test('[OWNTOO-BUS-U06] a tool that failed says so, with what it answered, and opens nothing', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <Shown
        done={result('O projeto não tem receita de sandbox.', false)}
        event={tool('sandbox_start')}
        opened={[]}
      />,
    );
    expect(container.textContent).toBe(
      'Subindo o sandboxO projeto não tem receita de sandbox.Falhou',
    );
    expect(container.querySelector('button')).toBeNull();
  });
});
