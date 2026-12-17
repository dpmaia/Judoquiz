# Judô Quiz

O [arquivo de design](https://www.figma.com/design/uzoPfrdZhYBb3rIKqnMupJ) reúne os frames aprovados para celular e desktop.

## Identidade

A página inicial da V1 exibe a mesma ilustração de judô com ou sem API. Para visitantes, as ações principais são **Criar conta** e **Entrar** no modo conectado e **Escolher faixa** e **Treino livre** no modo offline. As telas usam Inter para o texto e Lora nos títulos. IBM Plex Mono aparece nos rótulos de dados, no progresso e nas letras das alternativas.

| Uso | Cor |
| --- | --- |
| Papel e texto | `#FBF8F0` e `#132339` |
| Ações principais e destaque | `#AC3622` e `#F4D45D` |
| Foco e seleção | `#215A91` sobre `#E2EDF8` |
| Acerto | `#174B37` sobre `#E6F2E8` |
| Erro | `#792D2A` sobre `#F8E9E6` |

As cores de graduação acompanham o nome da faixa. A lista e o catálogo também exibem o Kyû. Seleção e feedback usam rótulos e ícones junto da cor.

## Estudo e revisão

- Questões de texto usam uma coluna de até 738 px. No desktop, enunciado e mídia dividem a página com as alternativas. No celular, as alternativas seguem abaixo da mídia.
- A escolha registra a resposta e leva o foco ao feedback. Avançar leva o foco ao novo enunciado.
- O resultado ordena as categorias por número de erros. A revisão preserva a numeração original e reúne a resposta escolhida, a correta, a explicação e a fonte.
- As transições de interação respeitam a preferência por movimento reduzido. A moldura do player mantém a proporção durante preparação e erro.
- As imagens de saudação vêm do banco local em `public/visual-refs/`. As três famílias de fontes são servidas localmente, com as respectivas licenças em `public/fonts/`.
