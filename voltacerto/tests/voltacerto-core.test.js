/* Testes das regras do VoltaCerto. Rode: node tests/voltacerto-core.test.js */
"use strict";
const assert = require("node:assert");
const C = require("../voltacerto-core.js");

let passaram = 0;
function teste(nome, fn) {
  fn();
  passaram++;
  console.log("ok - " + nome);
}
const HOJE = "2026-01-10";
function estadoBase() {
  const e = C.criarEstado();
  const r = C.cadastrar(e, {
    nome: "Maria Exemplo", whatsapp: "(11) 98765-0001", tipo: "orcamento",
    servico: "armário planejado", valor: 4800, consentimento: true,
    dataBase: "2026-01-06", chamarEm: HOJE
  }, { hoje: HOJE });
  assert.strictEqual(r.ok, true);
  return { e, cliente: r.cliente, item: r.item };
}

teste("cadastro rápido cria cliente e item na fila do dia", () => {
  const { e, item } = estadoBase();
  const fila = C.filaDoDia(e, HOJE);
  assert.strictEqual(fila.length, 1);
  assert.strictEqual(fila[0].item.id, item.id);
  assert.match(fila[0].motivo, /Orçamento de R\$ 4\.800,00/);
  assert.match(fila[0].motivo, /parado há 4 dias/);
});

teste("cadastro exige consentimento LGPD e WhatsApp válido", () => {
  const e = C.criarEstado();
  assert.strictEqual(C.cadastrar(e, { nome: "A B", whatsapp: "(11) 98765-0001" }, { hoje: HOJE }).ok, false);
  assert.strictEqual(C.cadastrar(e, { nome: "A B", whatsapp: "123", consentimento: true }, { hoje: HOJE }).ok, false);
  assert.strictEqual(C.cadastrar(e, { nome: "A B", whatsapp: "(11) 8765-0001", consentimento: true }, { hoje: HOJE }).ok, false);
});

teste("número de cartão é recusado em qualquer campo", () => {
  const e = C.criarEstado();
  const r = C.cadastrar(e, {
    nome: "Maria", whatsapp: "(11) 98765-0001", consentimento: true,
    servico: "4111 1111 1111 1111"
  }, { hoje: HOJE });
  assert.strictEqual(r.ok, false);
  assert.match(r.erro, /cartão/);
});

teste("mesmo WhatsApp reaproveita o cliente e soma itens", () => {
  const { e, cliente } = estadoBase();
  const r = C.cadastrar(e, {
    nome: "Maria Exemplo", whatsapp: "5511987650001", tipo: "pagamento",
    valor: 500, consentimento: true, chamarEm: HOJE
  }, { hoje: HOJE });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.cliente.id, cliente.id);
  assert.strictEqual(e.clientes.length, 1);
  assert.strictEqual(e.itens.length, 2);
});

teste("enviado reagenda 2, depois 5, depois 10 dias", () => {
  const { e, item } = estadoBase();
  let r = C.agir(e, item.id, "enviado", { hoje: HOJE });
  assert.strictEqual(r.proximaData, "2026-01-12");
  assert.strictEqual(C.filaDoDia(e, HOJE).length, 0);
  r = C.agir(e, item.id, "enviado", { hoje: "2026-01-12" });
  assert.strictEqual(r.proximaData, "2026-01-17");
  r = C.agir(e, item.id, "enviado", { hoje: "2026-01-17" });
  assert.strictEqual(r.proximaData, "2026-01-27");
  r = C.agir(e, item.id, "enviado", { hoje: "2026-01-27" });
  assert.strictEqual(r.proximaData, "2026-02-06");
  assert.strictEqual(item.tentativas, 4);
});

teste("respondeu volta em 2 dias e sobe na prioridade", () => {
  const { e, item } = estadoBase();
  const r = C.agir(e, item.id, "respondeu", { hoje: HOJE });
  assert.strictEqual(r.proximaData, "2026-01-12");
  assert.strictEqual(item.status, "respondeu");
});

teste("fechou sai da fila e entra na receita recuperada", () => {
  const { e, item } = estadoBase();
  const r = C.agir(e, item.id, "fechou", { hoje: HOJE });
  assert.strictEqual(r.valorFechado, 4800);
  assert.strictEqual(C.filaDoDia(e, HOJE).length, 0);
  const rel = C.relatorio(e, HOJE);
  assert.strictEqual(rel.receitaRecuperada, 4800);
  assert.strictEqual(rel.fechados, 1);
  assert.strictEqual(rel.pagouAMensalidade, true);
  assert.strictEqual(C.agir(e, item.id, "enviado", { hoje: HOJE }).ok, false);
});

teste("fechou aceita valor diferente do estimado", () => {
  const { e, item } = estadoBase();
  C.agir(e, item.id, "fechou", { hoje: HOJE, valorFechado: "4.500,00" });
  assert.strictEqual(C.relatorio(e, HOJE).receitaRecuperada, 4500);
});

teste("sem interesse sai da fila; SAIR bloqueia recadastro", () => {
  const { e, item, cliente } = estadoBase();
  C.agir(e, item.id, "sem_interesse", { hoje: HOJE, optOut: true });
  assert.strictEqual(cliente.optOut, true);
  assert.strictEqual(C.filaDoDia(e, HOJE).length, 0);
  const r = C.cadastrar(e, {
    nome: "Maria Exemplo", whatsapp: "(11) 98765-0001", consentimento: true
  }, { hoje: HOJE });
  assert.strictEqual(r.ok, false);
  assert.match(r.erro, /SAIR/);
});

teste("fila ordena por urgência: pagamento e valor alto primeiro", () => {
  const e = C.criarEstadoComExemplos(HOJE);
  const fila = C.filaDoDia(e, HOJE);
  assert.strictEqual(fila.length, 5);
  assert.strictEqual(fila[0].item.tipo, "orcamento"); /* R$ 4.800 pesa mais */
  assert.strictEqual(fila[1].item.tipo, "pagamento");
  assert.strictEqual(fila[fila.length - 1].item.tipo, "reativacao");
});

teste("mensagem pronta usa nicho, nome, valor e opt-out", () => {
  const { e, item, cliente } = estadoBase();
  const msg = C.mensagemPronta(e, item, cliente);
  assert.match(msg, /Oi, Maria!/);
  assert.match(msg, /armário planejado/);
  assert.match(msg, /R\$ 4\.800,00/);
  assert.match(msg, /responda SAIR/);
  e.config.nicho = "beleza";
  assert.match(C.mensagemPronta(e, item, cliente), /horários essa semana/);
});

teste("mensagem de pagamento traz a chave Pix do negócio", () => {
  const e = C.criarEstado();
  const r = C.cadastrar(e, {
    nome: "João Exemplo", whatsapp: "(21) 97654-0002", tipo: "pagamento",
    valor: 650, consentimento: true, chamarEm: HOJE
  }, { hoje: HOJE });
  const msg = C.mensagemPronta(e, r.item, r.cliente);
  assert.match(msg, /Pix é pagamentos@empresa-exemplo\.com\.br/);
  assert.match(msg, /R\$ 650,00/);
});

teste("link do WhatsApp abre conversa com texto pronto", () => {
  const { cliente } = estadoBase();
  const link = C.linkWhatsApp(cliente, "Oi, Maria!");
  assert.strictEqual(link, "https://wa.me/5511987650001?text=Oi%2C%20Maria!");
});

teste("relatório soma potencial aberto e taxa de fechamento", () => {
  const e = C.criarEstadoComExemplos(HOJE);
  const fila = C.filaDoDia(e, HOJE);
  C.agir(e, fila[0].item.id, "fechou", { hoje: HOJE });
  C.agir(e, fila[1].item.id, "sem_interesse", { hoje: HOJE });
  const rel = C.relatorio(e, HOJE);
  assert.strictEqual(rel.receitaRecuperada, 4800);
  assert.strictEqual(rel.taxaFechamento, 50);
  assert.strictEqual(rel.abertos, 3);
  assert.ok(rel.potencialAberto > 0);
});

teste("CSV escapa fórmula e traz os itens", () => {
  const { e } = estadoBase();
  e.clientes[0].nome = "=2+2";
  const csv = C.exportarCSV(e);
  assert.match(csv, /"'=2\+2"/);
  assert.match(csv, /Orçamento parado/);
  assert.match(csv, /4800,00/);
});

teste("excluir cliente apaga cliente e itens; apagar tudo limpa", () => {
  const { e, cliente } = estadoBase();
  assert.strictEqual(C.excluirCliente(e, cliente.id).ok, true);
  assert.strictEqual(e.clientes.length, 0);
  assert.strictEqual(e.itens.length, 0);
  const e2 = C.criarEstadoComExemplos(HOJE);
  C.apagarTudo(e2);
  assert.strictEqual(e2.clientes.length + e2.itens.length + e2.historico.length, 0);
});

teste("escape de HTML e formatação de valores", () => {
  assert.strictEqual(C.escaparHtml("<b>\"x\"</b>"), "&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
  assert.strictEqual(C.formatarReal("R$ 1.234,56"), "R$ 1.234,56");
  assert.strictEqual(C.analisarValor("79,90"), 79.9);
});

teste("datas somam e diferenciam sem erro de mês", () => {
  assert.strictEqual(C.somarDias("2026-01-30", 5), "2026-02-04");
  assert.strictEqual(C.diferencaDias("2026-01-06", HOJE), 4);
  assert.strictEqual(C.formatarDataBR(HOJE), "10/01/2026");
});

console.log("\n" + passaram + "/" + passaram + " testes passaram.");
