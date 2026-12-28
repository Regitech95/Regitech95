/* Cardápio WhatsApp — regras centrais do pedido.
 *
 * Módulo puro, sem DOM: roda no navegador (window.CardapioCore) e em Node
 * (require), para as regras serem testáveis fora da página.
 *
 * Dinheiro é sempre inteiro em centavos. Nada aqui pede, aceita ou guarda
 * dado de cartão: pagamento é Pix do negócio ou link seguro da operadora.
 */
(function (raiz, fabrica) {
  "use strict";
  var api = fabrica();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.CardapioCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* Configuração demonstrativa — marca fictícia, número fictício.
     Num cliente real, troca-se nome, WhatsApp, Pix, bairros e valores. */
  var CONFIG_PADRAO = {
    negocioNome: "Sabor & Brasa",
    whatsappNegocio: "5511999999999", /* fictício/configurável */
    pedidoMinimoCentavos: 3000, /* R$ 30,00 em produtos (antes de desconto e taxa) */
    tempoPreparoBaseMin: 25,
    filaPedidos: 2, /* pedidos na frente na cozinha */
    tempoPorPedidoFilaMin: 5,
    cupom: { codigo: "BEMVINDO10", percentual: 10, tetoCentavos: 1500 },
    bairros: [
      { nome: "Centro", taxaCentavos: 500, tempoEntregaMin: 20 },
      { nome: "Jardim das Flores", taxaCentavos: 700, tempoEntregaMin: 30 },
      { nome: "Vila Nova", taxaCentavos: 900, tempoEntregaMin: 40 },
      { nome: "Alto da Serra", taxaCentavos: 1200, tempoEntregaMin: 50 }
    ],
    pixChave: "pix@saborebrasa.exemplo", /* fictícia/configurável */
    pixNomeRecebedor: "Sabor & Brasa (exemplo)",
    linkOperadora: "" /* link seguro da operadora; vazio = negócio envia no WhatsApp */
  };

  /* ---------- texto ---------- */

  function escaparHtml(texto) {
    return String(texto == null ? "" : texto).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function normalizarTexto(texto) {
    return String(texto || "").toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").trim();
  }

  function buscarItens(itens, termo) {
    var busca = normalizarTexto(termo);
    if (!busca) return (itens || []).slice();
    return (itens || []).filter(function (item) {
      return normalizarTexto(item.nome + " " + item.descricao + " " + item.categoria)
        .indexOf(busca) !== -1;
    });
  }

  /* ---------- dinheiro (centavos) ---------- */

  function formatarCentavos(centavos) {
    var valor = Math.round(Number(centavos) || 0);
    var sinal = valor < 0 ? "-" : "";
    valor = Math.abs(valor);
    var reais = Math.floor(valor / 100);
    var cent = String(valor % 100).padStart(2, "0");
    var reaisTexto = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return sinal + "R$ " + reaisTexto + "," + cent;
  }

  /* "35,50" / "35.50" / "35" -> 3550. Inválido ou negativo -> null. */
  function reaisParaCentavos(texto) {
    var bruto = String(texto == null ? "" : texto).trim().replace(/^R\$\s*/i, "");
    var limpo = bruto.indexOf(",") !== -1
      ? bruto.replace(/\./g, "").replace(",", ".")
      : bruto;
    if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
    return Math.round(parseFloat(limpo) * 100);
  }

  /* ---------- carrinho e valores ---------- */

  function linhasValidas(linhas) {
    return (linhas || []).filter(function (l) {
      return l && Number.isInteger(l.precoCentavos) && l.precoCentavos >= 0 &&
        Number.isInteger(l.qtd) && l.qtd > 0;
    });
  }

  function subtotalCentavos(linhas) {
    return linhasValidas(linhas).reduce(function (soma, l) {
      return soma + l.precoCentavos * l.qtd;
    }, 0);
  }

  function verificarPedidoMinimo(subtotal, minimoCentavos) {
    var minimo = Math.max(0, Math.round(Number(minimoCentavos) || 0));
    var falta = Math.max(0, minimo - subtotal);
    return { ok: falta === 0, minimoCentavos: minimo, faltaCentavos: falta };
  }

  function encontrarBairro(config, nomeBairro) {
    var alvo = normalizarTexto(nomeBairro);
    return (config.bairros || []).find(function (b) {
      return normalizarTexto(b.nome) === alvo;
    }) || null;
  }

  /* Retirada é grátis. Bairro fora da lista -> null (não atende / conferir). */
  function taxaEntregaCentavos(config, modo, nomeBairro) {
    if (modo === "retirada") return 0;
    var bairro = encontrarBairro(config, nomeBairro);
    return bairro ? bairro.taxaCentavos : null;
  }

  /* Cupom de primeira compra: percentual sobre o subtotal, com teto,
     uma vez por número de WhatsApp (controle local na demo). */
  function descontoCupom(config, codigoInformado, subtotal, jaUsou) {
    var codigo = String(codigoInformado || "").trim().toUpperCase();
    if (!codigo) return { ok: false, aplicado: false, descontoCentavos: 0, motivo: "" };
    if (!config.cupom || codigo !== String(config.cupom.codigo).toUpperCase()) {
      return { ok: false, aplicado: false, descontoCentavos: 0, motivo: "Cupom não reconhecido. Confira o código." };
    }
    if (jaUsou) {
      return { ok: false, aplicado: false, descontoCentavos: 0,
        motivo: "Este cupom é de primeira compra e já foi usado neste WhatsApp." };
    }
    var bruto = Math.floor(subtotal * config.cupom.percentual / 100);
    var desconto = Math.min(bruto, config.cupom.tetoCentavos, subtotal);
    return { ok: true, aplicado: desconto > 0, descontoCentavos: desconto, motivo: "" };
  }

  function cupomJaUsado(registros, codigo, whatsappDigitos) {
    var alvoCodigo = String(codigo || "").trim().toUpperCase();
    var alvoNumero = String(whatsappDigitos || "").replace(/\D/g, "");
    if (!alvoCodigo || !alvoNumero) return false;
    return (registros || []).some(function (r) {
      return String(r.codigo || "").toUpperCase() === alvoCodigo &&
        String(r.whatsapp || "").replace(/\D/g, "") === alvoNumero;
    });
  }

  /* Não muta a lista original. */
  function registrarUsoCupom(registros, codigo, whatsappDigitos, quandoIso) {
    return (registros || []).concat([{
      codigo: String(codigo || "").trim().toUpperCase(),
      whatsapp: String(whatsappDigitos || "").replace(/\D/g, ""),
      quando: quandoIso || new Date().toISOString()
    }]);
  }

  /* Preparo base + fila da cozinha + deslocamento do bairro.
     Retirada não soma deslocamento. Bairro desconhecido -> entrega null. */
  function tempoEstimado(config, modo, nomeBairro) {
    var preparo = Math.max(0, Math.round(Number(config.tempoPreparoBaseMin) || 0)) +
      Math.max(0, Math.round(Number(config.filaPedidos) || 0)) *
      Math.max(0, Math.round(Number(config.tempoPorPedidoFilaMin) || 0));
    if (modo === "retirada") {
      return { preparoMin: preparo, entregaMin: 0, totalMin: preparo };
    }
    var bairro = encontrarBairro(config, nomeBairro);
    if (!bairro) return { preparoMin: preparo, entregaMin: null, totalMin: null };
    return {
      preparoMin: preparo,
      entregaMin: bairro.tempoEntregaMin,
      totalMin: preparo + bairro.tempoEntregaMin
    };
  }

  function calcularPedido(entrada) {
    var config = entrada.config;
    var linhas = linhasValidas(entrada.linhas);
    var subtotal = subtotalCentavos(linhas);
    var minimo = verificarPedidoMinimo(subtotal, config.pedidoMinimoCentavos);
    var cupom = descontoCupom(config, entrada.cupomCodigo, subtotal, !!entrada.cupomJaUsou);
    var taxa = taxaEntregaCentavos(config, entrada.modo, entrada.bairro);
    var tempo = tempoEstimado(config, entrada.modo, entrada.bairro);
    var total = taxa === null ? null
      : Math.max(0, subtotal - cupom.descontoCentavos + taxa);
    var erros = [];
    if (!linhas.length) erros.push("Adicione pelo menos um item do cardápio.");
    if (linhas.length && !minimo.ok) {
      erros.push("Faltam " + formatarCentavos(minimo.faltaCentavos) +
        " em produtos para o pedido mínimo de " + formatarCentavos(minimo.minimoCentavos) + ".");
    }
    if (entrada.modo !== "retirada" && taxa === null) {
      erros.push("Escolha um bairro atendido ou mude para retirada no balcão.");
    }
    if (entrada.cupomCodigo && !cupom.ok && cupom.motivo) erros.push(cupom.motivo);
    return {
      linhas: linhas,
      subtotalCentavos: subtotal,
      descontoCentavos: cupom.descontoCentavos,
      cupomAplicado: cupom.aplicado,
      cupomMotivo: cupom.motivo,
      taxaCentavos: taxa,
      totalCentavos: total,
      minimoOk: minimo.ok,
      faltaMinimoCentavos: minimo.faltaCentavos,
      tempo: tempo,
      erros: erros,
      podeEnviar: erros.length === 0
    };
  }

  /* ---------- WhatsApp do cliente ---------- */

  /* Aceita celular brasileiro com ou sem 55/DDD formatado.
     Devolve dígitos completos (55+DDD+número) para o wa.me. */
  function validarWhatsApp(numero) {
    var digitos = String(numero || "").replace(/\D/g, "");
    if (digitos.length === 12 || digitos.length === 13) {
      if (digitos.slice(0, 2) !== "55") {
        return { ok: false, digitos: "", motivo: "Use um WhatsApp brasileiro com DDD." };
      }
      digitos = digitos.slice(2);
    }
    if (digitos.length !== 11) {
      return { ok: false, digitos: "", motivo: "Informe DDD + número de celular (11 dígitos)." };
    }
    var ddd = Number(digitos.slice(0, 2));
    if (ddd < 11 || ddd > 99) {
      return { ok: false, digitos: "", motivo: "DDD inválido. Confira o número." };
    }
    if (digitos[2] !== "9") {
      return { ok: false, digitos: "", motivo: "Celular brasileiro começa com 9 depois do DDD." };
    }
    if (/^(\d)\1+$/.test(digitos)) {
      return { ok: false, digitos: "", motivo: "Número inválido. Confira e tente de novo." };
    }
    var completo = "55" + digitos;
    return {
      ok: true,
      digitos: completo,
      formatado: "(" + digitos.slice(0, 2) + ") " + digitos.slice(2, 7) + "-" + digitos.slice(7),
      motivo: ""
    };
  }

  /* ---------- nunca dado de cartão em texto livre ---------- */

  function luhnOk(digitos) {
    var soma = 0, dobrar = false;
    for (var i = digitos.length - 1; i >= 0; i--) {
      var n = Number(digitos[i]);
      if (dobrar) { n *= 2; if (n > 9) n -= 9; }
      soma += n;
      dobrar = !dobrar;
    }
    return soma % 10 === 0;
  }

  /* Detecta sequência que parece número de cartão (13–19 dígitos, com ou
     sem espaços/traços) para recusar antes de montar a mensagem. */
  function pareceCartao(texto) {
    var sequencias = String(texto || "").match(/\d[\d\s-]{11,}\d/g) || [];
    return sequencias.some(function (seq) {
      var digitos = seq.replace(/\D/g, "");
      if (digitos.length < 13 || digitos.length > 19) return false;
      return digitos.length >= 15 || luhnOk(digitos);
    });
  }

  function validarTextoLivre(texto, rotulo) {
    if (pareceCartao(texto)) {
      return { ok: false, motivo: "Não envie número de cartão em " + (rotulo || "texto") +
        ". Pagamento é Pix do negócio ou link seguro da operadora." };
    }
    return { ok: true, motivo: "" };
  }

  /* ---------- mensagem do pedido ---------- */

  function rotuloPagamento(pagamento) {
    if (pagamento === "pix") return "Pix do negócio (comprovante nesta conversa)";
    if (pagamento === "link-operadora") return "Link seguro da operadora de pagamento (cartão só na página da operadora)";
    return "A combinar nesta conversa";
  }

  function montarMensagemPedido(pedido) {
    var calculo = pedido.calculo;
    var linhasTexto = calculo.linhas.map(function (l) {
      var texto = "• " + l.qtd + "x " + l.nome + " — " +
        formatarCentavos(l.precoCentavos * l.qtd);
      if (l.obs && String(l.obs).trim()) texto += "\n   Obs.: " + String(l.obs).trim();
      return texto;
    });
    var partes = [
      "*Novo pedido — " + pedido.negocioNome + "*",
      "",
      "*Cliente:* " + pedido.clienteNome,
      "*WhatsApp:* " + pedido.whatsappFormatado,
      "",
      "*Itens:*"
    ].concat(linhasTexto).concat([
      "",
      "Subtotal: " + formatarCentavos(calculo.subtotalCentavos)
    ]);
    if (calculo.descontoCentavos > 0) {
      partes.push("Cupom " + String(pedido.cupomCodigo || "").toUpperCase() +
        ": -" + formatarCentavos(calculo.descontoCentavos));
    }
    if (pedido.modo === "retirada") {
      partes.push("Retirada no balcão: grátis");
    } else {
      partes.push("Entrega (" + pedido.bairro + "): " + formatarCentavos(calculo.taxaCentavos));
      partes.push("*Endereço:* " + pedido.endereco);
    }
    partes.push("*Total: " + formatarCentavos(calculo.totalCentavos) + "*");
    if (calculo.tempo && calculo.tempo.totalMin !== null) {
      partes.push("Tempo estimado: cerca de " + calculo.tempo.totalMin + " min" +
        (pedido.modo === "retirada" ? " para ficar pronto" : " (preparo + entrega)"));
    }
    partes.push("*Pagamento:* " + rotuloPagamento(pedido.pagamento));
    if (pedido.observacaoGeral && String(pedido.observacaoGeral).trim()) {
      partes.push("*Observação:* " + String(pedido.observacaoGeral).trim());
    }
    partes.push("", "Pode confirmar meu pedido, por favor?");
    return partes.join("\n");
  }

  function linkWhatsApp(numeroNegocio, mensagem) {
    var digitos = String(numeroNegocio || "").replace(/\D/g, "");
    return "https://wa.me/" + digitos + "?text=" + encodeURIComponent(mensagem);
  }

  /* ---------- painel do dono ---------- */

  function ticketMedioCentavos(pedidos) {
    var validos = (pedidos || []).filter(function (p) {
      return p && Number.isInteger(p.totalCentavos) && p.totalCentavos >= 0;
    });
    if (!validos.length) return 0;
    var soma = validos.reduce(function (s, p) { return s + p.totalCentavos; }, 0);
    return Math.round(soma / validos.length);
  }

  /* Valida ajustes do painel antes de salvar (valores já em centavos/min). */
  function validarAjustes(ajustes) {
    var erros = [];
    if (!Number.isInteger(ajustes.pedidoMinimoCentavos) || ajustes.pedidoMinimoCentavos < 0) {
      erros.push("Pedido mínimo inválido.");
    }
    if (!Number.isInteger(ajustes.tempoPreparoBaseMin) ||
        ajustes.tempoPreparoBaseMin < 1 || ajustes.tempoPreparoBaseMin > 240) {
      erros.push("Tempo de preparo deve ficar entre 1 e 240 minutos.");
    }
    if (!Number.isInteger(ajustes.filaPedidos) || ajustes.filaPedidos < 0 || ajustes.filaPedidos > 50) {
      erros.push("Fila deve ficar entre 0 e 50 pedidos.");
    }
    (ajustes.bairros || []).forEach(function (b) {
      if (!b.nome || !Number.isInteger(b.taxaCentavos) || b.taxaCentavos < 0) {
        erros.push("Taxa inválida para " + (b.nome || "bairro") + ".");
      }
      if (!Number.isInteger(b.tempoEntregaMin) || b.tempoEntregaMin < 1 || b.tempoEntregaMin > 240) {
        erros.push("Tempo de entrega inválido para " + (b.nome || "bairro") + ".");
      }
    });
    return { ok: erros.length === 0, erros: erros };
  }

  return {
    CONFIG_PADRAO: CONFIG_PADRAO,
    escaparHtml: escaparHtml,
    normalizarTexto: normalizarTexto,
    buscarItens: buscarItens,
    formatarCentavos: formatarCentavos,
    reaisParaCentavos: reaisParaCentavos,
    subtotalCentavos: subtotalCentavos,
    verificarPedidoMinimo: verificarPedidoMinimo,
    encontrarBairro: encontrarBairro,
    taxaEntregaCentavos: taxaEntregaCentavos,
    descontoCupom: descontoCupom,
    cupomJaUsado: cupomJaUsado,
    registrarUsoCupom: registrarUsoCupom,
    tempoEstimado: tempoEstimado,
    calcularPedido: calcularPedido,
    validarWhatsApp: validarWhatsApp,
    pareceCartao: pareceCartao,
    validarTextoLivre: validarTextoLivre,
    montarMensagemPedido: montarMensagemPedido,
    linkWhatsApp: linkWhatsApp,
    ticketMedioCentavos: ticketMedioCentavos,
    validarAjustes: validarAjustes
  };
});
