import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ActivityBarComponent, type Section } from './activity-bar.component';

/** As seções como quem usa o app as vê: o nome, o desenho, se está ativa e o estilo. */
function sectionsOf(container: HTMLElement) {
  return within(container)
    .getAllByRole('button')
    .map((button) => ({
      label: button.getAttribute('aria-label'),
      pressed: button.getAttribute('aria-pressed'),
      icon: button.querySelector('svg')?.getAttribute('class'),
      className: button.className,
    }));
}

const SQUARE = 'no-drag flex items-center justify-center transition-colors size-10 rounded-md';
const ACTIVE = `${SQUARE} bg-surface-raised text-text`;
const IDLE = `${SQUARE} text-muted hover:bg-surface-raised hover:text-text`;

describe('ActivityBarComponent', () => {
  test('[SHACTC-BUS-U01] marks Agentes as the active section, with Configurações at the bottom', () => {
    const { container } = render(<ActivityBarComponent onSelect={() => {}} section="agents" />);
    expect(sectionsOf(container)).toStrictEqual([
      { label: 'Agentes', pressed: 'true', icon: 'lucide lucide-bot size-5', className: ACTIVE },
      {
        label: 'Configurações',
        pressed: 'false',
        icon: 'lucide lucide-settings size-5',
        className: IDLE,
      },
    ]);
    const bar = container.firstElementChild;
    expect(bar?.className).toBe(
      'flex shrink-0 items-center gap-1 border-border bg-surface w-14 flex-col border-r py-2',
    );
    expect(bar?.children[1]?.className).toBe('flex-1');
  });

  test('[SHACTC-BUS-U02] marks Configurações as the active section', () => {
    const { container } = render(<ActivityBarComponent onSelect={() => {}} section="settings" />);
    expect(sectionsOf(container)).toStrictEqual([
      { label: 'Agentes', pressed: 'false', icon: 'lucide lucide-bot size-5', className: IDLE },
      {
        label: 'Configurações',
        pressed: 'true',
        icon: 'lucide lucide-settings size-5',
        className: ACTIVE,
      },
    ]);
  });

  test('[SHACTC-BUS-U03] pressing a section hands it to onSelect', () => {
    const chosen: Section[] = [];
    const { container } = render(
      <ActivityBarComponent onSelect={(section) => chosen.push(section)} section="agents" />,
    );
    const view = within(container);
    fireEvent.click(view.getByLabelText('Configurações'));
    fireEvent.click(view.getByLabelText('Agentes'));
    expect(chosen).toStrictEqual(['settings', 'agents']);
  });
});
