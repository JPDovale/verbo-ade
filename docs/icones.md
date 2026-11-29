# Pacotes de ícones

Os mascotes dos agentes e as marcas dos provedores (Claude Code, Codex, GitHub) são desenhados por um **pacote de ícones**: um único arquivo SVG. O app vem com sete (`eclipse`, o padrão, `estrela`, `constelacao`, `neon`, `pixel`, `planeta` e `terminal`) e lê os seus de `~/.verbo-ade/icons/<id>.svg`. A escolha fica em Configurações → Aparência → Ícones.

Para criar um pacote, copie um dos embutidos (os `pack-*.svg` de [src/renderer/src/assets](../src/renderer/src/assets); o [Terminal](../src/renderer/src/assets/pack-terminal.svg) é o mais curto) para a pasta, com outro nome, e edite. O nome do arquivo é o id (kebab-case, até 512 KB); o nome que aparece na lista é o `data-name` da raiz. Os pacotes são lidos ao abrir o app (e ao abrir a Aparência).

## O desenho

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-name="Bolinha">
  <circle cx="32" cy="32" r="24" fill="currentColor" />
  <g data-for="agent" data-follow="" class="ink" fill="currentColor">
    <g data-motion="blink">
      <circle cx="26" cy="32" r="4" />
      <circle cx="38" cy="32" r="4" />
    </g>
  </g>
  <g data-for="mark" class="glint" fill="currentColor" transform="translate(17.6 17.6) scale(1.2)">
    <g data-slot="logo" />
  </g>
</svg>
```

O quadro é sempre de 64 × 64. O que passar dele continua visível (raios, halos).

### Cores

- `currentColor`: a cor do agente (a do avatar) ou a do provedor.
- `class="ink"` ou `class="glint"`: troca o `currentColor` daquele elemento pelo escuro ou pelo branco do app.
- Cores fixas (`fill="#ff8800"`) também valem.

### Quando cada parte aparece

Um elemento com mais de uma condição só aparece quando todas valem. Sem condição, aparece sempre.

| Atributo      | Valores (separados por espaço)                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| `data-for`    | `agent` (mascote), `mark` (marca de provedor)                                                               |
| `data-shape`  | `classic` `chubby` `pointy` `sparkle` `twinkle` `hexa` `hepta` `burst` `sun` `flower` (o formato do avatar) |
| `data-state`  | `idle` `working` `asking` `done` `sleeping`                                                                 |
| `data-manner` | `0` `1` `2` `3`: variações que o app distribui entre os agentes (o desenho dos olhos, por exemplo)          |
| `data-detail` | presente: some nos tamanhos minúsculos                                                                      |

### Movimento

`data-motion` pede uma animação do app, só nos mascotes (as marcas ficam paradas) e respeitando quem pediu menos movimento. Um estado pode trocar a sua: `data-motion="drift working:whirl sleeping:none"`.

| Nome                       | O que faz                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `blink`, `glance`, `lean`  | piscar, olhar em volta e a luz que acompanha o olhar, cada agente no próprio ritmo |
| `scan`                     | os olhos varrem de um lado ao outro                                                |
| `breathe`, `doze`, `cheer` | respirar, respirar dormindo, comemorar uma vez                                     |
| `halo`, `flare`            | o brilho pulsa devagar ou depressa                                                 |
| `drift`, `whirl`, `spin`   | girar devagar, mais rápido, depressa                                               |
| `ping`, `burst`            | uma onda que se abre, repetida ou uma vez                                          |
| `orbit`                    | a lua dá a volta numa órbita de 31 × 10 a partir de `cx="63"`                      |
| `dim`                      | sem animação, só apagado                                                           |

`data-follow=""` faz o elemento seguir o cursor que passa perto. `data-slot="logo"` recebe o traço do logo do provedor (um desenho de 24 × 24: posicione com `transform` no elemento de fora).

## O que é aceito

Um pacote é só desenho. Valem os elementos `g`, `defs`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `mask`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` e `polygon`, com os atributos de geometria, pintura e as condições acima. `url(#id)` só aponta para dentro do próprio arquivo. Scripts, estilos (`<style>`, `style`), imagens, textos, links e eventos são ignorados.
