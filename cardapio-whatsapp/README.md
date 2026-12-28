# Cardápio WhatsApp — pedido direto, sem comissão de plataforma

Complemento vendável para restaurante ou lanchonete: o cliente monta o pedido
numa página própria do negócio e envia tudo pronto para o WhatsApp do
restaurante. A marca desta demonstração (**Sabor & Brasa**), o número de
WhatsApp, a chave Pix, os bairros e os preços são fictícios e configuráveis —
nenhum dado pessoal aparece na página.

## O que funciona na demonstração

- **Cardápio por categorias com busca** (ignora acento e caixa: "pao" acha
  "Pão de alho"), 18 itens de exemplo em 6 categorias.
- **Carrinho completo**: adicionar, aumentar/diminuir quantidade, remover item
  e **observação por item** (ex.: sem cebola, ponto da carne).
- **Pedido mínimo configurável** (exemplo: R$ 30,00 em produtos, antes de
  desconto e taxa), com barra de progresso e aviso exato do que falta:
  "Faltam R$ 7,50…". O botão de enviar só libera quando o mínimo é atingido.
- **Taxa de entrega por bairro** em lista configurável (exemplo: Centro
  R$ 5,00, Jardim das Flores R$ 7,00, Vila Nova R$ 9,00, Alto da Serra
  R$ 12,00) e **retirada no balcão grátis**. Bairro fora da lista não fecha
  pedido de entrega.
- **Cupom de primeira compra `BEMVINDO10`**: 10% sobre os produtos, **teto de
  R$ 15,00**, **uma vez por número de WhatsApp** (controle local nesta demo).
- **Tempo estimado** = preparo base + fila da cozinha (pedidos na frente ×
  minutos por pedido) + tempo de entrega do bairro. Retirada mostra só o
  preparo.
- **Subtotal, desconto, taxa e total calculados em centavos** (inteiros, sem
  erro de arredondamento de ponto flutuante).
- **Checkout pelo WhatsApp**: gera a mensagem completa do pedido (cliente,
  itens com observações, cupom, taxa/retirada, endereço, total, tempo
  estimado e forma de pagamento) e abre `https://wa.me/<número do negócio>`
  com o texto pronto. O restaurante confirma na conversa antes de preparar.
- **Pagamento sem guardar cartão**: Pix do negócio (chave exibida, com botão
  de copiar e orientação de conferir recebedor/valor) ou **link seguro da
  operadora de pagamento** (configurável; vazio = o negócio envia o link na
  conversa). **Não há campo de cartão** em lugar nenhum, e texto livre
  (nome, endereço, observações) que **parece número de cartão é recusado**
  antes de montar a mensagem.
- **Painel do dono protegido** (login demonstrativo reaproveitado do padrão
  da casa, com `data-negocio` próprio): senha forte com hash e sal, bloqueio
  após tentativas erradas, verificação em duas etapas por aplicativo
  autenticador com códigos de recuperação, sessão que expira por inatividade,
  registro de acessos e desconectar de todos os aparelhos. Dentro do painel:
  pedidos de teste, faturamento de teste, **ticket médio**, cupons usados
  (WhatsApp mascarado) e **ajuste de pedido mínimo, preparo base, fila, taxa
  e tempo por bairro** — os ajustes já valem no cardápio da mesma página.
- Responsivo, sem imagens externas obrigatórias (ícones em emoji e CSS),
  `_headers` com CSP restritiva e `sw.js` para abrir com internet fraca.

## Sobre "sem comissão" — o que é e o que não é

- **Não há comissão de plataforma de delivery**: o pedido não passa por
  marketplace; chega direto no WhatsApp do negócio. É esse o custo que a
  página elimina.
- **Custos que continuam existindo**, conforme o contrato de cada negócio:
  taxas da operadora de pagamento no cartão/link (percentual e prazo de
  recebimento variam por operadora e plano), eventuais tarifas do Pix no
  banco/conta do negócio, custo do entregador ou da entrega terceirizada, e
  hospedagem/domínio da página. Preço, parcelas e taxa para o cliente final
  devem aparecer antes da confirmação, como a operadora apresenta.
- O cupom de primeira compra é desconto do próprio negócio; o teto existe
  para o custo da campanha ser previsível.

## Limites desta demonstração (sem servidor)

- Tudo roda no navegador: pedidos de teste, cupons usados, ajustes do painel
  e a credencial do dono ficam **só neste aparelho** (`localStorage`/
  `sessionStorage`). Trocar de aparelho ou limpar o navegador apaga.
- O controle "uma vez por WhatsApp" do cupom é **local**: sem servidor, ele
  não impede reuso em outro aparelho/navegador. Num cliente real, cupom,
  pedidos, login do dono e registro de acessos rodam no servidor, com o
  mesmo desenho de segurança.
- Não há confirmação automática de pagamento, impressão de comanda, controle
  de estoque nem status do pedido em tempo real — a confirmação é a conversa
  no WhatsApp. Esses itens entram na versão com servidor, se o cliente quiser.
- O tempo estimado é uma estimativa configurável, não uma promessa: a
  mensagem pede confirmação do restaurante.
- Preços, itens esgotados e horários de funcionamento são editados no código
  (ou no painel, para mínimo/taxas/tempos) nesta demo.

## Como adaptar para um cliente real

1. Em `cardapio-core.js`, ajuste `CONFIG_PADRAO`: nome do negócio, WhatsApp
   real (só dígitos, com 55 + DDD), pedido mínimo, tempos, cupom (código,
   percentual, teto), lista de bairros com taxa/tempo, chave Pix e nome do
   recebedor, e `linkOperadora` se o negócio já tiver link fixo.
2. Em `script.js`, troque o `CARDAPIO` pelos itens, descrições e preços reais
   (preço sempre em centavos: R$ 38,90 = `3890`).
3. Troque título, textos e cores (`estilo.css`) pela identidade do negócio.
4. Publique os arquivos estáticos com os `_headers` (Netlify ou equivalente)
   e teste um pedido de ponta a ponta no WhatsApp real antes de divulgar.
5. Para produção com vários aparelhos/equipe, evoluir para servidor:
   pedidos e cupons centralizados, login do dono no servidor, confirmação de
   pagamento da operadora e, se fizer sentido, impressão/status.

## Arquivos

| Arquivo | Papel |
|---|---|
| `index.html` | Página: cardápio, pedido, checkout, painel e login do dono |
| `estilo.css` | Identidade visual responsiva do nicho |
| `cardapio-core.js` | Regras centrais puras (mínimo, taxa, cupom, tempo, total, WhatsApp, mensagem) — roda no navegador e em Node |
| `script.js` | Interface: cardápio, carrinho, checkout, painel demonstrativo |
| `seguranca.js` / `seguranca.css` | Área do dono: senha forte, duas etapas, sessão, acessos |
| `sw.js` | Cache do essencial para internet fraca |
| `_headers` | Cabeçalhos de segurança (CSP, anti-frame, etc.) |
| `tests/cardapio-core.test.js` | Testes das regras centrais |
| `docs/seguranca-e-pagamento.md` | Desenho de segurança e pagamento |

## Testes

```bash
node --test tests/cardapio-core.test.js
node --check cardapio-core.js && node --check script.js && node --check seguranca.js
python3 -m http.server 8000   # depois abra http://localhost:8000
```

Cobertura: pedido mínimo e falta exata, taxa por bairro/retirada/bairro fora
da lista, cupom com percentual/teto/código errado/reuso por WhatsApp, tempo
estimado com fila, total em centavos, validação de WhatsApp brasileiro,
escape de HTML, detecção de texto que parece cartão, busca sem acento,
mensagem completa do pedido + link `wa.me`, ticket médio e validação dos
ajustes do painel.
