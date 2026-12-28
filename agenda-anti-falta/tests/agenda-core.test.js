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

const esperaBase = {
  id: "e1", cliente: "Bia", whatsapp: "(11) 98765-4321", servico: "Corte",
  profissional: "Rafa", profissionalId: "p1", data: "2027-01-10",
  horario: "10:00", duracaoMin: 45, precoCentavos: 6000,
  status: "aguardando", criadoEm: "2027-01-01T10:00:00.000Z"
};

test("lista de espera valida nome, WhatsApp, data, horário e cartão", () => {
  const ok = core.validarEntradaListaEspera({ ...esperaBase, aniversario: "15/03" });
  assert.equal(ok.ok, true);
  assert.equal(ok.entrada.whatsapp, "5511987654321");
  assert.deepEqual(ok.entrada.aniversario, { dia: 15, mes: 3 });
  assert.equal(ok.entrada.status, "aguardando");
  assert.equal(core.validarEntradaListaEspera({ ...esperaBase, whatsapp: "123" }).ok, false);
  assert.equal(core.validarEntradaListaEspera({ ...esperaBase, data: "2027-02-30" }).ok, false);
  assert.equal(core.validarEntradaListaEspera({ ...esperaBase, horario: "25:00" }).ok, false);
  assert.equal(core.validarEntradaListaEspera({ ...esperaBase, cliente: "4242 4242 4242 4242" }).ok, false);
  assert.equal(core.validarEntradaListaEspera({ ...esperaBase, aniversario: "31/04" }).ok, false);
});

test("mesma pessoa não entra duas vezes na mesma vaga da lista", () => {
  const entrada = core.validarEntradaListaEspera(esperaBase).entrada;
  assert.equal(core.jaNaListaEspera([entrada], entrada), true);
  assert.equal(core.jaNaListaEspera([entrada], { ...entrada, horario: "11:00" }), false);
  assert.equal(core.jaNaListaEspera([{ ...entrada, status: "recusado" }], entrada), false);
});

test("encaixe respeita profissional, data, janela e duração da vaga", () => {
  const vaga = { id: "r1", profissionalId: "p1", data: "2027-01-10", horario: "10:00", duracaoMin: 60 };
  assert.equal(core.compativelComVaga(esperaBase, vaga), true);
  assert.equal(core.compativelComVaga({ ...esperaBase, horario: "11:00" }, vaga), true); // dentro da janela de 60 min
  assert.equal(core.compativelComVaga({ ...esperaBase, horario: "11:30" }, vaga), false);
  assert.equal(core.compativelComVaga({ ...esperaBase, horario: "11:30" }, vaga, { listaEsperaJanelaMinutos: 90 }), true);
  assert.equal(core.compativelComVaga({ ...esperaBase, profissionalId: "p2" }, vaga), false);
  assert.equal(core.compativelComVaga({ ...esperaBase, data: "2027-01-11" }, vaga), false);
  assert.equal(core.compativelComVaga({ ...esperaBase, duracaoMin: 90 }, vaga), false); // não cabe na vaga
  assert.equal(core.compativelComVaga({ ...esperaBase, status: "encaixado" }, vaga), false);
});

test("cancelamento promove o primeiro compatível da fila, sem mexer nos outros", () => {
  const vaga = { id: "r1", profissionalId: "p1", data: "2027-01-10", horario: "10:00", duracaoMin: 60 };
  const fila = [
    { ...esperaBase, id: "e0", cliente: "Outra data", data: "2027-01-12", criadoEm: "2027-01-01T09:00:00.000Z" },
    { ...esperaBase, id: "e2", cliente: "Caio", horario: "10:30", criadoEm: "2027-01-01T11:00:00.000Z" },
    { ...esperaBase }
  ];
  const r = core.promoverListaEspera(fila, vaga, { negocio: "Studio Vitta", agora: "2027-01-09T12:00:00" });
  assert.equal(r.promovido.id, "e1"); // entrou antes do Caio
  assert.equal(r.promovido.status, "encaixe-oferecido");
  assert.equal(r.promovido.encaixeHorario, "10:00");
  assert.equal(r.promovido.encaixeReservaCanceladaId, "r1");
  assert.match(r.mensagem, /Abriu um horário/);
  assert.match(r.mensagem, /QUERO/);
  assert.match(r.mensagem, /sinal/);
  assert.equal(fila[2].status, "aguardando"); // lista original intacta
  assert.equal(r.lista.find((i) => i.id === "e2").status, "aguardando");

  const sem = core.promoverListaEspera(fila, { ...vaga, profissionalId: "p9" }, {});
  assert.equal(sem.promovido, null);
  assert.equal(sem.mensagem, null);
});

test("resumo da lista conta aguardando, oferecidos e encaixados", () => {
  const r = core.resumoListaEspera([
    esperaBase,
    { ...esperaBase, id: "e2", status: "encaixe-oferecido" },
    { ...esperaBase, id: "e3", status: "encaixado" },
    { ...esperaBase, id: "e4", status: "recusado" }
  ]);
  assert.deepEqual(r, { aguardando: 1, encaixeOferecido: 1, encaixados: 1 });
  assert.match(core.mensagemListaEspera(esperaBase, "Studio Vitta"), /lista de espera/);
});

test("aniversário é opcional, só dia/mês, e 29/02 é aceito", () => {
  assert.equal(core.validarAniversario("").vazio, true);
  assert.equal(core.validarAniversario(null).vazio, true);
  assert.deepEqual(core.validarAniversario("5/3").aniversario, { dia: 5, mes: 3 });
  assert.equal(core.validarAniversario("29/02").ok, true);
  assert.equal(core.validarAniversario("31/04").ok, false);
  assert.equal(core.validarAniversario("15/13").ok, false);
  assert.equal(core.validarAniversario("15/03/1990").ok, false);
});

test("aniversariantes do mês e da semana, sem duplicar a mesma pessoa", () => {
  const clientes = [
    { cliente: "Ana", whatsapp: "5511987654321", aniversario: { dia: 12, mes: 1 } },
    { cliente: "Ana", whatsapp: "5511987654321", aniversario: { dia: 12, mes: 1 } }, // reserva + lista
    { cliente: "Beto", whatsapp: "5511911112222", aniversario: { dia: 28, mes: 1 } },
    { cliente: "Cida", whatsapp: "5511933334444", aniversario: { dia: 2, mes: 2 } },
    { cliente: "Sem data", whatsapp: "5511955556666", aniversario: null }
  ];
  const mes = core.aniversariantes(clientes, "2027-01-10T12:00:00", "mes");
  assert.deepEqual(mes.map((c) => c.cliente), ["Ana", "Beto"]);
  assert.equal(mes[0].aniversarioTexto, "12/01");
  const semana = core.aniversariantes(clientes, "2027-01-30T12:00:00", "semana");
  assert.deepEqual(semana.map((c) => c.cliente), ["Cida"]); // atravessa o mês
  assert.equal(semana[0].ocorrenciaIso, "2027-02-02");
});

test("parabéns só promete benefício se o dono configurou um", () => {
  const sem = core.mensagemAniversario({ cliente: "Ana" }, "Studio Vitta", {});
  assert.match(sem, /Feliz aniversário, Ana/);
  assert.doesNotMatch(sem, /desconto|%|benefício/i);
  const com = core.mensagemAniversario({ cliente: "Ana" }, "Studio Vitta",
    { aniversarioBeneficio: "um tratamento de brinde no mês do aniversário" });
  assert.match(com, /tratamento de brinde/);
  assert.equal(core.normalizarConfig({ aniversarioBeneficio: "  x  " }).aniversarioBeneficio, "x");
  assert.equal(core.normalizarConfig({ listaEsperaJanelaMinutos: 9999 }).listaEsperaJanelaMinutos, 720);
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
