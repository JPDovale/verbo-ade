# O navegador embutido

O Verbo ADE tem um navegador de verdade dentro da janela do app: a pessoa usa as páginas ali mesmo, e os agentes as pilotam para conferir o que fizeram (abrir o servidor de desenvolvimento, clicar, preencher, ler o console e a rede, tirar uma captura).

```
[servidor] agente ── browser_* ──▶ revezamento (RelayRepository)
                                     ▲ browser:wait (espera longa)   │ o pedido
                                     │                               ▼
[interface] main ── PilotService ── WebContentsAdapter ── WebContentsView (uma por aba)
                                     └── browser:answer (a resposta) ─▶ servidor
[interface] renderer ── janela do navegador (abas, endereço, a área onde a página aparece)
```

## Onde ele mora

- **As páginas ficam na interface**, no processo principal do Electron: uma `WebContentsView` por aba, numa sessão só delas (`persist:browser`: cookies e armazenamento fora do app), isolada e sem Node. O adapter (`main/shared/providers/browser/adapters/web-contents.adapter.ts`) fala com cada página pelo protocolo do Chromium (o `debugger` dela): mouse e teclado de verdade (`Input.*`), scripts (`Runtime.evaluate`), console e rede.
- **Os agentes rodam no servidor**, que não tem Electron. Ele pilota o navegador pela conexão que já existe: a interface faz `browser:wait` (espera longa, até 25 s) e recebe o próximo pedido; atende sem esperar o fim (pedidos de chats diferentes andam juntos) e devolve com `browser:answer`. Nada mudou no protocolo da conexão.
- Sem nenhuma interface aberta, os chats não ganham as ferramentas (um turno de rotina, sem ninguém, não tem navegador). Um pedido feito enquanto a interface volta de uma queda espera 5 s por ela; sem resposta em 90 s (mais o que o `browser_wait` pede), o motivo volta ao modelo.

## A janela do navegador

Abre pela barra lateral ("Navegador") e sozinha, quando um agente do contexto atual mexe no navegador de um jeito que se vê (abre uma aba, navega, clica, digita): o contador `driven` do estado sobe e a interface abre a janela, para a pessoa acompanhar. Um agente de outro contexto não abre nada: só a aba do contexto dele, na faixa da barra de título, ganha o sinal "um agente usa o navegador", até a pessoa abrir aquele contexto. Ela fica numa janela própria do mosaico: nada toma o lugar dela, nem ela o de outra. A exceção é o modo foco (Configurações → Aparência), em que nada divide a tela: aberto pela barra de atividades ou por um chat, o navegador vira uma aba à mostra da única janela visível; o que um agente começa a mexer abre numa aba por trás, que aparece na faixa de abas, sem trocar o que está à mostra.

As abas são por contexto: a de um chat é do contexto do chat (pela pasta dele, inclusive a de um sandbox); a da pessoa (aberta à mão, ou o popup de uma aba dela) é do contexto em que a interface a viu pela primeira vez. A aba de um chat apagado, ou de um projeto fechado, não tem mais contexto e aparece na Pessoal, para não ficar invisível (e a pessoa poder fechá-la); enquanto a lista dos chats não chega, a aba de um chat também não aparece em nenhum. A janela do navegador mostra só as abas do contexto dela, e a área mostra a aba à mostra nele: a ativa, se é dele; senão a última que ele mostrou; senão a última dele. Por isso `browser:place` leva a aba (`{ bounds, tab }`): a área mostra a aba dada, nunca a ativa de outro contexto, e `tab` nulo ou uma aba que não existe não mostram nada.

A página é desenhada pelo Electron por cima da página do app, na área da janela (`Viewport`), que conta onde está a cada quadro em que muda. Por isso o que for do app e passar por cima dessa área (um menu aberto, soltar uma janela arrastada sobre ela) fica embaixo da página. As abas escondidas ficam do mesmo tamanho da área (ou 1280×800, sem a janela aberta), para o agente ver o mesmo layout que a pessoa.

Cada aba mostra de quem é: as da pessoa com o globo, as de um agente com o ícone dele, e o cabeçalho diz qual chat usa a aba à mostra.

## As ferramentas dos chats

Os nomes são em inglês; cada chat usa a aba dele (a última que usou, ou uma nova), a menos que diga outra (`tab`).

| Ferramenta           | O que faz                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `browser_tabs`       | Lista, abre (da conversa), põe à mostra e fecha abas                                         |
| `browser_navigate`   | Leva a aba a um endereço e espera carregar; `back`, `forward`, `reload`                      |
| `browser_read`       | O texto visível e os elementos com que dá para interagir, cada um com uma referência (`e12`) |
| `browser_screenshot` | A captura da parte visível, em imagem (no tamanho da página: os pontos batem com os cliques) |
| `browser_click`      | Clica num elemento (pela referência) ou num ponto, como um mouse                             |
| `browser_type`       | Digita num campo (ou onde o foco está), com `clear` e `submit`                               |
| `browser_press`      | Aperta uma tecla ou um atalho (`Enter`, `Shift+Tab`, `ctrl+a`)                               |
| `browser_scroll`     | Rola numa direção, ou até um elemento aparecer                                               |
| `browser_evaluate`   | Roda JavaScript na página (com `await`); o valor volta em JSON                               |
| `browser_logs`       | O console (mensagens e erros) ou a rede (método, endereço, status), com `errors` e `filter`  |
| `browser_wait`       | Espera um texto aparecer, ou alguns segundos                                                 |

As duas pontas recebem as ferramentas pelo servidor MCP do app (`verbo`) e as usam sem pedir: o Claude Code pelo `allowedTools`, o Codex pelo `default_tools_approval_mode = "approve"` do servidor `verbo`. A captura volta ao modelo como imagem nas duas.
