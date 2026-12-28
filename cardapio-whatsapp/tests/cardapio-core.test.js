"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const core = require("../cardapio-core.js");

const config = JSON.parse(JSON.stringify(core.CONFIG_PADRAO));
const linhas = [
  { id: "a", nome: "Picanha na brasa", precoCentavos: 5990, qtd: 1, obs: "ao ponto" },
  { id: "b", nome: "Suco de laranja", precoCentavos: 1200, qtd: 2, obs: "" }
]; // subtotal 8390

test("formatarCentavos e reaisParaCentavos trabalham em centavos", () => {
  assert.equal(core.formatarCentavos(8390), "R$ 83,90");
  assert.equal(core.formatarCentavos(123456), "R$ 1.234,56");
  assert.equal(core.formatarCentavos(0), "R$ 0,00");
  assert.equal(core.reaisParaCentavos("35,50"), 3550);
  assert.equal(core.reaisParaCentavos("35.50"), 3550);
  assert.equal(core.reaisParaCentavos("R$ 1.234,56"), 123456);
  assert.equal(core.reaisParaCentavos("-5"), null);
  assert.equal(core.reaisParaCentavos("abc"), null);
});

test("pedido mínimo: ok, falta exata e mensagem do que falta", () => {
  assert.deepEqual(core.verificarPedidoMinimo(3000, 3000),
    { ok: true, minimoCentavos: 3000, faltaCentavos: 0 });
  const falta = core.verificarPedidoMinimo(2250, 3000);
  assert.equal(falta.ok, false);
  assert.equal(falta.faltaCentavos, 750);
  const calculo = core.calcularPedido({
    config, linhas: [{ nome: "X", precoCentavos: 2250, qtd: 1 }],
    modo: "retirada", bairro: "", cupomCodigo: "", cupomJaUsou: false
  });
  assert.equal(calculo.podeEnviar, false);
  assert.match(calculo.erros.join(" "), /Faltam R\$ 7,50/);
});

test("taxa por bairro, retirada grátis e bairro fora da lista", () => {
  assert.equal(core.taxaEntregaCentavos(config, "entrega", "Centro"), 500);
  assert.equal(core.taxaEntregaCentavos(config, "entrega", "alto da serra"), 1200);
  assert.equal(core.taxaEntregaCentavos(config, "retirada", "Centro"), 0);
  assert.equal(core.taxaEntregaCentavos(config, "entrega", "Bairro Inexistente"), null);
  assert.equal(core.taxaEntregaCentavos(config, "entrega", ""), null);
});

test("cupom BEMVINDO10: 10%, teto, código errado e reuso no mesmo WhatsApp", () => {
  const normal = core.descontoCupom(config, "bemvindo10", 8390, false);
  assert.equal(normal.ok, true);
  assert.equal(normal.descontoCentavos, 839);
  const teto = core.descontoCupom(config, "BEMVINDO10", 50000, false);
  assert.equal(teto.descontoCentavos, 1500); // teto de R$ 15,00
  assert.equal(core.descontoCupom(config, "OUTRO10", 8390, false).ok, false);
  const reuso = core.descontoCupom(config, "BEMVINDO10", 8390, true);
  assert.equal(reuso.ok, false);
  assert.match(reuso.motivo, /primeira compra/);
  assert.equal(core.descontoCupom(config, "", 8390, false).descontoCentavos, 0);
});

test("registro de cupom: uma vez por WhatsApp, sem mutar a lista", () => {
  const inicial = [];
  const depois = core.registrarUsoCupom(inicial, "BEMVINDO10", "5511987654321", "2026-12-28T12:00:00.000Z");
  assert.equal(inicial.length, 0);
  assert.equal(core.cupomJaUsado(depois, "bemvindo10", "5511987654321"), true);
  assert.equal(core.cupomJaUsado(depois, "BEMVINDO10", "5511912345678"), false);
});

test("tempo estimado soma preparo, fila e entrega do bairro", () => {
  // base 25 + fila 2x5 = 35 de preparo
  assert.deepEqual(core.tempoEstimado(config, "retirada", ""),
    { preparoMin: 35, entregaMin: 0, totalMin: 35 });
  assert.deepEqual(core.tempoEstimado(config, "entrega", "Vila Nova"),
    { preparoMin: 35, entregaMin: 40, totalMin: 75 });
  assert.equal(core.tempoEstimado(config, "entrega", "Longe").totalMin, null);
});

test("total = subtotal - desconto + taxa, tudo em centavos", () => {
  const calculo = core.calcularPedido({
    config, linhas, modo: "entrega", bairro: "Centro",
    cupomCodigo: "BEMVINDO10", cupomJaUsou: false
  });
  assert.equal(calculo.subtotalCentavos, 8390);
  assert.equal(calculo.descontoCentavos, 839);
  assert.equal(calculo.taxaCentavos, 500);
  assert.equal(calculo.totalCentavos, 8051);
  assert.equal(calculo.podeEnviar, true);
  const retirada = core.calcularPedido({
    config, linhas, modo: "retirada", bairro: "", cupomCodigo: "", cupomJaUsou: false
  });
  assert.equal(retirada.totalCentavos, 8390);
});

test("validação de WhatsApp brasileiro", () => {
  const ok = core.validarWhatsApp("(11) 98765-4321");
  assert.equal(ok.ok, true);
  assert.equal(ok.digitos, "5511987654321");
  assert.equal(ok.formatado, "(11) 98765-4321");
  assert.equal(core.validarWhatsApp("+55 21 91234-5678").ok, true);
  assert.equal(core.validarWhatsApp("11987654321").ok, true);
  assert.equal(core.validarWhatsApp("1187654321").ok, false); // sem 9 / curto
  assert.equal(core.validarWhatsApp("11 88765-4321").ok, false); // não começa com 9
  assert.equal(core.validarWhatsApp("99999999999").ok, false);
  assert.equal(core.validarWhatsApp("").ok, false);
});

test("escape de HTML neutraliza marcação do cliente", () => {
  assert.equal(core.escaparHtml('<script>alert("x")</script>'),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.equal(core.escaparHtml("A & B 'c'"), "A &amp; B &#39;c&#39;");
});

test("parece cartão: recusa número de cartão, aceita texto comum", () => {
  assert.equal(core.pareceCartao("4111 1111 1111 1111"), true);
  assert.equal(core.pareceCartao("4111111111111111"), true);
  assert.equal(core.pareceCartao("5500-0055-5555-5559"), true);
  assert.equal(core.pareceCartao("sem cebola, por favor"), false);
  assert.equal(core.pareceCartao("entregar às 19h30, apto 402"), false);
  assert.equal(core.validarTextoLivre("meu cartão 4111 1111 1111 1111", "observação").ok, false);
  assert.match(core.validarTextoLivre("4111 1111 1111 1111", "observação").motivo,
    /Pix do negócio ou link seguro/);
});

test("busca do cardápio ignora acento e caixa", () => {
  const itens = [
    { nome: "Pão de alho", descricao: "na brasa", categoria: "Entradas" },
    { nome: "Suco", descricao: "laranja", categoria: "Bebidas" }
  ];
  assert.equal(core.buscarItens(itens, "pao").length, 1);
  assert.equal(core.buscarItens(itens, "BRASA").length, 1);
  assert.equal(core.buscarItens(itens, "").length, 2);
  assert.equal(core.buscarItens(itens, "pizza").length, 0);
});

test("mensagem do pedido completa e link wa.me codificado", () => {
  const calculo = core.calcularPedido({
    config, linhas, modo: "entrega", bairro: "Centro",
    cupomCodigo: "BEMVINDO10", cupomJaUsou: false
  });
  const mensagem = core.montarMensagemPedido({
    negocioNome: config.negocioNome,
    clienteNome: "Maria Exemplo",
    whatsappFormatado: "(11) 98765-4321",
    calculo, modo: "entrega", bairro: "Centro",
    endereco: "Rua Exemplo, 123",
    pagamento: "pix", cupomCodigo: "BEMVINDO10",
    observacaoGeral: "Tocar a campainha"
  });
  assert.match(mensagem, /\*Novo pedido — Sabor & Brasa\*/);
  assert.match(mensagem, /1x Picanha na brasa — R\$ 59,90/);
  assert.match(mensagem, /Obs\.: ao ponto/);
  assert.match(mensagem, /Cupom BEMVINDO10: -R\$ 8,39/);
  assert.match(mensagem, /Entrega \(Centro\): R\$ 5,00/);
  assert.match(mensagem, /\*Total: R\$ 80,51\*/);
  assert.match(mensagem, /Tempo estimado: cerca de 55 min/);
  assert.match(mensagem, /Pix do negócio/);
  assert.doesNotMatch(mensagem, /CVV|número do cartão/i);
  const link = core.linkWhatsApp(config.whatsappNegocio, mensagem);
  assert.ok(link.startsWith("https://wa.me/5511999999999?text="));
  assert.equal(decodeURIComponent(link.split("?text=")[1]), mensagem);
});

test("mensagem de retirada não pede endereço nem taxa", () => {
  const calculo = core.calcularPedido({
    config, linhas, modo: "retirada", bairro: "", cupomCodigo: "", cupomJaUsou: false
  });
  const mensagem = core.montarMensagemPedido({
    negocioNome: config.negocioNome, clienteNome: "João Exemplo",
    whatsappFormatado: "(11) 91234-5678", calculo, modo: "retirada",
    bairro: "", endereco: "", pagamento: "link-operadora", cupomCodigo: "",
    observacaoGeral: ""
  });
  assert.match(mensagem, /Retirada no balcão: grátis/);
  assert.match(mensagem, /Link seguro da operadora/);
  assert.doesNotMatch(mensagem, /Endereço/);
});

test("ticket médio e validação de ajustes do painel", () => {
  assert.equal(core.ticketMedioCentavos([
    { totalCentavos: 8000 }, { totalCentavos: 10000 }, { totalCentavos: 9001 }
  ]), 9000);
  assert.equal(core.ticketMedioCentavos([]), 0);
  const bom = core.validarAjustes({
    pedidoMinimoCentavos: 3500, tempoPreparoBaseMin: 30, filaPedidos: 1,
    bairros: [{ nome: "Centro", taxaCentavos: 600, tempoEntregaMin: 25 }]
  });
  assert.equal(bom.ok, true);
  const ruim = core.validarAjustes({
    pedidoMinimoCentavos: -1, tempoPreparoBaseMin: 0, filaPedidos: 99,
    bairros: [{ nome: "Centro", taxaCentavos: -5, tempoEntregaMin: 0 }]
  });
  assert.equal(ruim.ok, false);
  assert.ok(ruim.erros.length >= 4);
});
