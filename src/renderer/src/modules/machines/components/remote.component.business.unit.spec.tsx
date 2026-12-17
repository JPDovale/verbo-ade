import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Machine } from '../hooks/use-fleet.hook';
import type { Remotes } from '../hooks/use-remotes.hook';
import { RemoteComponent } from './remote.component';

const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

const local: Machine = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
};

const farm: Machine = {
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda:2222',
  state: 'connected',
  error: null,
  server: { ...server, version: '0.0.7' },
};

/** As ações sobre as máquinas, cada uma anotada. */
function remotesOf(extra: Partial<Remotes> = {}) {
  const done: string[] = [];
  const remotes: Remotes = {
    busy: undefined,
    error: undefined,
    reconnect: (machine) => done.push(`reconnect ${machine}`),
    remove: (machine) => done.push(`remove ${machine}`),
    ...extra,
  };
  return { remotes, done };
}

/** Os nomes dos botões à mostra, na ordem. */
function buttonsOf(container: HTMLElement): (string | null)[] {
  return within(container)
    .queryAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);
}

describe('RemoteComponent', () => {
  test('[REMO5-BUS-U01] this machine: the name, that it is this one and the version of its server, with no action', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<RemoteComponent machine={local} remotes={remotesOf().remotes} />);
    const view = within(container);
    expect(view.getByText('notebook').className).toBe('min-w-0 truncate text-xs text-text');
    expect(view.getByText('This machine').className).toBe('min-w-0 truncate text-xs text-faint');
    expect(view.getByText('Server 0.0.6').tagName).toBe('SPAN');
    expect(view.getByRole('img', { name: 'Connected' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-positive',
    );
    expect(buttonsOf(container)).toStrictEqual([]);
  });

  test('[REMO5-BUS-U02] a remote one connected: the address in code letters, the state in words and the version of the server there, with reconnect and remove', () => {
    document.documentElement.lang = 'en';
    const { remotes, done } = remotesOf();
    const { container } = render(<RemoteComponent machine={farm} remotes={remotes} />);
    const view = within(container);
    expect(view.getByText('ana@fazenda:2222').className).toBe(
      'min-w-0 truncate text-xs text-faint font-mono',
    );
    expect(view.getByText('Connected', { selector: 'span' }).className).toBe(
      'min-w-0 truncate text-xs text-faint',
    );
    expect(view.getByText('Server 0.0.7').tagName).toBe('SPAN');
    expect(buttonsOf(container)).toStrictEqual(['Reconnect', 'Remove Fazenda']);
    fireEvent.click(view.getByRole('button', { name: 'Reconnect' }));
    expect(done).toStrictEqual(['reconnect fazenda']);
  });

  test('[REMO5-BUS-U03] one that is not connected says what to do in plain words and what ssh said, with the dot of the state', () => {
    document.documentElement.lang = 'pt';
    const denied: Machine = {
      ...farm,
      state: 'unauthorized',
      error: 'Permission denied (publickey).',
      server: null,
    };
    const { container, rerender } = render(
      <RemoteComponent machine={denied} remotes={remotesOf().remotes} />,
    );
    const view = within(container);
    expect(
      view.getByText(
        'O ssh não aceitou nenhuma chave deste aparelho. Ponha a sua chave pública lá (ssh-copy-id) e reconecte.',
      ).className,
    ).toBe('text-xs text-muted');
    expect(view.getByText('Permission denied (publickey).').className).toBe(
      'text-xs text-faint font-mono',
    );
    expect(view.getByRole('img', { name: 'Acesso negado' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-danger',
    );
    rerender(
      <RemoteComponent
        machine={{ ...denied, state: 'connecting', error: null }}
        remotes={remotesOf().remotes}
      />,
    );
    expect(view.getByText('Tentando conectar…').tagName).toBe('P');
    expect(view.getByRole('img', { name: 'Conectando' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current animate-pulse text-faint',
    );
    document.documentElement.lang = 'en';
  });

  test('[REMO5-BUS-U04] removing asks on the row itself, saying the server there keeps running; cancelling does nothing, confirming removes', () => {
    document.documentElement.lang = 'en';
    const { remotes, done } = remotesOf();
    const { container } = render(<RemoteComponent machine={farm} remotes={remotes} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Remove Fazenda' }));
    expect(
      view.getByText('Take Fazenda off the list? The server there keeps running.').className,
    ).toBe('text-xs text-muted');
    expect(buttonsOf(container)).toStrictEqual(['Cancel', 'Remove']);
    fireEvent.click(view.getByText('Cancel'));
    expect(buttonsOf(container)).toStrictEqual(['Reconnect', 'Remove Fazenda']);
    expect(done).toStrictEqual([]);
    fireEvent.click(view.getByRole('button', { name: 'Remove Fazenda' }));
    fireEvent.click(view.getByText('Remove'));
    expect(done).toStrictEqual(['remove fazenda']);
    expect(buttonsOf(container)).toStrictEqual(['Reconnect', 'Remove Fazenda']);
  });

  test('[REMO5-BUS-U05] with an action going on for it, its buttons wait and the reconnect one spins', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <RemoteComponent machine={farm} remotes={remotesOf({ busy: 'fazenda' }).remotes} />,
    );
    const reconnect = within(container).getByRole('button', { name: 'Reconnect' });
    expect(reconnect.hasAttribute('disabled')).toBe(true);
    expect(reconnect.querySelector('svg')?.getAttribute('data-icon')).toBe('loading');
    expect(
      within(container).getByRole('button', { name: 'Remove Fazenda' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  test('[REMO5-BUS-U06] a remote one whose key is to check has the button for it before the others, which waits with them while an action goes on; connected, or with no way to check given, there is no such button', () => {
    document.documentElement.lang = 'pt';
    const untrusted: Machine = { ...farm, state: 'untrusted', server: null };
    const checked: string[] = [];
    const { container, rerender } = render(
      <RemoteComponent
        machine={untrusted}
        onCheck={(machine) => checked.push(machine.id)}
        remotes={remotesOf().remotes}
      />,
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Conferir a chave',
      'Reconectar',
      'Remover Fazenda',
    ]);
    fireEvent.click(within(container).getByText('Conferir a chave'));
    expect(checked).toStrictEqual(['fazenda']);
    rerender(
      <RemoteComponent
        machine={untrusted}
        onCheck={(machine) => checked.push(machine.id)}
        remotes={remotesOf({ busy: 'fazenda' }).remotes}
      />,
    );
    expect(within(container).getByText('Conferir a chave').hasAttribute('disabled')).toBe(true);
    rerender(<RemoteComponent machine={untrusted} remotes={remotesOf().remotes} />);
    expect(buttonsOf(container)).toStrictEqual(['Reconectar', 'Remover Fazenda']);
    rerender(
      <RemoteComponent
        machine={farm}
        onCheck={(machine) => checked.push(machine.id)}
        remotes={remotesOf().remotes}
      />,
    );
    expect(buttonsOf(container)).toStrictEqual(['Reconectar', 'Remover Fazenda']);
    document.documentElement.lang = 'en';
  });

  test('[REMO5-BUS-U07] connected with a server of another version than the one of this machine, a line below says the two versions and the commands that update the one there; this machine and a remote of the same version say nothing', () => {
    document.documentElement.lang = 'pt';
    const behind = render(
      <RemoteComponent machine={farm} remotes={remotesOf().remotes} version="0.0.6" />,
    );
    expect(
      within(behind.container).getByText(
        'O servidor de lá é da versão 0.0.7; o desta máquina, da 0.0.6. Para atualizar o de lá, instale o pacote novo nela:',
      ).className,
    ).toBe('text-xs text-muted');
    expect(behind.container.querySelector('pre')?.textContent).toBe(
      'tar -xzf verbo-ade-server-<versão>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
    );
    const same = render(
      <RemoteComponent machine={farm} remotes={remotesOf().remotes} version="0.0.7" />,
    );
    expect(same.container.querySelector('pre')).toBe(null);
    const here = render(
      <RemoteComponent machine={local} remotes={remotesOf().remotes} version="0.0.9" />,
    );
    expect(here.container.querySelector('pre')).toBe(null);
    const down = render(
      <RemoteComponent
        machine={{ ...farm, state: 'offline' }}
        remotes={remotesOf().remotes}
        version="0.0.6"
      />,
    );
    expect(down.container.querySelector('pre')).toBe(null);
    document.documentElement.lang = 'en';
  });

  test('[REMO5-BUS-U08] out of reach, the state in a word sits under the name, and what to do has a line of its own under the row, at full width, not squeezed beside the buttons; everything of one machine is one block of the card', () => {
    document.documentElement.lang = 'en';
    const down: Machine = { ...farm, state: 'offline', error: 'ssh: timed out', server: null };
    const { container } = render(<RemoteComponent machine={down} remotes={remotesOf().remotes} />);
    const view = within(container);
    expect(container.children).toHaveLength(1);
    expect(view.getByText('No answer', { selector: 'span' }).className).toBe(
      'min-w-0 truncate text-xs text-faint',
    );
    const advice = view.getByText(
      'The machine did not answer. It is tried again on its own; check the network and the address.',
    );
    const head = view.getByRole('button', { name: 'Reconnect' }).parentElement;
    expect(head?.contains(advice)).toBe(false);
    expect(head?.nextElementSibling?.contains(advice)).toBe(true);
    expect(head?.nextElementSibling?.textContent).toBe(
      'The machine did not answer. It is tried again on its own; check the network and the address.ssh: timed out',
    );
    const up = render(<RemoteComponent machine={farm} remotes={remotesOf().remotes} />);
    expect(up.container.firstElementChild?.children).toHaveLength(1);
  });
});
