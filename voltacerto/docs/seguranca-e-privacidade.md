# Segurança e privacidade — VoltaCerto

## O que esta demonstração faz

- **Painel do dono protegido** (`seguranca.js`, reaproveitado do projeto
  agenda-anti-falta, com `data-negocio="voltacerto-demo"` próprio). A fila
  de clientes, as mensagens e o relatório só aparecem depois do login:
  - senha forte obrigatória (12+ caracteres, maiúscula, minúscula, número,
    símbolo, sem sequência óbvia, sem senha comum, sem nome do negócio),
    guardada só como **hash com sal (PBKDF2, 210 mil iterações)** — nunca em
    texto puro;
  - **verificação em duas etapas** opcional e recomendada: código TOTP de
    aplicativo autenticador, segredo cifrado com a senha (AES-GCM) e 8
    códigos de recuperação de uso único guardados como hash;
  - sessão que **expira após 15 minutos** sem uso (máximo de 8 horas),
    bloqueio temporário após 5 tentativas erradas, **registro de acessos**
    e botão de **desconectar de todos os aparelhos**; trocar a senha
    encerra as outras sessões.
- **Sem disparo em massa**: nenhuma mensagem é enviada automaticamente. O
  sistema gera o texto pronto e o dono confere e envia do próprio
  WhatsApp. Isso evita bloqueio do número e mantém a conversa humana.
- **LGPD por desenho**: cadastro exige confirmação de que o cliente
  autorizou receber mensagens; toda mensagem termina com "responda SAIR";
  quem pede SAIR sai da fila para sempre e não pode ser recadastrado;
  botão de **excluir os dados** de um cliente e de **apagar tudo**.
- **Sem dados de cartão**: nenhum campo de cartão na página; texto parecido
  com número de cartão (14 a 19 dígitos) é recusado nos campos. Pagamento
  é pelo Pix do negócio ou pelo link seguro da operadora — os dados do
  cartão ficam só com ela e o dinheiro cai na conta cadastrada nela.
- **Escape de HTML** em todo texto vindo do usuário antes de exibir, e CSV
  exportado com aspas e neutralização de fórmula (`=`, `+`, `-`, `@` no
  início da célula) para não virar fórmula ao abrir no Excel.
- **Cabeçalhos de segurança** (`_headers`): CSP restrita ao próprio domínio,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` e
  `Permissions-Policy` sem câmera/microfone/localização/pagamento.
- **Link do Google validado**: só HTTPS em domínios oficiais
  (`google.com`, `g.page`, `maps.app.goo.gl`).

## Limites honestos desta demonstração

- Tudo fica **só neste navegador** (`localStorage`): outro aparelho não vê
  a mesma fila, e limpar os dados do navegador apaga clientes e histórico.
- A senha do dono protege a tela neste aparelho; quem tem acesso físico ao
  navegador pode inspecionar os dados locais. Não é controle de acesso real.
- Não há lembrete automático de manhã, sincronização, backup nem cobrança
  da assinatura — isso exige servidor.

## Como vira produto real (com servidor)

1. **Conta e isolamento**: login do dono no servidor (mesmo desenho: senha
   forte + duas etapas + sessão expirando + registro de acessos), com os
   dados de cada negócio isolados dos demais (multi-tenant).
2. **Banco e backup**: clientes, fila, histórico e relatório no servidor,
   com backup automático e exportação completa pelo dono a qualquer hora.
3. **Cobrança recorrente**: assinatura pelo Pix ou link seguro da
   operadora, cancelamento em um clique, sem guardar dado de cartão.
4. **LGPD completa**: termos e privacidade com aceite registrado, canal do
   titular, exclusão total da conta e dos dados, retenção definida.
5. **Escala quando houver muitos clientes**: fila de tarefas, cache e
   servidores que crescem com o uso — só quando o volume pedir, para não
   gastar antes da hora.
