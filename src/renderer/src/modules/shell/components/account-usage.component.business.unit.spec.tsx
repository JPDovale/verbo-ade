import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';
import { AccountUsageComponent } from './account-usage.component';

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

describe('AccountUsageComponent', () => {
  test('[SHACUC-BUS-U01] the details of an account stand alone, numbered among those of the same provider', () => {
    document.documentElement.lang = 'en';
    const other = { ...codex, connection: 'codex-trabalho', label: 'Trabalho' };
    const { container } = render(
      <AccountUsageComponent account={other} all={[codex, claude, other]} />,
    );
    const view = within(container);
    expect(view.getByText('Trabalho').tagName).toBe('SPAN');
    expect(view.getByText('plus plan').tagName).toBe('SPAN');
    expect(view.getByText('91%').tagName).toBe('SPAN');
    expect(view.getByText('2').tagName).toBe('SPAN');
    expect(view.queryByRole('button')).toBe(null);
  });

  test('[SHACUC-BUS-U02] an account whose usage could not be read says so, with the reason', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<AccountUsageComponent account={claude} all={[codex, claude]} />);
    expect(within(container).getByText('sem rede').tagName).toBe('P');
  });

  test('[SHACUC-BUS-U03] the percent of each window keeps the width of 100%, in equal-width digits, whatever it is', () => {
    document.documentElement.lang = 'en';
    const windows: AccountUsage['windows'] = [
      { kind: 'session', used: 5 },
      { kind: 'weekly', used: 50 },
      { kind: 'opus', used: 100 },
    ];
    const { container } = render(
      <AccountUsageComponent account={{ ...codex, windows }} all={[codex]} />,
    );
    const view = within(container);
    expect(view.getByText('5 hours').nextElementSibling?.nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>5%</span>',
    );
    expect(view.getByText('Week').nextElementSibling?.nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>50%</span>',
    );
    expect(view.getByText('Opus (week)').nextElementSibling?.nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>100%</span>',
    );
  });
});
