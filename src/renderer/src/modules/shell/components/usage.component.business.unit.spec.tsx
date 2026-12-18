import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';
import { UsageComponent } from './usage.component';

const codex: AccountUsage = {
  connection: 'codex-assinatura',
  provider: 'codex',
  label: 'Assinatura',
  status: 'warning',
  plan: 'plus',
  windows: [
    { kind: 'session', used: 5, resetsAt: '2026-11-27T07:10:54.000Z' },
    { kind: 'weekly', used: 91 },
  ],
};
const claude: AccountUsage = {
  connection: 'claude-casa',
  provider: 'claude-code',
  label: 'Casa',
  status: 'unknown',
  windows: [],
  detail: 'sem rede',
};

describe('UsageComponent', () => {
  test('[SHUSGC-BUS-U01] one button per account: the mark of the provider and the bars of the first two windows, in the colour of each', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<UsageComponent accounts={[codex, claude]} />);
    const view = within(container);
    const button = view.getByRole('button', { name: 'Usage of Assinatura' });
    expect(button.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Codex');
    expect(
      Array.from(button.querySelectorAll('rect:last-child')).map((bar) =>
        bar.getAttribute('class'),
      ),
    ).toStrictEqual(['fill-positive', 'fill-accent']);
    expect(
      view
        .getByRole('button', { name: 'Usage of Casa' })
        .querySelectorAll('svg:not([role="img"]) rect'),
    ).toHaveLength(0);
  });

  test('[SHUSGC-BUS-U02] opened, the details: the plan, each window with how much was used and when it resets', () => {
    const { container } = render(<UsageComponent accounts={[codex]} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Usage of Assinatura' }));
    expect(view.getByText('plus plan').tagName).toBe('SPAN');
    expect(view.getByText('5 hours').tagName).toBe('SPAN');
    expect(view.getByText('91%').tagName).toBe('SPAN');
    expect(view.getByText(/^Resets /).className).toBe('text-xs text-faint');
  });

  test('[SHUSGC-BUS-U03] an account whose usage could not be read says so, with why', () => {
    const { container } = render(<UsageComponent accounts={[claude]} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Usage of Casa' }));
    expect(view.getByText('Could not read the usage now.').className).toBe('text-xs text-danger');
    expect(view.getByText('sem rede').className).toBe('text-xs text-faint');
  });

  test('[SHUSGC-BUS-U04] two accounts of the same provider are numbered; the pointer over one opens its details', () => {
    document.documentElement.lang = 'en';
    const other: AccountUsage = { ...codex, connection: 'codex-firma', label: 'ana@firma.com' };
    const { container } = render(<UsageComponent accounts={[codex, claude, other]} />);
    const view = within(container);
    expect(
      ['Usage of Assinatura', 'Usage of Casa', 'Usage of ana@firma.com'].map(
        (name) => view.getByRole('button', { name }).textContent,
      ),
    ).toStrictEqual(['1', '', '2']);
    fireEvent.pointerEnter(view.getByRole('button', { name: 'Usage of ana@firma.com' }));
    expect(view.getByText('ana@firma.com').tagName).toBe('SPAN');
  });

  test('[SHUSGC-BUS-U05] opened, the details of each account come out of its own button, above it and from its left edge', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<UsageComponent accounts={[codex, claude]} />);
    const view = within(container);
    const first = view.getByRole('button', { name: 'Usage of Assinatura' });
    const second = view.getByRole('button', { name: 'Usage of Casa' });
    fireEvent.click(second);
    expect(first.nextElementSibling).toBe(null);
    expect(second.nextElementSibling?.className).toBe('absolute left-0 bottom-full z-20 pb-1.5');
    expect(
      second.nextElementSibling?.contains(view.getByText('Could not read the usage now.')),
    ).toBe(true);
    fireEvent.click(second);
    fireEvent.click(first);
    expect(second.nextElementSibling).toBe(null);
    expect(first.nextElementSibling?.className).toBe('absolute left-0 bottom-full z-20 pb-1.5');
    expect(first.nextElementSibling?.contains(view.getByText('plus plan'))).toBe(true);
  });
});
