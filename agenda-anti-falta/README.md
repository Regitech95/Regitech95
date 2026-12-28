# Agenda Anti-Falta — barbearia, salão e estética

Sistema demonstrativo de agendamento com **sinal anti-falta** para negócios de
horário marcado: o cliente reserva, paga um sinal pequeno para garantir o
horário, recebe lembrete antes e pode remarcar sem constrangimento. A cadeira
não fica vazia por falta sem aviso.

> Marca (Studio Vitta), profissionais, serviços, preços e horários são
> fictícios. Nenhum pagamento real é feito nesta demonstração e nenhuma
> redução de faltas é prometida — o sistema organiza a regra; o resultado
> depende do negócio.

## O que tem

- **Três nichos na mesma agenda**: barbearia, salão e estética, cada um com
  serviços, durações, preços e profissionais próprios (troca com um toque)
- **Agenda da semana por profissional**: grade de segunda a sábado (sábado
  reduzido, domingo fechado), horários livres/ocupados/já passados, navegação
  de semanas e conflito calculado pela duração real do serviço
- **Sinal anti-falta configurável**: percentual do serviço (padrão 30%), com
  piso e teto, abatido no atendimento; serviço gratuito não pede sinal
- **Reserva segurada com prazo**: aguardando o sinal, o horário fica reservado
  por tempo limitado (padrão 30 min) e depois é liberado sozinho
- **Lembretes prontos**: mensagens de confirmação e de lembrete (24h e 2h
  antes) com CONFIRMAR/REMARCAR, geradas a partir da reserva real
- **Política clara antes de pagar**: remarcar/cancelar até 4h antes transforma
  o sinal em crédito; a regra aparece no resumo e na confirmação
- **Lista de espera**: horário lotado, o cliente entra com nome, WhatsApp,
  serviço, profissional, data e horário desejados (mesma validação do
  agendamento, sem duplicar a mesma vaga); ficar na lista é grátis, o sinal
  só é pedido se o encaixe for confirmado
- **Encaixe automático ao cancelar**: cancelar uma reserva no painel oferece
  a vaga ao primeiro da fila compatível — mesmo profissional e data, horário
  desejado dentro da janela configurável (padrão 60 min) e serviço que cabe
  na duração liberada. Gera a mensagem pronta de encaixe, marca o status
  "encaixe oferecido" e, se a pessoa recusar, chama o próximo; o encaixe só
  vira reserva quando o dono confirma a aceitação no painel
- **Aniversário do cliente**: campo opcional só dia/mês (sem ano) no
  agendamento e na lista de espera; o painel mostra aniversariantes do mês
  ou dos próximos 7 dias, sem duplicar a mesma pessoa, com mensagem pronta
  de parabéns e convite — benefício só é citado se o dono configurar um
  texto; vazio, nenhum desconto é prometido
- **Painel do dono ("Meu dia")**: confirmados, aguardando sinal, sinal já
  garantido, valor a receber, lista de espera, aniversariantes do mês,
  lista de reservas, copiar lembrete, cancelar (com encaixe), exportar CSV
  e ajustar percentual do sinal, prazo de remarcação, janela do encaixe e
  benefício de aniversário
- **Área do dono protegida**: senha forte, verificação em duas etapas (TOTP),
  códigos de recuperação, sessão que expira por inatividade, registro de
  acessos e desconectar de todos os aparelhos
- **Validações**: WhatsApp brasileiro com DDD, texto do cliente escapado antes
  de ir para a tela e recusa de número parecido com cartão nos campos
- **Internet fraca**: service worker com cache versionado do essencial
- **Testes automatizados** das regras centrais (`tests/`)

## Pagamento — sem guardar cartão

Esta página **nunca pede nem guarda** número, validade ou CVV de cartão.
O sinal é pago por **Pix do negócio** ou no **link seguro da operadora de
pagamento** (o cartão é informado só na página dela e o dinheiro cai na conta
cadastrada nela). Na demonstração, a chave Pix é fictícia e há um botão
"Simular sinal pago".

Num negócio real, a confirmação chega por webhook verificado da operadora ou
pela conferência do Pix, e só então a reserva vira "confirmado" — com
cancelamento/reembolso seguindo a política escrita do negócio e o Código de
Defesa do Consumidor.

## Segurança

- Senha do dono guardada só como hash com sal (PBKDF2), nunca em texto puro;
  mínimo de 12 caracteres com maiúscula, minúscula, número e símbolo
- Verificação em duas etapas opcional (TOTP) com códigos de recuperação de
  uso único guardados como hash; segredo cifrado com a senha do dono
- Sessão expira após 15 minutos de inatividade; tentativas erradas repetidas
  bloqueiam por alguns minutos; registro de acessos visível ao dono
- Cabeçalhos de segurança para hospedagem estática em `_headers`
  (CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`)
- **Limite honesto da demonstração**: sem servidor, reservas e credencial de
  teste ficam só neste navegador. Num cliente real, agenda, login, lembretes
  automáticos e confirmação de pagamento rodam no servidor, com dados de
  cada negócio separados, backup e aviso ao dono em login novo — o desenho
  de segurança é o mesmo, valendo em todos os aparelhos.

Detalhes em [`docs/seguranca-e-pagamento.md`](docs/seguranca-e-pagamento.md).

## Tecnologias

HTML5 semântico, CSS3 (variáveis, grid, flexbox) e JavaScript puro, sem
framework e sem arquivos de imagem. Regras centrais isoladas em
`agenda-core.js`, testáveis em Node.

## Como rodar

```bash
python3 -m http.server 8000
# depois acesse http://localhost:8000
```

Testes:

```bash
node --test "tests/*.test.js"
```

## Como adaptar para um negócio real

1. Troque marca, serviços, profissionais e horários em `script.js`
   (`NICHOS`, `horariosDoDia`) e os textos em `index.html`.
2. Configure percentual/piso/teto do sinal, prazo de remarcação, janela do
   encaixe da lista de espera e benefício de aniversário (opcional) em
   `agenda-core.js` (`CONFIG_PADRAO`) — ou pelo painel do dono.
3. Conecte o Pix do negócio ou o link da operadora no passo de confirmação,
   com webhook verificado marcando a reserva como paga.
4. Ligue agenda, lista de espera, aniversariantes, lembretes automáticos
   (WhatsApp/e-mail) e login do dono no servidor, substituindo o
   armazenamento local desta demonstração. Nesta versão, as mensagens de
   lembrete, encaixe e parabéns são texto pronto para copiar e enviar —
   nada é enviado sozinho.
5. Remova a faixa de "projeto demonstrativo" e publique na hospedagem do
   negócio, com o domínio dele.

## Estrutura

```
agenda-anti-falta/
├── index.html        # página completa (3 nichos, agenda, painel e área do dono)
├── estilo.css        # identidade visual escura premium, responsivo
├── agenda-core.js    # regras: sinal, conflito, remarcação, lembretes, lista de espera/encaixe, aniversário, resumo
├── script.js         # interface, agenda da semana e fluxo de reserva
├── seguranca.js/css  # área do dono (senha forte, 2 etapas, sessão, acessos)
├── sw.js             # cache do essencial (internet fraca)
├── _headers          # cabeçalhos de segurança (Netlify)
├── docs/             # segurança e pagamento em detalhe
└── tests/            # testes das regras centrais (node --test)
```
