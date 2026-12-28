"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../agenda-core.js");

test("sinal é percentual com piso, teto e nunca passa do preço", () => {
  assert.equal(core.calcularSinal(6000), 1800);          // 30% de R$ 60
  assert.equal(core.calcularSinal(2000), 1000);          // piso de R$ 10
  assert.equal(core.calcularSinal(100000), 15000);       // teto de R$ 150
  assert.equal(core.calcularSinal(500), 500);            // nunca acima do preço
  assert.equal(core.calcularSinal(0), 0);                // serviço gratuito
  assert.equal(core.calcularSinal(10000, { sinalPercentual: 50 }), 5000);
});

test("configuração inválida é corrigida para valores seguros", () => {
  const c = core.normalizarConfig({ sinalPercentual: 999, lembretesHorasAntes: [2, 24, 24, -1] });
  assert.equal(c.sinalPercentual, 100);
  assert.deepEqual(c.lembretesHorasAntes, [24, 2]);
});

test("WhatsApp brasileiro é validado com DDD", () => {
  assert.equal(core.validarWhatsApp("(11) 98765-4321").ok, true);
  assert.equal(core.validarWhatsApp("+55 11 98765-4321").digitos, "5511987654321");
  assert.equal(core.validarWhatsApp("98765-4321").ok, false);
  assert.equal(core.validarWhatsApp("(11) 88765-4321").ok, false);
});

test("texto do cliente é escapado antes de ir para a tela", () => {
  assert.equal(core.escaparHtml('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");
});

test("número parecido com cartão é recusado", () => {
  assert.equal(core.pareceCartao("4242 4242 4242 4242"), true);
  assert.equal(core.pareceCartao("(11) 98765-4321"), false);
});

const base = { id: "a", profissionalId: "p1", data: "2027-01-10", horario: "10:00", duracaoMin: 60, status: "confirmado" };

test("conflito respeita profissional, duração e cancelamento", () => {
  assert.equal(core.haConflito([base], { ...base, id: "b", horario: "10:30" }), true);
  assert.equal(core.haConflito([base], { ...base, id: "b", horario: "11:00" }), false);
  assert.equal(core.haConflito([base], { ...base, id: "b", profissionalId: "p2", horario: "10:30" }), false);
  assert.equal(core.haConflito([{ ...base, status: "cancelado" }], { ...base, id: "b", horario: "10:30" }), false);
});

test("reserva aguardando sinal expira e libera o horário", () => {
  const pendente = { ...base, status: "aguardando-sinal", expiraEm: "2027-01-09T10:00:00" };
  assert.equal(core.haConflito([pendente], { ...base, id: "b", horario: "10:30" }, "2027-01-09T09:00:00"), true);
  assert.equal(core.haConflito([pendente], { ...base, id: "b", horario: "10:30" }, "2027-01-09T11:00:00"), false);
});

test("remarcação dentro do prazo transforma o sinal em crédito", () => {
  const reserva = { ...base, sinalCentavos: 1800 };
  assert.equal(core.avaliarRemarcacao(reserva, "2027-01-10T05:00:00").sinalViraCredito, true);
  assert.equal(core.avaliarRemarcacao(reserva, "2027-01-10T08:00:00").dentroDoPrazo, false);
});

test("lembretes são agendados 24h e 2h antes", () => {
  const lembretes = core.agendaLembretes(base);
  assert.deepEqual(lembretes.map((l) => l.horasAntes), [24, 2]);
  assert.ok(lembretes[0].enviarEm < lembretes[1].enviarEm);
});

test("mensagens trazem serviço, sinal e regra de remarcação", () => {
  const reserva = { ...base, cliente: "Ana", servico: "Corte", profissional: "Rafa", precoCentavos: 6000, sinalCentavos: 1800 };
  assert.match(core.mensagemLembrete(reserva, "Studio Vitta"), /CONFIRMAR/);
  assert.match(core.mensagemConfirmacao(reserva, "Studio Vitta"), /crédito/);
});

test("resumo do dia soma sinal recebido e valor a receber", () => {
  const reservas = [
    { ...base, precoCentavos: 6000, sinalCentavos: 1800 },
    { ...base, id: "c", horario: "12:00", status: "aguardando-sinal", precoCentavos: 9000, sinalCentavos: 2700 },
    { ...base, id: "d", horario: "14:00", status: "cancelado", precoCentavos: 9000, sinalCentavos: 2700 }
  ];
  const r = core.resumoDoDia(reservas, "2027-01-10");
  assert.equal(r.confirmados, 1);
  assert.equal(r.aguardandoSinal, 1);
  assert.equal(r.sinalRecebidoCentavos, 1800);
  assert.equal(r.aReceberCentavos, 4200);
});
