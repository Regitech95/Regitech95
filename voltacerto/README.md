# VoltaCerto — fila diária de retorno no WhatsApp

Sistema de receita recuperada para negócios locais que vendem pelo
WhatsApp: todo dia ele mostra **quem chamar, por quê e o que escrever** —
orçamento parado, retorno combinado, pós-serviço/avaliação no Google,
pagamento pendente e cliente sumido. Marca e dados fictícios de
demonstração — nenhum dado pessoal real, nenhuma imagem externa
obrigatória. HTML/CSS/JS puro, responsivo.

Preço pensado: **R$ 79/mês**, 7 dias grátis, sem cartão para testar.

## O que funciona na demonstração

- **Fila do dia ordenada por urgência** (pagamento e orçamento de valor
  alto primeiro, atraso e resposta pesam), com o **motivo** de cada
  chamada em linguagem simples: "Orçamento de R$ 4.800,00 parado há 4
  dias, sem retorno."
- **Mensagem pronta por nicho** (serviços, beleza, restaurante, loja,
  saúde e geral) para cada um dos 5 tipos, com nome do cliente, serviço,
  valor, chave Pix (no pagamento) e link de avaliação do Google (no
  pós-serviço). Botões para **abrir no WhatsApp** já preenchido ou
  **copiar** o texto. Toda mensagem termina com "responda SAIR".
- **Botões de resultado com reagendamento automático**: *Enviado* volta em
  **2 dias** na 1ª tentativa, **5** na 2ª e **10** da 3ª em diante;
  *Respondeu* volta em 2 dias se não fechar; *Fechou* registra o valor e
  sai da fila; *Sem interesse* sai sem insistir — e se o cliente pediu
  **SAIR**, fica fora para sempre e não pode ser recadastrado.
- **Cadastro rápido**: nome, WhatsApp brasileiro validado (DDD real,
  celular começando com 9), tipo de pendência, serviço, valor, data de
  chamar e confirmação de autorização do cliente (LGPD). Mesmo WhatsApp
  reaproveita o cliente e soma pendências.
- **Relatório de receita recuperada**: total fechado, por origem,
  potencial em aberto, taxa de fechamento e quanto falta para a receita
  recuperada pagar a mensalidade de R$ 79.
- **Painel do dono protegido** (senha forte com hash PBKDF2, verificação
  em duas etapas TOTP com códigos de recuperação, sessão com expiração
  por inatividade, registro de acessos, desconectar de todos os
  aparelhos — reaproveitado de `agenda-anti-falta/seguranca.js` com
  `data-negocio` próprio): a fila, o cadastro, o relatório e as
  configurações só aparecem depois do login.
- **Configurações do negócio**: nome, nicho (muda o tom das mensagens),
  chave Pix e link oficial de avaliação do Google (validado).
- **Dados do cliente sob controle**: exportar **CSV** da fila, **excluir
  os dados** de um cliente e **apagar tudo** deste aparelho.
- **Sem cartão**: nenhum campo de cartão; texto parecido com número de
  cartão é recusado nos campos. Pagamento é pelo Pix do negócio ou pelo
  link seguro da operadora. Todo texto do usuário é escapado antes de ir
  para a tela e o CSV tem proteção anti-fórmula.

Dados de exemplo fictícios (Maria, João, Ana, Carlos e Paula Exemplo) já
vêm semeados com datas relativas a hoje, para a fila não abrir vazia;
dá para apagar tudo no botão no fim do painel.

## Como rodar

```bash
# testes das regras
node tests/voltacerto-core.test.js

# servir localmente (qualquer servidor estático)
python3 -m http.server 8000
# abrir http://127.0.0.1:8000 e criar a senha do dono para ver a fila
```

Estrutura:

```
index.html                  página (apresentação + painel + login do dono)
estilo.css                  identidade visual
voltacerto-core.js          regras puras e testáveis (fila, reagendamento
                            2/5/10, mensagens por nicho, relatório, CSV)
script.js                   interface e persistência local da demonstração
seguranca.js / seguranca.css área do dono (senha forte, 2 etapas, sessão, acessos)
_headers                    cabeçalhos de segurança (Netlify e similares)
sw.js                       cache do essencial para internet fraca
tests/voltacerto-core.test.js
docs/seguranca-e-privacidade.md
```

## Limites desta demonstração (sem servidor)

- Tudo fica **só neste navegador** (`localStorage`): outro aparelho não vê
  a mesma fila, e limpar os dados do navegador apaga clientes e histórico.
- A senha do dono protege a tela neste aparelho; quem tem acesso físico ao
  navegador pode inspecionar os dados locais. Não é controle de acesso real.
- **Não há envio automático** nem lembrete de manhã: a mensagem é gerada
  pronta e aberta no WhatsApp para o dono conferir e enviar do próprio
  número. É de propósito — disparo em massa bloqueia número e quebra
  confiança.
- Não há cobrança da assinatura, sincronização, backup nem multiusuário.
- Nome do negócio, chave Pix e clientes são **fictícios**.

## Como adaptar para cliente real / virar produto

1. **Servidor multi-tenant**: conta do dono no servidor (mesmo desenho de
   segurança), dados de cada negócio isolados, backup automático e
   exportação completa a qualquer hora.
2. **Cobrança recorrente** de R$ 79/mês pelo Pix ou link seguro da
   operadora, com cancelamento em um clique e sem guardar cartão.
   Formalização (domínio próprio e CNPJ) antes de cobrar em escala.
3. **LGPD completa**: termos/privacidade com aceite registrado, canal do
   titular e exclusão total da conta. Ver
   `docs/seguranca-e-privacidade.md`.
4. **Módulos seguintes** (um por vez, com demanda paga): agenda anti-falta,
   cardápio WhatsApp, fidelidade/Google e Aurimetrics como relatório —
   o VoltaCerto é a porta de entrada do sistema de receita do negócio.
5. **Escala só quando pedir**: filas de tarefas, cache e auto-scaling
   entram quando houver muitos clientes pagantes, não antes.
