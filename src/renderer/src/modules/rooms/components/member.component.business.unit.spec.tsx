import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { MemberComponent } from './member.component';

const runtime: Agent['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { icon: 'hexagon', color: 'cyan' },
  runtime,
  systemPrompt: '',
};
const sirius: Agent = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { icon: 'sun-medium', color: 'amber' },
  runtime,
  systemPrompt: '',
};
const altair: Agent = {
  slug: 'altair',
  name: 'Escritor',
  description: '',
  codename: 'Altair',
  avatar: { icon: 'flower', color: 'pink' },
  runtime,
  systemPrompt: '',
};

describe('MemberComponent', () => {
  test('[RMMBRC-BUS-U01] shows the face, the name and, beside a chosen name, the codename', () => {
    const { container } = render(<MemberComponent agent={vega} />);
    expect(container.textContent).toBe('RevisoraVega');
    expect(container.querySelector('[data-avatar]')?.getAttribute('data-avatar')).toBe('hexagon');
    expect(container.querySelector('[data-avatar]')?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-7 rounded-lg ring-1 ring-line-strong text-mascot-cyan',
    );
  });

  test('[RMMBRC-BUS-U02] an agent named after its codename shows the name once', () => {
    const { container } = render(<MemberComponent agent={sirius} />);
    expect(container.textContent).toBe('Sirius');
  });

  test('[RMMBRC-BUS-U03] an agent without avatar gets the default icon', () => {
    const { container } = render(
      <MemberComponent agent={{ ...altair, avatar: undefined, codename: undefined }} />,
    );
    expect(container.textContent).toBe('Escritor');
    expect(container.querySelector('[data-avatar]')?.getAttribute('data-avatar')).toBe('bot');
  });
});
