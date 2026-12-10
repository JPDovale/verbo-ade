import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import notes from '../../../../../../CHANGELOG.md?raw';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { changelog } from '../../../../../shared/kernel/changelog';
import { ok } from '../../../../../shared/kernel/result';
import { ChangelogComponent } from './changelog.component';

afterEach(cleanup);

const [newest, older] = changelog(notes);

/** O processo principal dizendo que a versão dada está rodando. */
function running(current: string): void {
  window.verbo = bridgeOf(verboContracts, () =>
    Promise.resolve(ok({ status: 'idle', current, version: null, progress: null, detail: null })),
  );
}

describe('ChangelogComponent', () => {
  test('[SETCHA-BUS-U01] each release is a card, the newest open, the running one marked as installed', async () => {
    document.documentElement.lang = 'pt';
    running(older?.version ?? '');
    render(<ChangelogComponent />);
    const cards = screen.getAllByRole('button', { name: /^O que mudou na / });
    expect(cards.map((card) => card.getAttribute('aria-label'))).toStrictEqual(
      changelog(notes).map((release) => `O que mudou na ${release.version}`),
    );
    expect(cards.map((card) => card.getAttribute('aria-expanded'))).toStrictEqual(
      changelog(notes).map((release) => String(release.version === newest?.version)),
    );
    await waitFor(() => expect(screen.getAllByText('Instalada')).toHaveLength(1));
    expect(screen.getAllByText('9 de dez. de 2026')).toHaveLength(
      changelog(notes).filter((release) => release.date === '2026-12-09').length,
    );
  });

  test('[SETCHA-BUS-U02] pressing a card opens what changed in it and closes the one that was open', () => {
    document.documentElement.lang = 'pt';
    running(newest?.version ?? '');
    render(<ChangelogComponent />);
    const second = screen.getByRole('button', { name: `O que mudou na ${older?.version ?? ''}` });
    fireEvent.click(second);
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(
      screen
        .getByRole('button', { name: `O que mudou na ${newest?.version ?? ''}` })
        .getAttribute('aria-expanded'),
    ).toBe('false');
    fireEvent.click(second);
    expect(second.getAttribute('aria-expanded')).toBe('false');
  });
});
