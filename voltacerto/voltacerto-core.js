/* VoltaCerto — regras puras da fila diária de retorno.
 *
 * Sem dependências: roda no navegador (window.VoltaCertoCore) e no Node
 * (module.exports) para os testes. Nenhuma regra aqui envia mensagem,
 * cobra pagamento ou guarda dado de cartão: a mensagem é texto pronto
 * para o dono conferir e enviar do próprio WhatsApp, e pagamento é pelo
 * Pix do negócio ou pelo link seguro da operadora.
 */
(function (raiz) {
  "use strict";

  var TIPOS = {
    orcamento:   { rotulo: "Orçamento parado",        icone: "🧾" },
    retorno:     { rotulo: "Retorno combinado",       icone: "🔁" },
    pos_servico: { rotulo: "Pós-serviço / avaliação", icone: "⭐" },
    pagamento:   { rotulo: "Pagamento pendente",      icone: "💳" },
    reativacao:  { rotulo: "Cliente sumido",          icone: "👋" }
  };

  var NICHOS = {
    servicos:   "Serviços (marcenaria, ar-condicionado, vidraçaria…)",
    beleza:     "Beleza (barbearia, salão, estética)",
    restaurante:"Restaurante / delivery",
    loja:       "Loja / comércio",
    saude:      "Saúde (clínica, consultório)",
    geral:      "Geral"
  };

  /* Regra de reagendamento: 1ª tentativa sem resposta volta em 2 dias,
   * 2ª em 5 dias, da 3ª em diante em 10 dias. Quem respondeu volta em
   * 2 dias se ainda não fechou. Fechou ou sem interesse sai da fila. */
  var DIAS_POR_TENTATIVA = [2, 5, 10];
  var DIAS_APOS_RESPOSTA = 2;

  var CONFIG_PADRAO = {
    nomeNegocio: "Empresa Exemplo",
    nicho: "servicos",
    chavePix: "pagamentos@empresa-exemplo.com.br",
    linkAvaliacaoGoogle: "",
    precoMensal: 79
  };

  /* ---------- utilidades ---------- */

  function escaparHtml(texto) {
    return String(texto == null ? "" : texto)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function pareceCartao(texto) {
    var digitos = String(texto || "").replace(/[\s.\-]/g, "");
    return /\d{14,19}/.test(digitos);
  }

  function analisarValor(valor) {
    if (typeof valor === "number") return isFinite(valor) ? valor : 0;
    var texto = String(valor || "").replace(/[R$\s]/g, "");
    if (!texto) return 0;
    if (texto.indexOf(",") !== -1) texto = texto.replace(/\./g, "").replace(",", ".");
    var numero = parseFloat(texto);
    return isFinite(numero) ? numero : 0;
  }

  function formatarReal(valor) {
    var numero = Math.round(analisarValor(valor) * 100) / 100;
    var partes = numero.toFixed(2).split(".");
    partes[0] = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return "R$ " + partes.join(",");
  }

  function validarWhatsApp(entrada) {
    var digitos = String(entrada || "").replace(/\D/g, "");
    if (digitos.length === 13 && digitos.indexOf("55") === 0) digitos = digitos.slice(2);
    if (digitos.length === 12 && digitos.indexOf("55") === 0) digitos = digitos.slice(2);
    if (digitos.length !== 11) return { ok: false, erro: "Informe DDD + celular com 9 dígitos." };
    var ddd = parseInt(digitos.slice(0, 2), 10);
    if (ddd < 11 || ddd > 99) return { ok: false, erro: "DDD inválido." };
    if (digitos.charAt(2) !== "9") return { ok: false, erro: "Celular brasileiro começa com 9 depois do DDD." };
    return {
      ok: true,
      numero: digitos,
      internacional: "55" + digitos,
      exibicao: "(" + digitos.slice(0, 2) + ") " + digitos.slice(2, 7) + "-" + digitos.slice(7)
    };
  }

  /* Datas como "AAAA-MM-DD" no fuso local, sem depender de horário. */
  function paraDataISO(data) {
    if (typeof data === "string" && /^\d{4}-\d{2}-\d{2}/.test(data)) return data.slice(0, 10);
    var d = data instanceof Date ? data : new Date(data || Date.now());
    var mes = String(d.getMonth() + 1).padStart(2, "0");
    var dia = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + mes + "-" + dia;
  }

  function somarDias(dataISO, dias) {
    var partes = paraDataISO(dataISO).split("-").map(Number);
    var d = new Date(partes[0], partes[1] - 1, partes[2] + dias);
    return paraDataISO(d);
  }

  function diferencaDias(deISO, ateISO) {
    var a = paraDataISO(deISO).split("-").map(Number);
    var b = paraDataISO(ateISO).split("-").map(Number);
    var ms = Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2]);
    return Math.round(ms / 86400000);
  }

  function formatarDataBR(dataISO) {
    var p = paraDataISO(dataISO).split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  /* ---------- estado ---------- */

  var contadorId = 0;
  function novoId(prefixo) {
    contadorId++;
    return prefixo + "-" + Date.now().toString(36) + "-" + contadorId.toString(36) +
      Math.floor(Math.random() * 46656).toString(36);
  }

  function criarEstado(configExtra) {
    return {
      config: Object.assign({}, CONFIG_PADRAO, configExtra || {}),
      clientes: [],
      itens: [],
      historico: []
    };
  }

  function acharCliente(estado, clienteId) {
    return estado.clientes.find(function (c) { return c.id === clienteId; }) || null;
  }
  function acharItem(estado, itemId) {
    return estado.itens.find(function (i) { return i.id === itemId; }) || null;
  }

  /* Cadastro rápido: cria (ou reaproveita pelo WhatsApp) o cliente e já
   * coloca um item na fila com data de chamar. */
  function cadastrar(estado, dados, opcoes) {
    dados = dados || {};
    var hoje = paraDataISO((opcoes && opcoes.hoje) || new Date());
    var nome = String(dados.nome || "").trim();
    if (nome.length < 2) return { ok: false, erro: "Informe o nome do cliente." };
    if (pareceCartao(nome) || pareceCartao(dados.servico) || pareceCartao(dados.observacao)) {
      return { ok: false, erro: "Não guarde número de cartão aqui. Pagamento é pelo Pix ou pelo link seguro da operadora." };
    }
    var whats = validarWhatsApp(dados.whatsapp);
    if (!whats.ok) return { ok: false, erro: whats.erro };
    if (!dados.consentimento) {
      return { ok: false, erro: "Confirme que o cliente autorizou receber mensagens do negócio (LGPD)." };
    }
    var tipo = TIPOS[dados.tipo] ? dados.tipo : "orcamento";
    var valor = Math.max(0, analisarValor(dados.valor));
    var dataBase = dados.dataBase ? paraDataISO(dados.dataBase) : hoje;
    var chamarEm = dados.chamarEm ? paraDataISO(dados.chamarEm) : dataBase;

    var cliente = estado.clientes.find(function (c) { return c.whatsapp === whats.numero; });
    if (cliente && cliente.optOut) {
      return { ok: false, erro: "Este cliente pediu para não receber mais mensagens (SAIR). Não coloque de volta na fila." };
    }
    if (!cliente) {
      cliente = {
        id: novoId("cli"),
        nome: nome,
        whatsapp: whats.numero,
        whatsappExibicao: whats.exibicao,
        consentimentoEm: hoje,
        optOut: false,
        criadoEm: hoje
      };
      estado.clientes.push(cliente);
    } else if (nome && cliente.nome !== nome) {
      cliente.nome = nome;
    }

    var item = {
      id: novoId("item"),
      clienteId: cliente.id,
      tipo: tipo,
      servico: String(dados.servico || "").trim(),
      valor: valor,
      dataBase: dataBase,
      chamarEm: chamarEm,
      status: "aberto", /* aberto | aguardando | respondeu | fechado | sem_interesse */
      tentativas: 0,
      ultimoContatoEm: null,
      fechadoEm: null,
      valorFechado: 0,
      observacao: String(dados.observacao || "").trim(),
      criadoEm: hoje
    };
    estado.itens.push(item);
    registrar(estado, hoje, "cadastro", cliente, item, "");
    return { ok: true, cliente: cliente, item: item };
  }

  function registrar(estado, dataISO, acao, cliente, item, detalhe) {
    estado.historico.unshift({
      id: novoId("hist"),
      data: dataISO,
      acao: acao,
      clienteNome: cliente ? cliente.nome : "",
      tipo: item ? item.tipo : "",
      detalhe: detalhe || ""
    });
    estado.historico = estado.historico.slice(0, 300);
  }

  /* ---------- motivo e prioridade ---------- */

  function motivoDoItem(item, hoje) {
    var dias = diferencaDias(item.dataBase, hoje);
    var valorTxt = item.valor > 0 ? " de " + formatarReal(item.valor) : "";
    var servicoTxt = item.servico ? " (" + item.servico + ")" : "";
    switch (item.tipo) {
      case "orcamento":
        return "Orçamento" + valorTxt + servicoTxt + (dias > 0 ? " parado há " + dias + (dias === 1 ? " dia" : " dias") : " enviado hoje") + ", sem retorno.";
      case "retorno":
        return "Retorno combinado" + servicoTxt + (dias > 0 ? " — já passaram " + dias + (dias === 1 ? " dia" : " dias") : " para hoje") + ".";
      case "pos_servico":
        return "Serviço entregue" + servicoTxt + (dias > 0 ? " há " + dias + (dias === 1 ? " dia" : " dias") : " hoje") + " — agradecer e pedir avaliação no Google.";
      case "pagamento":
        return "Pagamento" + valorTxt + servicoTxt + (dias > 0 ? " pendente há " + dias + (dias === 1 ? " dia" : " dias") : " vence hoje") + ".";
      case "reativacao":
        return "Cliente sem comprar" + servicoTxt + (dias > 0 ? " há " + dias + (dias === 1 ? " dia" : " dias") : "") + " — vale reativar.";
      default:
        return TIPOS[item.tipo] ? TIPOS[item.tipo].rotulo : "Chamar cliente.";
    }
  }

  function prioridade(item, hoje) {
    var base = { pagamento: 50, orcamento: 40, retorno: 30, pos_servico: 20, reativacao: 10 }[item.tipo] || 0;
    var atraso = Math.max(0, diferencaDias(item.chamarEm, hoje));
    var valorPeso = Math.min(30, Math.floor((item.valor || 0) / 100));
    var respondeuPeso = item.status === "respondeu" ? 25 : 0;
    return base + atraso * 2 + valorPeso + respondeuPeso;
  }

  function estaAberto(item) {
    return item.status === "aberto" || item.status === "aguardando" || item.status === "respondeu";
  }

  /* Fila do dia: quem chamar hoje (ou atrasado), do mais urgente ao menos. */
  function filaDoDia(estado, hojeEntrada) {
    var hoje = paraDataISO(hojeEntrada || new Date());
    return estado.itens
      .filter(function (item) { return estaAberto(item) && diferencaDias(item.chamarEm, hoje) >= 0; })
      .map(function (item) {
        return {
          item: item,
          cliente: acharCliente(estado, item.clienteId),
          motivo: motivoDoItem(item, hoje),
          prioridade: prioridade(item, hoje),
          atrasoDias: Math.max(0, diferencaDias(item.chamarEm, hoje))
        };
      })
      .filter(function (linha) { return linha.cliente && !linha.cliente.optOut; })
      .sort(function (a, b) { return b.prioridade - a.prioridade; });
  }

  function proximosDias(estado, hojeEntrada) {
    var hoje = paraDataISO(hojeEntrada || new Date());
    return estado.itens
      .filter(function (item) { return estaAberto(item) && diferencaDias(item.chamarEm, hoje) < 0; })
      .sort(function (a, b) { return a.chamarEm < b.chamarEm ? -1 : 1; });
  }

  /* ---------- ações da fila ---------- */

  function agir(estado, itemId, acao, opcoes) {
    opcoes = opcoes || {};
    var hoje = paraDataISO(opcoes.hoje || new Date());
    var item = acharItem(estado, itemId);
    if (!item) return { ok: false, erro: "Item não encontrado." };
    if (!estaAberto(item)) return { ok: false, erro: "Este item já saiu da fila." };
    var cliente = acharCliente(estado, item.clienteId);

    if (acao === "enviado") {
      item.tentativas++;
      item.ultimoContatoEm = hoje;
      item.status = "aguardando";
      var dias = DIAS_POR_TENTATIVA[Math.min(item.tentativas, DIAS_POR_TENTATIVA.length) - 1];
      item.chamarEm = somarDias(hoje, dias);
      registrar(estado, hoje, "enviado", cliente, item, "Tentativa " + item.tentativas + "; volta em " + dias + " dias se não responder.");
      return { ok: true, item: item, proximaData: item.chamarEm, dias: dias };
    }
    if (acao === "respondeu") {
      item.status = "respondeu";
      item.ultimoContatoEm = hoje;
      item.chamarEm = somarDias(hoje, DIAS_APOS_RESPOSTA);
      registrar(estado, hoje, "respondeu", cliente, item, "Respondeu; se não fechar, volta em " + DIAS_APOS_RESPOSTA + " dias.");
      return { ok: true, item: item, proximaData: item.chamarEm, dias: DIAS_APOS_RESPOSTA };
    }
    if (acao === "fechou") {
      var valorFechado = opcoes.valorFechado != null ? Math.max(0, analisarValor(opcoes.valorFechado)) : item.valor;
      item.status = "fechado";
      item.fechadoEm = hoje;
      item.valorFechado = valorFechado;
      registrar(estado, hoje, "fechou", cliente, item, "Fechou em " + formatarReal(valorFechado) + ".");
      return { ok: true, item: item, valorFechado: valorFechado };
    }
    if (acao === "sem_interesse") {
      item.status = "sem_interesse";
      if (opcoes.optOut && cliente) cliente.optOut = true;
      registrar(estado, hoje, "sem_interesse", cliente, item, opcoes.optOut ? "Pediu para não receber mais (SAIR)." : "Sem interesse agora.");
      return { ok: true, item: item };
    }
    return { ok: false, erro: "Ação desconhecida." };
  }

  /* ---------- mensagens prontas por nicho ---------- */

  var TEMPLATES = {
    geral: {
      orcamento: "Oi, {nome}! Aqui é da {negocio}. Passando para saber se você conseguiu ver o orçamento{servicoTxt}{valorTxt}. Quer que eu ajuste alguma coisa ou já deixo reservado para você?",
      retorno: "Oi, {nome}! Aqui é da {negocio}. Como combinamos, estou voltando para falar{servicoTxt}. Posso te passar os próximos passos?",
      pos_servico: "Oi, {nome}! Aqui é da {negocio}. Obrigado pela confiança{servicoTxt}! Se puder, deixa uma avaliação sincera da gente no Google{linkTxt} — ajuda muito. Qualquer coisa, é só chamar.",
      pagamento: "Oi, {nome}! Aqui é da {negocio}. Passando para lembrar do pagamento{valorTxt}{servicoTxt}. Pode pagar pelo Pix {pix} e me mandar o comprovante por aqui. Se já pagou, desconsidera, por favor.",
      reativacao: "Oi, {nome}! Aqui é da {negocio}. Faz um tempo que você não aparece por aqui e lembrei de você{servicoTxt}. Quer que eu te mostre as novidades?"
    },
    servicos: {
      orcamento: "Oi, {nome}! Aqui é da {negocio}. Conseguiu avaliar o orçamento{servicoTxt}{valorTxt}? Se quiser, ajusto o projeto ou parcelo do jeito que ficar melhor para você. Posso reservar sua data?",
      retorno: "Oi, {nome}! Aqui é da {negocio}. Voltando como combinamos sobre{servicoTxt}. Quer que eu feche a agenda e os próximos passos?",
      pos_servico: "Oi, {nome}! Aqui é da {negocio}. Obrigado por confiar no nosso trabalho{servicoTxt}! Se ficou satisfeito, uma avaliação sincera no Google{linkTxt} ajuda demais. E qualquer ajuste, chama a gente.",
      pagamento: "Oi, {nome}! Aqui é da {negocio}. Lembrando do pagamento{valorTxt}{servicoTxt}. O Pix é {pix} — manda o comprovante por aqui, por favor. Se já pagou, desconsidera.",
      reativacao: "Oi, {nome}! Aqui é da {negocio}. Já faz um tempo do último serviço{servicoTxt}. Precisando de manutenção ou de um novo projeto, faço um orçamento sem compromisso."
    },
    beleza: {
      orcamento: "Oi, {nome}! Aqui é da {negocio}. Viu o valor{servicoTxt}{valorTxt}? Tenho horários essa semana e posso reservar o seu. Quer que eu guarde um?",
      retorno: "Oi, {nome}! Aqui é da {negocio}. Como combinamos, voltando para agendar{servicoTxt}. Qual dia fica melhor para você?",
      pos_servico: "Oi, {nome}! Aqui é da {negocio}. Obrigado pela visita{servicoTxt}! Se gostou, deixa uma avaliação sincera no Google{linkTxt}. Te esperamos na próxima!",
      pagamento: "Oi, {nome}! Aqui é da {negocio}. Lembrando do pagamento{valorTxt}{servicoTxt}. Pix: {pix}. Manda o comprovante por aqui, por favor.",
      reativacao: "Oi, {nome}! Aqui é da {negocio}. Sentimos sua falta{servicoTxt}! Quer agendar um horário essa semana? Te mostro os horários livres."
    },
    restaurante: {
      orcamento: "Oi, {nome}! Aqui é da {negocio}. Viu a proposta{servicoTxt}{valorTxt}? Posso confirmar seu pedido/reserva agora mesmo.",
      retorno: "Oi, {nome}! Aqui é da {negocio}. Voltando como combinamos{servicoTxt}. Posso finalizar para você?",
      pos_servico: "Oi, {nome}! Aqui é da {negocio}. Obrigado pelo pedido{servicoTxt}! Se gostou, deixa uma avaliação sincera no Google{linkTxt}. Volte sempre!",
      pagamento: "Oi, {nome}! Aqui é da {negocio}. Lembrando do pagamento{valorTxt}{servicoTxt}. Pix: {pix}. Manda o comprovante por aqui, por favor.",
      reativacao: "Oi, {nome}! Aqui é da {negocio}. Faz tempo que você não pede com a gente{servicoTxt}. Quer ver o cardápio de hoje?"
    },
    loja: {
      orcamento: "Oi, {nome}! Aqui é da {negocio}. Conseguiu ver{servicoTxt}{valorTxt}? Posso separar para você ou mostrar outras opções.",
      retorno: "Oi, {nome}! Aqui é da {negocio}. Voltando como combinamos{servicoTxt}. Quer que eu finalize?",
      pos_servico: "Oi, {nome}! Aqui é da {negocio}. Obrigado pela compra{servicoTxt}! Se puder, deixa uma avaliação sincera no Google{linkTxt}.",
      pagamento: "Oi, {nome}! Aqui é da {negocio}. Lembrando do pagamento{valorTxt}{servicoTxt}. Pix: {pix}. Manda o comprovante por aqui, por favor.",
      reativacao: "Oi, {nome}! Aqui é da {negocio}. Chegaram novidades{servicoTxt} e lembrei de você. Quer que eu te mostre?"
    },
    saude: {
      orcamento: "Oi, {nome}! Aqui é da {negocio}. Conseguiu ver o plano{servicoTxt}{valorTxt}? Posso tirar suas dúvidas e reservar seu horário.",
      retorno: "Oi, {nome}! Aqui é da {negocio}. Como combinamos, voltando para agendar seu retorno{servicoTxt}. Qual dia fica melhor?",
      pos_servico: "Oi, {nome}! Aqui é da {negocio}. Obrigado pela confiança{servicoTxt}. Se puder, deixa uma avaliação sincera no Google{linkTxt}. Cuide-se!",
      pagamento: "Oi, {nome}! Aqui é da {negocio}. Lembrando do pagamento{valorTxt}{servicoTxt}. Pix: {pix}. Manda o comprovante por aqui, por favor.",
      reativacao: "Oi, {nome}! Aqui é da {negocio}. Faz tempo da sua última visita{servicoTxt}. Quer agendar uma reavaliação?"
    }
  };

  function primeiroNome(nome) {
    return String(nome || "").trim().split(/\s+/)[0] || "";
  }

  function mensagemPronta(estado, item, cliente) {
    var config = estado.config;
    var nicho = TEMPLATES[config.nicho] ? config.nicho : "geral";
    var modelo = (TEMPLATES[nicho] && TEMPLATES[nicho][item.tipo]) || TEMPLATES.geral[item.tipo] || "";
    var texto = modelo
      .replace(/\{nome\}/g, primeiroNome(cliente.nome))
      .replace(/\{negocio\}/g, config.nomeNegocio)
      .replace(/\{servicoTxt\}/g, item.servico ? " de " + item.servico : "")
      .replace(/\{valorTxt\}/g, item.valor > 0 ? " de " + formatarReal(item.valor) : "")
      .replace(/\{pix\}/g, config.chavePix || "")
      .replace(/\{linkTxt\}/g, config.linkAvaliacaoGoogle ? ": " + config.linkAvaliacaoGoogle : "");
    return texto + "\n\nSe não quiser mais mensagens, responda SAIR.";
  }

  function linkWhatsApp(cliente, mensagem) {
    return "https://wa.me/55" + cliente.whatsapp + "?text=" + encodeURIComponent(mensagem);
  }

  /* ---------- relatório ---------- */

  function relatorio(estado, hojeEntrada) {
    var hoje = paraDataISO(hojeEntrada || new Date());
    var fechados = estado.itens.filter(function (i) { return i.status === "fechado"; });
    var abertos = estado.itens.filter(estaAberto);
    var receitaRecuperada = fechados.reduce(function (soma, i) { return soma + (i.valorFechado || 0); }, 0);
    var potencialAberto = abertos.reduce(function (soma, i) { return soma + (i.valor || 0); }, 0);
    var porTipo = {};
    Object.keys(TIPOS).forEach(function (tipo) {
      var doTipo = fechados.filter(function (i) { return i.tipo === tipo; });
      porTipo[tipo] = {
        fechados: doTipo.length,
        receita: doTipo.reduce(function (soma, i) { return soma + (i.valorFechado || 0); }, 0)
      };
    });
    var encerrados = estado.itens.filter(function (i) { return i.status === "fechado" || i.status === "sem_interesse"; }).length;
    return {
      receitaRecuperada: receitaRecuperada,
      potencialAberto: potencialAberto,
      fechados: fechados.length,
      abertos: abertos.length,
      naFilaHoje: filaDoDia(estado, hoje).length,
      tentativas: estado.itens.reduce(function (soma, i) { return soma + (i.tentativas || 0); }, 0),
      taxaFechamento: encerrados > 0 ? Math.round((fechados.length / encerrados) * 100) : 0,
      porTipo: porTipo,
      clientes: estado.clientes.length,
      optOuts: estado.clientes.filter(function (c) { return c.optOut; }).length,
      mensalidade: estado.config.precoMensal,
      pagouAMensalidade: receitaRecuperada >= estado.config.precoMensal
    };
  }

  /* ---------- CSV e exclusão (LGPD) ---------- */

  function celulaCSV(valor) {
    var texto = String(valor == null ? "" : valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto;
    return '"' + texto.replace(/"/g, '""') + '"';
  }

  function exportarCSV(estado) {
    var linhas = [["cliente", "whatsapp", "tipo", "servico", "valor", "status", "tentativas", "chamar_em", "fechado_em", "valor_fechado"].join(";")];
    estado.itens.forEach(function (item) {
      var cliente = acharCliente(estado, item.clienteId) || {};
      linhas.push([
        celulaCSV(cliente.nome || ""), celulaCSV(cliente.whatsappExibicao || ""),
        celulaCSV(TIPOS[item.tipo] ? TIPOS[item.tipo].rotulo : item.tipo),
        celulaCSV(item.servico), celulaCSV(item.valor.toFixed(2).replace(".", ",")),
        celulaCSV(item.status), celulaCSV(item.tentativas),
        celulaCSV(formatarDataBR(item.chamarEm)),
        celulaCSV(item.fechadoEm ? formatarDataBR(item.fechadoEm) : ""),
        celulaCSV(item.valorFechado ? item.valorFechado.toFixed(2).replace(".", ",") : "")
      ].join(";"));
    });
    return "\uFEFF" + linhas.join("\r\n");
  }

  function excluirCliente(estado, clienteId) {
    var antes = estado.clientes.length;
    estado.clientes = estado.clientes.filter(function (c) { return c.id !== clienteId; });
    estado.itens = estado.itens.filter(function (i) { return i.clienteId !== clienteId; });
    return { ok: estado.clientes.length < antes };
  }

  function apagarTudo(estado) {
    estado.clientes = [];
    estado.itens = [];
    estado.historico = [];
    return estado;
  }

  /* ---------- exemplos fictícios ---------- */

  function criarEstadoComExemplos(hojeEntrada) {
    var hoje = paraDataISO(hojeEntrada || new Date());
    var estado = criarEstado();
    var exemplos = [
      { nome: "Maria Exemplo", whatsapp: "(11) 98765-0001", tipo: "orcamento", servico: "armário planejado", valor: 4800, diasAtras: 4 },
      { nome: "João Exemplo", whatsapp: "(21) 97654-0002", tipo: "pagamento", servico: "instalação de ar-condicionado", valor: 650, diasAtras: 3 },
      { nome: "Ana Exemplo", whatsapp: "(31) 96543-0003", tipo: "pos_servico", servico: "revisão do equipamento", valor: 0, diasAtras: 1 },
      { nome: "Carlos Exemplo", whatsapp: "(41) 95432-0004", tipo: "retorno", servico: "orçamento da bancada", valor: 2300, diasAtras: 0 },
      { nome: "Paula Exemplo", whatsapp: "(51) 94321-0005", tipo: "reativacao", servico: "manutenção anual", valor: 420, diasAtras: 60 }
    ];
    exemplos.forEach(function (ex) {
      cadastrar(estado, {
        nome: ex.nome, whatsapp: ex.whatsapp, tipo: ex.tipo, servico: ex.servico,
        valor: ex.valor, consentimento: true,
        dataBase: somarDias(hoje, -ex.diasAtras), chamarEm: hoje
      }, { hoje: hoje });
    });
    return estado;
  }

  var api = {
    TIPOS: TIPOS, NICHOS: NICHOS, TEMPLATES: TEMPLATES,
    DIAS_POR_TENTATIVA: DIAS_POR_TENTATIVA, DIAS_APOS_RESPOSTA: DIAS_APOS_RESPOSTA,
    CONFIG_PADRAO: CONFIG_PADRAO,
    escaparHtml: escaparHtml, pareceCartao: pareceCartao,
    analisarValor: analisarValor, formatarReal: formatarReal,
    validarWhatsApp: validarWhatsApp,
    paraDataISO: paraDataISO, somarDias: somarDias,
    diferencaDias: diferencaDias, formatarDataBR: formatarDataBR,
    criarEstado: criarEstado, criarEstadoComExemplos: criarEstadoComExemplos,
    cadastrar: cadastrar, acharCliente: acharCliente, acharItem: acharItem,
    motivoDoItem: motivoDoItem, prioridade: prioridade, estaAberto: estaAberto,
    filaDoDia: filaDoDia, proximosDias: proximosDias, agir: agir,
    mensagemPronta: mensagemPronta, linkWhatsApp: linkWhatsApp,
    relatorio: relatorio, exportarCSV: exportarCSV,
    excluirCliente: excluirCliente, apagarTudo: apagarTudo
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  raiz.VoltaCertoCore = api;
})(typeof window !== "undefined" ? window : globalThis);
