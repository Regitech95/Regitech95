# Clube Aurora — Fidelidade digital + avaliação no Google

Complemento vendável para negócios locais (barbearia, salão, estética, loja,
restaurante): clube de fidelidade com pontos por real gasto, prêmio com código
de resgate, indicação premiada e convite honesto para avaliar no Google.
Marca fictícia neutra de demonstração — nenhum dado pessoal real, nenhuma
imagem externa obrigatória. HTML/CSS/JS puro, responsivo.

## O que funciona na demonstração

- **Cadastro do cliente** com nome + WhatsApp (validação brasileira: DDD real,
  celular começando com 9, um cadastro por WhatsApp) e consentimento LGPD.
- **Pontos por real gasto configurável** (padrão: 1 ponto/R$ 1) com
  arredondamento claro e escolhido pelo dono: descartar fração
  (R$ 49,90 → 49), mais perto (→ 50) ou para cima (R$ 49,10 → 50). A regra é
  mostrada ao cliente com exemplo.
- **Saldo, total ganho e níveis** (Bronze, Prata, Ouro, Diamante). O nível
  conta o total já ganho na vida e **não cai** ao resgatar.
- **Resgate de prêmio configurável** (padrão: R$ 20 de desconto por 200
  pontos) com código único (`RES-XXXXXX`), saldo insuficiente recusado sem
  debitar, e baixa pelo dono uma única vez.
- **Indicação premiada**: código único por cliente; indicado e indicador
  ganham o bônus (padrão 50 + 50) **só quando a primeira compra/atendimento
  do indicado é registrada pelo dono**. Anti-fraude básico: ninguém indica a
  si mesmo, mesmo WhatsApp só cadastra uma vez, código inexistente é
  recusado, e o dono pode cancelar indicação pendente suspeita.
- **Histórico de pontos** completo por cliente e movimentações recentes no
  painel.
- **Avaliação Google pós-atendimento**: nota interna de 1 a 5 + comentário
  opcional, e o link público de avaliação do Google é oferecido a **todos**,
  qualquer que seja a nota. Filtrar só nota alta (*review gating*) viola a
  política do Google — aqui é impossível por desenho (ver testes). Nenhum
  ponto ou desconto é oferecido em troca de avaliação.
- **Mensagem pronta pós-atendimento para WhatsApp**: agradece, informa pontos
  ganhos e saldo, e convida para a avaliação sincera no Google, com botão
  que abre o WhatsApp do cliente já preenchido.
- **Painel do dono demonstrativo protegido** (senha forte com hash PBKDF2,
  verificação em duas etapas TOTP com códigos de recuperação, sessão com
  expiração por inatividade, registro de acessos, desconectar de todos os
  aparelhos — reaproveitado de `agenda-anti-falta/seguranca.js` com
  `data-negocio` próprio): registra compra/atendimento em R$ e credita
  pontos, valida resgate e indicação, mostra clientes/pontos/avaliações
  solicitadas e nota interna média, configura as regras do clube e
  **exporta CSV** dos clientes.
- **Sem cartão**: nenhum campo de cartão; texto parecido com número de cartão
  é recusado em todos os campos. Pagamento é pelo Pix do negócio ou pelo
  link seguro da operadora. Todo texto do usuário é escapado antes de ir
  para a tela e o CSV tem proteção anti-fórmula.

Dados de exemplo fictícios (Maria, João e Ana Exemplo) já vêm semeados para o
painel não abrir vazio; dá para apagar tudo no botão no fim do painel.

## Como rodar

```bash
# testes das regras
node tests/fidelidade-core.test.js

# servir localmente (qualquer servidor estático)
python3 -m http.server 8000
# abrir http://localhost:8000
```

Estrutura:

```
index.html                  página (cliente + avaliação + painel + login do dono)
estilo.css                  identidade visual
fidelidade-core.js          regras puras e testáveis (pontos, níveis, resgate,
                            indicação, avaliação, WhatsApp, CSV, escape, cartão)
script.js                   interface e persistência local da demonstração
seguranca.js / seguranca.css área do dono (senha forte, 2 etapas, sessão, acessos)
_headers                    cabeçalhos de segurança (Netlify e similares)
sw.js                       cache do essencial para internet fraca
tests/fidelidade-core.test.js
docs/seguranca-e-privacidade.md
```

## Limites desta demonstração (sem servidor)

- Tudo fica **só neste navegador** (`localStorage`): outro aparelho não vê os
  mesmos clientes/pontos, e limpar os dados do navegador apaga o clube.
- A "minha conta" do cliente abre só com o WhatsApp, sem código de
  verificação — aceitável numa demo, **não** num clube real com prêmio de
  verdade.
- A senha do dono protege a tela neste aparelho; quem tem acesso físico ao
  navegador pode inspecionar os dados locais. Não é controle de acesso real.
- Não há envio automático de mensagem: a mensagem pós-atendimento é gerada
  pronta e aberta no WhatsApp para o dono conferir e enviar.
- O link de avaliação do Google e o WhatsApp do negócio são **fictícios**.

## Como adaptar para um cliente real

1. **Marca e regras**: trocar nome/cores e configurar no painel (ou em
   `CONFIG_PADRAO` no `fidelidade-core.js`) pontos por real, arredondamento,
   prêmio, custo e bônus. Definir com o dono a validade dos pontos e deixar
   isso escrito para o cliente.
2. **Link real do Google**: no Perfil da Empresa no Google do cliente, gerar
   o link de avaliação ("Pedir avaliações") e colar na configuração do
   painel. A validação aceita apenas domínios oficiais
   (`google.com`, `g.page`, `maps.app.goo.gl`) em HTTPS. Manter a regra de
   oferecer a todos, sem incentivo por avaliação positiva.
3. **Servidor**: cadastro, pontos, resgates, indicações e avaliações passam
   a rodar no servidor, com verificação do WhatsApp por código, login do
   dono no servidor (mesmo desenho: senha forte + 2 etapas + sessão +
   registro de acessos), backup e trilha de auditoria das movimentações.
4. **LGPD**: consentimento registrado com data (já feito na demo), finalidade
   clara (clube de fidelidade), canal para o cliente sair e apagar os dados,
   e nunca usar a lista para outra finalidade sem nova autorização. Ver
   `docs/seguranca-e-privacidade.md`.
5. **Operação**: treinar o caixa — registrar a compra na hora, conferir o
   código de resgate antes de dar o desconto, e mandar a mensagem
   pós-atendimento no mesmo dia.
