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
  avatar: { shape: 'hexa', color: 'cyan' },
  runtime,
  systemPrompt: '',
};
const sirius: Agent = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { shape: 'sun', color: 'amber' },
  runtime,
  systemPrompt: '',
};
const altair: Agent = {
  slug: 'altair',
  name: 'Escritor',
  description: '',
  codename: 'Altair',
  avatar: { shape: 'flower', color: 'pink' },
  runtime,
  systemPrompt: '',
};

describe('MemberComponent', () => {
  test('[RMMBRC-BUS-U01] shows the mascot, the name and, beside a chosen name, the codename', () => {
    const { container } = render(<MemberComponent agent={vega} />);
    expect(container.textContent).toBe('RevisoraVega');
    expect(container.querySelector('[data-mascot]')?.getAttribute('data-mascot')).toBe('hexa');
    expect(container.querySelector('[data-mascot]')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible text-mascot-cyan size-7',
    );
  });

  test('[RMMBRC-BUS-U02] an agent named after its codename shows the name once', () => {
    const { container } = render(<MemberComponent agent={sirius} />);
    expect(container.textContent).toBe('Sirius');
  });

  test('[RMMBRC-BUS-U03] an agent without avatar gets the default mascot', () => {
    const { container } = render(
      <MemberComponent agent={{ ...altair, avatar: undefined, codename: undefined }} />,
    );
    expect(container.textContent).toBe('Escritor');
    expect(container.querySelector('[data-mascot]')?.getAttribute('data-mascot')).toBe('classic');
  });
});
