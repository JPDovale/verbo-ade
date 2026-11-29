import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { PackArt } from './pack-art.primitive';

/** Um pacote pequeno, com uma parte de cada coisa que o motor entende. */
const PACK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="luz"><stop offset="0" class="glint" stop-color="currentColor"/></linearGradient></defs>
  <circle data-for="agent" data-shape="sun flower" r="1" fill="url(#luz)"/>
  <circle data-for="agent" data-state="asking done" r="2"/>
  <circle data-detail="" r="3"/>
  <g data-follow="" class="ink" fill="currentColor"><g data-motion="breathe sleeping:dim"><circle r="4"/></g></g>
  <g data-for="mark" data-slot="logo" transform="translate(1 2)"/>
</svg>`;

/** Desenha dentro de um svg, com o pacote dado. */
function drawn(art: React.ReactNode, source: string | undefined = PACK) {
  const { container } = render(
    <PackArt source={source}>
      <svg>{art}</svg>
    </PackArt>,
  );
  return container;
}

/** Os raios dos círculos desenhados, na ordem. */
function radiiOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('circle'), (circle) => circle.getAttribute('r'));
}

describe('PackArt', () => {
  test('[PACKAR-BUS-U01] draws only what fits the subject, the shape, the state and the size', () => {
    expect(
      radiiOf(drawn(<PackArt detail seed="a" shape="sun" state="done" subject="agent" />)),
    ).toStrictEqual(['1', '2', '3', '4']);
    expect(
      radiiOf(drawn(<PackArt detail={false} seed="a" shape="hexa" subject="agent" />)),
    ).toStrictEqual(['4']);
    expect(radiiOf(drawn(<PackArt detail seed="a" subject="mark" />))).toStrictEqual(['3', '4']);
  });

  test('[PACKAR-BUS-U02] each drawing has its own ids, and url(#…) points to them', () => {
    const container = drawn(<PackArt detail seed="a" shape="sun" subject="agent" />);
    const id = container.querySelector('linearGradient')?.id ?? '';
    expect(id.startsWith('pack-')).toBe(true);
    expect(id.endsWith('-luz')).toBe(true);
    expect(container.querySelector('circle')?.getAttribute('fill')).toBe(`url(#${id})`);
  });

  test('[PACKAR-BUS-U03] ink and glint paint the currentColor of the element', () => {
    const container = drawn(<PackArt detail seed="a" subject="agent" />);
    expect(container.querySelector('stop')?.getAttribute('class')).toBe('text-mascot-glint');
    expect(container.querySelector('[data-follow]')?.getAttribute('class')).toBe('text-mascot-ink');
  });

  test('[PACKAR-BUS-U04] the motion wraps the element, the one of the state taking its place; a mark stays still', () => {
    const idle = drawn(<PackArt detail seed="a" subject="agent" />);
    const asleep = drawn(<PackArt detail seed="a" state="sleeping" subject="agent" />);
    const mark = drawn(<PackArt detail seed="a" subject="mark" />);
    expect(idle.querySelector('circle[r="4"]')?.closest('[class*="mascot"]')?.innerHTML).toBe(
      '<g><circle r="4"></circle></g>',
    );
    expect(
      idle.querySelector('circle[r="4"]')?.parentElement?.parentElement?.getAttribute('class'),
    ).toBe('origin-center motion-safe:animate-mascot-breathe');
    expect(
      asleep.querySelector('circle[r="4"]')?.parentElement?.parentElement?.getAttribute('class'),
    ).toBe('opacity-30');
    expect(mark.querySelector('[class*="animate"]')).toBe(null);
  });

  test('[PACKAR-BUS-U05] the mark gets the logo of the provider in its slot', () => {
    const container = drawn(<PackArt detail logo="M0 0h1" seed="a" subject="mark" />);
    expect(container.querySelector('g[transform="translate(1 2)"]')?.innerHTML).toBe(
      '<path d="M0 0h1" fill-rule="evenodd"></path>',
    );
  });

  test('[PACKAR-BUS-U06] leaves out scripts, styles, images, events, links and outside urls', () => {
    const container = drawn(
      <PackArt detail seed="a" subject="agent" />,
      `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><style>*{}</style>
        <image href="https://exemplo.test/x.png"/><foreignObject/><a href="https://exemplo.test"/>
        <circle r="5" onclick="alert(1)" style="fill:red" href="#x" class="fixed inset-0" fill="url(https://exemplo.test/x)"/></svg>`,
    );
    expect(container.querySelector('svg')?.innerHTML).toBe(
      '<g class="transition-all"><circle r="5"></circle></g>',
    );
  });

  test('[PACKAR-BUS-U07] a text that is not an SVG draws nothing', () => {
    const container = drawn(<PackArt detail seed="a" subject="agent" />, '<html></html>');
    expect(container.querySelector('svg')?.innerHTML).toBe('<g class="transition-all"></g>');
  });

  test('[PACKAR-BUS-U08] without a chosen pack, draws with the Eclipse', () => {
    const { container } = render(
      <svg>
        <PackArt detail seed="a" shape="classic" subject="agent" />
      </svg>,
    );
    expect(container.querySelector('circle.text-mascot-ink')?.getAttribute('r')).toBe('21');
  });

  test('[PACKAR-BUS-U09] what follows moves towards a cursor nearby, unless the agent sleeps', () => {
    const awake = drawn(<PackArt detail seed="a" subject="agent" />);
    const asleep = drawn(<PackArt detail seed="a" state="sleeping" subject="agent" />);
    fireEvent.mouseMove(window, { clientX: 100, clientY: 0 });
    expect(awake.querySelector<SVGElement>('[data-follow]')?.style.translate).toBe('3.5px 0.0px');
    expect(asleep.querySelector<SVGElement>('[data-follow]')?.style.translate).toBe('');
    fireEvent.mouseMove(window, { clientX: 900, clientY: 0 });
    expect(awake.querySelector<SVGElement>('[data-follow]')?.style.translate).toBe('');
  });
});
