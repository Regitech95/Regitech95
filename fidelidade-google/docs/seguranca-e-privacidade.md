# Segurança e privacidade — Clube de fidelidade + avaliação Google

## O que esta demonstração faz

- **Painel do dono protegido** (`seguranca.js`, reaproveitado do projeto
  agenda-anti-falta, com `data-negocio="fidelidade-google-demo"` próprio):
  - senha forte obrigatória (12+ caracteres, maiúscula, minúscula, número,
    símbolo, sem sequência óbvia, sem senha comum, sem nome do negócio),
    guardada só como **hash com sal (PBKDF2, 210 mil iterações)** — nunca em
    texto puro;
  - **verificação em duas etapas** opcional e recomendada: código TOTP de
    aplicativo autenticador, segredo cifrado com a senha (AES-GCM) e 8
    códigos de recuperação de uso único guardados como hash;
  - sessão que **expira após 15 minutos** sem uso (máximo de 8 horas),
    bloqueio temporário após 5 tentativas erradas, **registro de acessos**
    e botão de **desconectar de todos os aparelhos** (troca de época de
    sessão); trocar a senha encerra as outras sessões.
- **Anti-fraude do clube**: um cadastro por WhatsApp; ninguém usa o próprio
  código de indicação; bônus de indicação (dos dois lados) só libera na
  primeira compra/atendimento registrado pelo dono; código de resgate é
  único, aleatório e vale uma única vez; o dono pode cancelar indicação
  pendente suspeita antes da primeira compra.
- **Avaliação honesta**: o link público do Google é oferecido a todos os
  clientes, qualquer que seja a nota interna (1 a 5). Não há filtro por nota
  (*review gating*), não há ponto/desconto em troca de avaliação e o texto
  do convite pede avaliação sincera. A nota interna e o comentário ficam só
  com o dono, para ele corrigir problemas.
- **Sem dados de cartão**: nenhum campo de cartão na página; texto parecido
  com número de cartão (14 a 19 dígitos) é recusado em nome, descrição,
  comentário e demais campos. Pagamento é pelo Pix do negócio ou pelo link
  seguro da operadora de pagamento — os dados do cartão ficam só com ela e
  o dinheiro cai na conta cadastrada nela.
- **Escape de HTML** em todo texto vindo do usuário antes de exibir, e CSV
  exportado com aspas e neutralização de fórmula (`=`, `+`, `-`, `@` no
  início da célula) para não virar fórmula ao abrir no Excel.
- **Cabeçalhos de segurança** (`_headers`): CSP restrita ao próprio domínio,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` e
  `Permissions-Policy` sem câmera/microfone/localização/pagamento.
- **Link do Google validado**: só HTTPS em domínios oficiais
  (`google.com`, `g.page`, `maps.app.goo.gl`), para ninguém trocar o destino
  da avaliação por um site falso.

## Limites honestos da demonstração (sem servidor)

- Cadastros, pontos, resgates e avaliações ficam **só neste navegador**
  (`localStorage`). Quem tem acesso físico ao aparelho/navegador pode
  inspecionar ou apagar esses dados; a senha do dono protege a tela, não é
  controle de acesso de servidor.
- A conta do cliente abre só informando o WhatsApp, sem código de
  verificação. Numa demo tudo bem; num clube real, isso permitiria ver e
  resgatar pontos de outra pessoa sabendo o número dela.
- Não há backup, sincronização entre aparelhos nem envio automático de
  mensagens — a mensagem pós-atendimento é aberta no WhatsApp para envio
  manual e conferido.
- Segurança absoluta não existe. O desenho acima reduz os riscos comuns
  (senha fraca, sessão esquecida aberta, fraude de indicação/resgate,
  injeção de HTML/fórmula, coleta indevida de cartão); o restante depende
  da implantação real abaixo.

## Privacidade e LGPD

- **Dados coletados**: nome, WhatsApp, código de indicação, movimentações de
  pontos, nota interna e comentário opcional. Nada além do necessário para
  o clube funcionar (minimização).
- **Consentimento**: o cadastro exige autorização explícita, com a
  finalidade escrita (pontos, prêmios e avisos do clube), e a data do
  consentimento é registrada. Sem consentimento, não cadastra.
- **Finalidade**: a lista do clube é para o clube. Usar para outra campanha,
  vender ou compartilhar com terceiros exige nova base legal/autorização.
- **Direitos do cliente**: num projeto real, oferecer canal simples para
  sair do clube, corrigir dados e pedir exclusão — e cumprir de verdade,
  inclusive nos backups dentro do prazo definido.
- **Avaliação**: a nota interna não é publicada; quem decide publicar no
  Google é o cliente, no link oficial. Não prometer nem insinuar recompensa
  por avaliação positiva.
- **Retenção**: definir com o dono por quanto tempo pontos e dados valem
  (ex.: pontos expiram em 12 meses) e deixar isso claro ao cliente desde o
  cadastro.

## Para o projeto real do cliente

1. Servidor com banco de dados: cadastro e login do cliente com **código de
   verificação no WhatsApp**, pontos/resgates/indicações transacionais
   (sem crédito duplicado), trilha de auditoria de cada movimentação.
2. Login do dono no servidor com o mesmo desenho desta demo (senha forte,
   2 etapas, sessão com expiração, registro de acessos com aviso de login
   novo, desconectar de todos os aparelhos).
3. HTTPS, backups automáticos testados, atualizações e monitoramento.
4. Link real de avaliação do Perfil da Empresa no Google do negócio,
   oferecido a todos os clientes, sem incentivo por nota.
5. Termos do clube publicados (regra de pontos, arredondamento, prêmio,
   validade, como sair) e aviso de privacidade conforme a LGPD.
6. Pagamento sempre fora da página: Pix do negócio ou link seguro da
   operadora; nunca pedir nem guardar número, validade ou CVV de cartão.
