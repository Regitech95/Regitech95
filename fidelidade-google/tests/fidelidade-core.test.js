/* Testes das regras de fidelidade. Rode: node tests/fidelidade-core.test.js */
"use strict";
const assert = require("node:assert");
const C = require("../fidelidade-core.js");

let passaram = 0;
function teste(nome, fn) {
  fn();
  passaram++;
  console.log("ok - " + nome);
}
function estadoComCliente(extra) {
  const e = C.criarEstado(extra);
  const r = C.cadastrarCliente(e, {
    nome: "Maria Exemplo", whatsapp: "(11) 98765-0001", consentimento: true
  }, { agora: "2026-01-01T10:00:00.000Z" });
  assert.strictEqual(r.ok, true);
  return { e, cliente: r.cliente };
}

/* pontos por real e arredondamento */
teste("1 ponto por R$1, fração descartada por padrão", () => {
  assert.strictEqual(C.calcularPontos(49.90, C.CONFIG_PADRAO), 49);
  assert.strictEqual(C.calcularPontos(50, C.CONFIG_PADRAO), 50);
  assert.strictEqual(C.calcularPontos(0.99, C.CONFIG_PADRAO), 0);
  assert.strictEqual(C.calcularPontos("49,90", C.CONFIG_PADRAO), 49);
  assert.strictEqual(C.calcularPontos("R$ 1.234,56", C.CONFIG_PADRAO), 1234);
});
teste("arredondamento configurável: próximo e para cima", () => {
  const prox = { ...C.CONFIG_PADRAO, arredondamento: "proximo" };
  const cima = { ...C.CONFIG_PADRAO, arredondamento: "cima" };
  assert.strictEqual(C.calcularPontos(49.90, prox), 50);
  assert.strictEqual(C.calcularPontos(49.40, prox), 49);
  assert.strictEqual(C.calcularPontos(49.10, cima), 50);
  assert.strictEqual(C.calcularPontos(50, cima), 50);
});
teste("pontos por real configurável (dobro e metade)", () => {
  assert.strictEqual(C.calcularPontos(30, { ...C.CONFIG_PADRAO, pontosPorReal: 2 }), 60);
  assert.strictEqual(C.calcularPontos(30, { ...C.CONFIG_PADRAO, pontosPorReal: 0.5 }), 15);
  assert.strictEqual(C.calcularPontos(-10, C.CONFIG_PADRAO), 0);
  assert.strictEqual(C.calcularPontos("abc", C.CONFIG_PADRAO), 0);
});

/* níveis */
teste("níveis pelo total acumulado, com próximo e faltam", () => {
  assert.strictEqual(C.nivelAtual(0).atual.nome, "Bronze");
  assert.strictEqual(C.nivelAtual(199).atual.nome, "Bronze");
  assert.strictEqual(C.nivelAtual(200).atual.nome, "Prata");
  assert.strictEqual(C.nivelAtual(500).atual.nome, "Ouro");
  const topo = C.nivelAtual(5000);
  assert.strictEqual(topo.atual.nome, "Diamante");
  assert.strictEqual(topo.proximo, null);
  const meio = C.nivelAtual(350);
  assert.strictEqual(meio.proximo.nome, "Ouro");
  assert.strictEqual(meio.faltam, 150);
});

/* WhatsApp BR */
teste("WhatsApp brasileiro válido, com e sem 55", () => {
  const a = C.validarWhatsApp("(11) 98765-4321");
  assert.strictEqual(a.ok, true);
  assert.strictEqual(a.numero, "5511987654321");
  assert.strictEqual(a.formatado, "(11) 98765-4321");
  assert.strictEqual(C.validarWhatsApp("+55 21 97654-3210").ok, true);
});
teste("WhatsApp inválido é recusado", () => {
  assert.strictEqual(C.validarWhatsApp("98765-4321").ok, false);          // sem DDD
  assert.strictEqual(C.validarWhatsApp("(20) 98765-4321").ok, false);     // DDD inexistente
  assert.strictEqual(C.validarWhatsApp("(11) 88765-4321").ok, false);     // não começa com 9
  assert.strictEqual(C.validarWhatsApp("(11) 99999-9999").ok, false);     // repetido
  assert.strictEqual(C.validarWhatsApp("").ok, false);
});

/* cadastro, duplicidade, consentimento */
teste("cadastro exige consentimento e um cadastro por WhatsApp", () => {
  const { e } = estadoComCliente();
  assert.strictEqual(C.cadastrarCliente(e, {
    nome: "Outra Pessoa", whatsapp: "(11) 98765-0002", consentimento: false
  }).ok, false);
  const dup = C.cadastrarCliente(e, {
    nome: "Maria De Novo", whatsapp: "+55 11 98765-0001", consentimento: true
  });
  assert.strictEqual(dup.ok, false);
  assert.match(dup.erro, /já está cadastrado/);
  assert.strictEqual(e.clientes.length, 1);
});
teste("código de indicação é único por cliente", () => {
  const e = C.criarEstado();
  const codigos = new Set();
  for (let i = 1; i <= 30; i++) {
    const r = C.cadastrarCliente(e, {
      nome: "Cliente " + i, whatsapp: "(11) 98765-" + String(1000 + i), consentimento: true
    });
    assert.strictEqual(r.ok, true);
    codigos.add(r.cliente.codigoIndicacao);
  }
  assert.strictEqual(codigos.size, 30);
});

/* indicação: válida, autoindicação, código errado, bônus só na 1ª compra */
teste("indicação válida: bônus dos dois só após a primeira compra", () => {
  const { e, cliente: indicador } = estadoComCliente();
  const r = C.cadastrarCliente(e, {
    nome: "João Indicado", whatsapp: "(11) 97654-0002", consentimento: true,
    codigoIndicacao: indicador.codigoIndicacao
  });
  assert.strictEqual(r.ok, true);
  /* cadastro sozinho não gera ponto para ninguém */
  assert.strictEqual(r.cliente.pontos, 0);
  assert.strictEqual(indicador.pontos, 0);
  assert.strictEqual(r.cliente.bonusIndicacaoPendente, true);

  const compra = C.registrarCompra(e, r.cliente.id, "80,00", "Atendimento");
  assert.strictEqual(compra.ok, true);
  assert.strictEqual(compra.pontosCompra, 80);
  assert.strictEqual(compra.bonusIndicado, 50);
  assert.strictEqual(compra.bonusIndicador, 50);
  assert.strictEqual(r.cliente.pontos, 130);
  assert.strictEqual(indicador.pontos, 50);

  /* segunda compra não repete o bônus */
  const compra2 = C.registrarCompra(e, r.cliente.id, 10, "Retorno");
  assert.strictEqual(compra2.bonusIndicado, 0);
  assert.strictEqual(compra2.bonusIndicador, 0);
  assert.strictEqual(indicador.pontos, 50);
});
teste("autoindicação e código inexistente são recusados", () => {
  const { e, cliente } = estadoComCliente();
  /* mesmo WhatsApp usando o próprio código */
  const auto = C.cadastrarCliente(e, {
    nome: "Maria Exemplo", whatsapp: "(11) 98765-0001", consentimento: true,
    codigoIndicacao: cliente.codigoIndicacao
  });
  assert.strictEqual(auto.ok, false);
  const errado = C.cadastrarCliente(e, {
    nome: "Pessoa Nova", whatsapp: "(11) 97654-0003", consentimento: true,
    codigoIndicacao: "XXXX-0000"
  });
  assert.strictEqual(errado.ok, false);
  assert.match(errado.erro, /não encontrado/);
});
teste("dono pode cancelar indicação pendente antes da 1ª compra", () => {
  const { e, cliente: indicador } = estadoComCliente();
  const r = C.cadastrarCliente(e, {
    nome: "Indicado Suspeito", whatsapp: "(11) 97654-0004", consentimento: true,
    codigoIndicacao: indicador.codigoIndicacao
  });
  assert.strictEqual(C.cancelarIndicacaoPendente(e, r.cliente.id).ok, true);
  const compra = C.registrarCompra(e, r.cliente.id, 100, "Compra");
  assert.strictEqual(compra.bonusIndicado, 0);
  assert.strictEqual(indicador.pontos, 0);
  assert.strictEqual(C.cancelarIndicacaoPendente(e, r.cliente.id).ok, false);
});

/* compra e histórico */
teste("registrar compra credita pontos e grava histórico", () => {
  const { e, cliente } = estadoComCliente();
  const r = C.registrarCompra(e, cliente.id, "49,90", "Corte e barba");
  assert.strictEqual(r.pontosCompra, 49);
  assert.strictEqual(cliente.pontos, 49);
  assert.strictEqual(cliente.totalAcumulado, 49);
  const hist = C.historicoDoCliente(e, cliente.id);
  assert.strictEqual(hist[0].tipo, "compra");
  assert.strictEqual(hist[0].pontos, 49);
  assert.strictEqual(C.registrarCompra(e, cliente.id, 0, "x").ok, false);
  assert.strictEqual(C.registrarCompra(e, "cli-999", 10, "x").ok, false);
});

/* resgate */
teste("resgate com saldo insuficiente não debita", () => {
  const { e, cliente } = estadoComCliente();
  C.registrarCompra(e, cliente.id, 150, "Compra");
  const r = C.resgatarPremio(e, cliente.id);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.faltam, 50);
  assert.strictEqual(cliente.pontos, 150);
  assert.strictEqual(e.resgates.length, 0);
});
teste("resgate com saldo suficiente debita, gera código e baixa uma vez", () => {
  const { e, cliente } = estadoComCliente();
  C.registrarCompra(e, cliente.id, 260, "Compra grande");
  const r = C.resgatarPremio(e, cliente.id);
  assert.strictEqual(r.ok, true);
  assert.match(r.resgate.codigo, /^RES-[A-Z0-9]{6}$/);
  assert.strictEqual(cliente.pontos, 60);
  /* nível não cai ao resgatar: total acumulado continua 260 */
  assert.strictEqual(cliente.totalAcumulado, 260);
  assert.strictEqual(C.nivelAtual(cliente.totalAcumulado, e.config).atual.nome, "Prata");

  assert.strictEqual(C.validarResgate(e, "RES-XXXXXX").ok, false);
  const baixa = C.validarResgate(e, r.resgate.codigo.toLowerCase());
  assert.strictEqual(baixa.ok, true);
  assert.strictEqual(baixa.resgate.status, "utilizado");
  assert.strictEqual(C.validarResgate(e, r.resgate.codigo).ok, false); /* segunda vez */
});

/* avaliação Google: oferecida para qualquer nota */
teste("link do Google é oferecido para nota 1, 2, 3, 4 e 5 — sem filtrar", () => {
  for (const nota of [1, 2, 3, 4, 5]) {
    assert.strictEqual(C.deveOferecerAvaliacaoGoogle(nota), true, "nota " + nota);
    const { e, cliente } = estadoComCliente();
    const r = C.registrarAvaliacao(e, { clienteId: cliente.id, nota, comentario: "teste" });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.oferecerGoogle, true, "nota " + nota);
    assert.strictEqual(r.googleUrl, e.config.googleAvaliacaoUrl);
    assert.strictEqual(e.avaliacoes[0].googleOferecido, true);
  }
  assert.strictEqual(C.deveOferecerAvaliacaoGoogle(0), false);
  assert.strictEqual(C.deveOferecerAvaliacaoGoogle(6), false);
  const { e } = estadoComCliente();
  assert.strictEqual(C.registrarAvaliacao(e, { nota: 0 }).ok, false);
});
teste("link do Google precisa ser oficial e https", () => {
  assert.strictEqual(C.validarLinkGoogle("https://g.page/r/abc/review").ok, true);
  assert.strictEqual(C.validarLinkGoogle("https://www.google.com/maps?cid=123").ok, true);
  assert.strictEqual(C.validarLinkGoogle("http://www.google.com/maps").ok, false);
  assert.strictEqual(C.validarLinkGoogle("https://site-qualquer.example/avaliar").ok, false);
});
teste("mensagem pós-atendimento é honesta e traz pontos e link", () => {
  const msg = C.mensagemPosAtendimento({
    nomeCliente: "Maria Exemplo", nomeNegocio: "Clube Aurora",
    pontosGanhos: 49, saldo: 120, googleUrl: "https://g.page/r/abc/review"
  });
  assert.match(msg, /Maria/);
  assert.match(msg, /49 pontos/);
  assert.match(msg, /sincera/);
  assert.ok(msg.includes("https://g.page/r/abc/review"));
  assert.ok(!/5 estrelas|nota máxima|avaliação positiva/i.test(msg));
  const link = C.montarLinkWhatsApp("5511987650001", msg);
  assert.ok(link.startsWith("https://wa.me/5511987650001?text="));
});

/* escape e cartão */
teste("escape de HTML neutraliza marcação do usuário", () => {
  assert.strictEqual(
    C.escaparHtml('<script>alert("x")</script>'),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.strictEqual(C.escaparHtml("a & b 'c'"), "a &amp; b &#39;c&#39;");
});
teste("número parecido com cartão é recusado em todo campo de texto", () => {
  assert.strictEqual(C.pareceCartao("4111 1111 1111 1111"), true);
  assert.strictEqual(C.pareceCartao("4111111111111111"), true);
  assert.strictEqual(C.pareceCartao("(11) 98765-4321"), false);   /* WhatsApp não colide */
  assert.strictEqual(C.pareceCartao("RES-ABC123"), false);
  const { e, cliente } = estadoComCliente();
  assert.strictEqual(C.registrarCompra(e, cliente.id, 10, "cartão 4111 1111 1111 1111").ok, false);
  assert.strictEqual(C.registrarAvaliacao(e, { nota: 5, comentario: "4111111111111111" }).ok, false);
  assert.strictEqual(C.validarNome("4111 1111 1111 1111").ok, false);
});

/* painel e CSV */
teste("resumo do painel e CSV com proteção anti-fórmula", () => {
  const { e, cliente } = estadoComCliente();
  C.registrarCompra(e, cliente.id, 300, "Compra");
  C.resgatarPremio(e, cliente.id);
  C.registrarAvaliacao(e, { clienteId: cliente.id, nota: 4 });
  C.registrarAvaliacao(e, { clienteId: cliente.id, nota: 2 });
  const r = C.resumoPainel(e);
  assert.strictEqual(r.totalClientes, 1);
  assert.strictEqual(r.pontosCirculacao, 100);
  assert.strictEqual(r.resgatesPendentes, 1);
  assert.strictEqual(r.avaliacoesSolicitadas, 2);
  assert.strictEqual(r.notaMediaInterna, 3);

  const csv = C.exportarCsvClientes(e);
  assert.ok(csv.includes('"Maria Exemplo"'));
  assert.ok(csv.includes('"(11) 98765-0001"'));
  const e2 = C.criarEstado();
  C.cadastrarCliente(e2, { nome: "=SOMA(A1)", whatsapp: "(11) 98765-0009", consentimento: true });
  assert.ok(C.exportarCsvClientes(e2).includes("\"'=SOMA(A1)\""));
});

console.log("\n" + passaram + " testes passaram.");
