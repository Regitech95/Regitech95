# Segurança e pagamento — Agenda Anti-Falta

## Princípio do pagamento

O sistema nunca coleta nem armazena dados de cartão. O sinal anti-falta é
pago de duas formas, ambas fora desta página:

1. **Pix do negócio** — chave do próprio estabelecimento; a confirmação é
   conferida pelo dono ou por integração bancária.
2. **Link seguro da operadora de pagamento** — o cliente informa o cartão
   só na página da operadora; o dinheiro cai na conta cadastrada nela; o
   sistema recebe apenas a confirmação (webhook com assinatura verificada).

Preço do serviço, valor do sinal, restante no dia e regra de
remarcação/cancelamento aparecem **antes** do pagamento. Reembolso e crédito
seguem a política escrita do negócio e o Código de Defesa do Consumidor —
a política padrão desta demonstração (remarcar até 4h antes, sinal vira
crédito) é um ponto de partida para o dono ajustar com orientação adequada,
não uma garantia jurídica.

## Proteção da conta do dono

- Senha forte obrigatória, guardada como hash com sal (PBKDF2, 210 mil
  iterações), nunca em texto puro
- Verificação em duas etapas opcional por aplicativo autenticador (TOTP),
  com códigos de recuperação de uso único guardados como hash e segredo
  cifrado com a senha do dono
- Sessão com expiração por inatividade (15 min) e teto de duração
- Bloqueio temporário após tentativas erradas repetidas
- Registro de acessos e botão para desconectar de todos os aparelhos;
  trocar a senha encerra as outras sessões
- Cabeçalhos de segurança (`_headers`): CSP restritiva, anti-clique
  embutido (`frame-ancestors 'none'`), `nosniff`, política de referência
  e de permissões do navegador

## Dados do cliente

A reserva guarda o mínimo para atender: nome, WhatsApp, serviço,
profissional, data/horário e observação opcional. A lista de espera guarda
os mesmos dados do horário desejado, e o aniversário é opcional e só
dia/mês — o ano nunca é pedido. Texto digitado é escapado
antes de ser exibido, o WhatsApp é validado e campos recusam número
parecido com cartão. Num negócio real, esses dados ficam no servidor com
acesso restrito ao dono/equipe, backup, exportação e exclusão a pedido do
cliente, conforme a LGPD.

## Limites honestos desta demonstração

- Sem servidor: reservas, lista de espera, configuração e credencial de
  teste vivem só neste navegador; limpar os dados do navegador apaga tudo.
- Lembretes, convites de encaixe e parabéns de aniversário são gerados como
  texto pronto para copiar; o envio automático (WhatsApp/e-mail) entra na
  versão com servidor e canal oficial do negócio. O encaixe oferecido não
  bloqueia o horário até o dono confirmar a aceitação no painel.
- Horários ocupados de fundo são fictícios e determinísticos; a agenda real
  vem das reservas verdadeiras de cada profissional.
- Nenhum sistema promete segurança absoluta nem fim das faltas: o que ele
  faz é tornar a regra clara, automática e fácil de cumprir dos dois lados.
