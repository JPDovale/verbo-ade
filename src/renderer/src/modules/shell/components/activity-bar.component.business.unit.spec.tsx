import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ActivityBarComponent, type Section } from './activity-bar.component';

/** Os botões como quem usa o app os vê: o nome, o desenho, se está ativo e o estilo. */
function buttonsOf(container: HTMLElement) {
  return within(container)
    .getAllByRole('button')
    .map((button) => ({
      label: button.getAttribute('aria-label'),
      pressed: button.getAttribute('aria-pressed'),
      icon: button.querySelector('svg')?.getAttribute('class'),
      className: button.className,
    }));
}

const SQUARE =
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-8 rounded-lg';
const ACTIVE = `${SQUARE} bg-line text-text`;
const IDLE = `${SQUARE} text-faint hover:bg-line hover:text-text`;
const NOTHING = (): void => undefined;

describe('ActivityBarComponent', () => {
  test('[SHACTC-BUS-U01] the sidebar toggle above the work section (chats, agents and rooms), the active one, with the browser and the automations below it, and Settings at the bottom', () => {
    const { container } = render(
      <ActivityBarComponent
        collapsed={false}
        automating={false}
        browsing={false}
        onAutomate={NOTHING}
        onBrowse={NOTHING}
        onSelect={NOTHING}
        onToggle={NOTHING}
        section="agents"
      />,
    );
    expect(buttonsOf(container)).toStrictEqual([
      {
        label: 'Hide the sidebar',
        pressed: 'false',
        icon: 'lucide lucide-panel-left-close lucide-sidebar-close shrink-0 size-4',
        className: IDLE,
      },
      {
        label: 'Conversations',
        pressed: 'true',
        icon: 'lucide lucide-messages-square shrink-0 size-4',
        className: ACTIVE,
      },
      {
        label: 'Browser',
        pressed: 'false',
        icon: 'lucide lucide-globe shrink-0 size-4',
        className: IDLE,
      },
      {
        label: 'Automations',
        pressed: 'false',
        icon: 'lucide lucide-calendar-clock shrink-0 size-4',
        className: IDLE,
      },
      {
        label: 'Settings',
        pressed: 'false',
        icon: 'lucide lucide-settings shrink-0 size-4',
        className: IDLE,
      },
    ]);
    const bar = container.firstElementChild;
    expect(bar?.className).toBe('flex shrink-0 items-center bg-chrome w-12 flex-col gap-1 pb-3');
    expect(bar?.children[4]?.className).toBe('flex-1');
  });

  test('[SHACTC-BUS-U02] marks Settings as the active section', () => {
    const { container } = render(
      <ActivityBarComponent
        collapsed={false}
        automating={false}
        browsing={false}
        onAutomate={NOTHING}
        onBrowse={NOTHING}
        onSelect={NOTHING}
        onToggle={NOTHING}
        section="settings"
      />,
    );
    expect(buttonsOf(container).map((button) => button.pressed)).toStrictEqual([
      'false',
      'false',
      'false',
      'false',
      'true',
    ]);
  });

  test('[SHACTC-BUS-U03] pressing a section hands it to onSelect', () => {
    const chosen: Section[] = [];
    const { container } = render(
      <ActivityBarComponent
        collapsed={false}
        automating={false}
        browsing={false}
        onAutomate={NOTHING}
        onBrowse={NOTHING}
        onSelect={(section) => chosen.push(section)}
        onToggle={NOTHING}
        section="agents"
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByLabelText('Settings'));
    fireEvent.click(view.getByLabelText('Conversations'));
    expect(chosen).toStrictEqual(['settings', 'agents']);
    expect(view.queryByLabelText('Chats')).toBe(null);
  });

  test('[SHACTC-BUS-U04] with the sidebar hidden, the toggle offers to show it, and pressing it asks to toggle', () => {
    const toggled: string[] = [];
    const { container } = render(
      <ActivityBarComponent
        collapsed
        automating={false}
        browsing={false}
        onAutomate={NOTHING}
        onBrowse={NOTHING}
        onSelect={NOTHING}
        onToggle={() => toggled.push('toggle')}
        section="agents"
      />,
    );
    const toggle = within(container).getByRole('button', { name: 'Show the sidebar' });
    expect(toggle.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-panel-left-open lucide-sidebar-open shrink-0 size-4',
    );
    fireEvent.click(toggle);
    expect(toggled).toStrictEqual(['toggle']);
  });

  test('[SHACTC-BUS-U05] the browser button is marked while its window is open, and pressing it asks to open', () => {
    const asked: string[] = [];
    const { container } = render(
      <ActivityBarComponent
        automating={false}
        browsing
        collapsed={false}
        onAutomate={NOTHING}
        onBrowse={() => asked.push('browse')}
        onSelect={NOTHING}
        onToggle={NOTHING}
        section="agents"
      />,
    );
    const browser = within(container).getByRole('button', { name: 'Browser' });
    expect(browser.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(browser);
    expect(asked).toStrictEqual(['browse']);
  });

  test('[SHACTC-BUS-U06] the automations button is marked while their page is open, and pressing it asks to open', () => {
    const asked: string[] = [];
    const { container } = render(
      <ActivityBarComponent
        automating
        browsing={false}
        collapsed={false}
        onAutomate={() => asked.push('automate')}
        onBrowse={NOTHING}
        onSelect={NOTHING}
        onToggle={NOTHING}
        section="agents"
      />,
    );
    const automations = within(container).getByRole('button', { name: 'Automations' });
    expect(automations.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(automations);
    expect(asked).toStrictEqual(['automate']);
  });

  test('[SHACTC-BUS-U07] the windows of the chosen project sit right under the work section, each marked while open, and pressing one asks for it', () => {
    const asked: string[] = [];
    const { container } = render(
      <ActivityBarComponent
        automating={false}
        browsing={false}
        collapsed={false}
        onAutomate={NOTHING}
        onBrowse={NOTHING}
        onSelect={NOTHING}
        onToggle={NOTHING}
        section="agents"
        tools={[
          {
            icon: 'gallery',
            label: 'Agents and rooms of Loja',
            active: true,
            onPress: () => asked.push('gallery'),
          },
          {
            icon: 'lab',
            label: 'Tests of Loja',
            active: false,
            onPress: () => asked.push('tests'),
          },
        ]}
      />,
    );
    expect(buttonsOf(container).map(({ label, pressed }) => `${label}:${pressed}`)).toStrictEqual([
      'Hide the sidebar:false',
      'Conversations:true',
      'Agents and rooms of Loja:true',
      'Tests of Loja:false',
      'Browser:false',
      'Automations:false',
      'Settings:false',
    ]);
    fireEvent.click(within(container).getByRole('button', { name: 'Tests of Loja' }));
    expect(asked).toStrictEqual(['tests']);
  });
});
