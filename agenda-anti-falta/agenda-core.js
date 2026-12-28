/* Agenda Anti-Falta — regras centrais (sem interface).
 * Funciona no navegador e nos testes em Node.
 * Pagamento: esta camada nunca recebe número de cartão. O sinal é pago
 * por Pix do negócio ou na página segura da operadora de pagamento. */
(function (global) {
  "use strict";

  var CONFIG_PADRAO = {
    sinalPercentual: 30,
    sinalMinimoCentavos: 1000,
    sinalMaximoCentavos: 15000,
    remarcarAteHorasAntes: 4,
    lembretesHorasAntes: [24, 2],
    expiraReservaMinutos: 30,
    listaEsperaJanelaMinutos: 60,
    aniversarioBeneficio: ""
  };

  function inteiroSeguro(valor, padrao) {
    var n = Number(valor);
    return Number.isFinite(n) ? Math.round(n) : padrao;
  }

  function normalizarConfig(config) {
    var c = Object.assign({}, CONFIG_PADRAO, config || {});
    c.sinalPercentual = Math.min(100, Math.max(0, inteiroSeguro(c.sinalPercentual, 30)));
    c.sinalMinimoCentavos = Math.max(0, inteiroSeguro(c.sinalMinimoCentavos, 1000));
    c.sinalMaximoCentavos = Math.max(c.sinalMinimoCentavos, inteiroSeguro(c.sinalMaximoCentavos, 15000));
    c.remarcarAteHorasAntes = Math.max(0, inteiroSeguro(c.remarcarAteHorasAntes, 4));
    c.expiraReservaMinutos = Math.max(5, inteiroSeguro(c.expiraReservaMinutos, 30));
    c.listaEsperaJanelaMinutos = Math.min(720, Math.max(0, inteiroSeguro(c.listaEsperaJanelaMinutos, 60)));
    /* Benefício de aniversário só existe se o dono escrever um. Vazio =
     * mensagem de parabéns com convite, sem prometer desconto nenhum. */
    c.aniversarioBeneficio = String(c.aniversarioBeneficio || "").trim().slice(0, 80);
    c.lembretesHorasAntes = (Array.isArray(c.lembretesHorasAntes) ? c.lembretesHorasAntes : [24, 2])
      .map(function (h) { return inteiroSeguro(h, 0); })
      .filter(function (h, i, a) { return h > 0 && a.indexOf(h) === i; })
      .sort(function (a, b) { return b - a; });
    return c;
  }

  /* Sinal em centavos: percentual do serviço, com piso e teto do dono.
   * Serviço gratuito não pede sinal. */
  function calcularSinal(precoCentavos, config) {
    var c = normalizarConfig(config);
    var preco = Math.max(0, inteiroSeguro(precoCentavos, 0));
    if (preco === 0 || c.sinalPercentual === 0) return 0;
    var bruto = Math.round(preco * c.sinalPercentual / 100);
    return Math.min(preco, c.sinalMaximoCentavos, Math.max(c.sinalMinimoCentavos, bruto));
  }

  function formatarReais(centavos) {
    var v = Math.max(0, inteiroSeguro(centavos, 0)) / 100;
    return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function somenteDigitos(texto) {
    return String(texto || "").replace(/\D/g, "");
  }

  /* Telefone brasileiro com DDD, com ou sem código do país. */
  function validarWhatsApp(texto) {
    var d = somenteDigitos(texto);
    if (d.length === 13 && d.indexOf("55") === 0) d = d.slice(2);
    if (d.length !== 10 && d.length !== 11) return { ok: false, erro: "Informe o WhatsApp com DDD." };
    var ddd = Number(d.slice(0, 2));
    if (ddd < 11 || ddd > 99) return { ok: false, erro: "DDD inválido." };
    if (d.length === 11 && d.charAt(2) !== "9") return { ok: false, erro: "Celular deve começar com 9 depois do DDD." };
    return { ok: true, digitos: "55" + d };
  }

  function escaparHtml(texto) {
    return String(texto == null ? "" : texto)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* Bloqueio preventivo: nenhum campo deste sistema aceita cartão. */
  function pareceCartao(texto) {
    var d = somenteDigitos(texto);
    return d.length >= 13 && d.length <= 19;
  }

  function minutos(horario) {
    var p = String(horario || "").split(":");
    if (p.length !== 2) return NaN;
    return Number(p[0]) * 60 + Number(p[1]);
  }

  /* Conflito real: mesmo profissional, mesma data, intervalos que se cruzam.
   * Reserva aguardando sinal só segura o horário até expirar. */
  function haConflito(reservas, candidata, agora) {
    var inicio = minutos(candidata.horario);
    var fim = inicio + Math.max(5, inteiroSeguro(candidata.duracaoMin, 30));
    var agoraMs = agora ? new Date(agora).getTime() : Date.now();
    return (reservas || []).some(function (r) {
      if (!r || r.id === candidata.id) return false;
      if (r.profissionalId !== candidata.profissionalId || r.data !== candidata.data) return false;
      if (r.status === "cancelado" || r.status === "faltou") return false;
      if (r.status === "aguardando-sinal" && r.expiraEm && new Date(r.expiraEm).getTime() <= agoraMs) return false;
      var ri = minutos(r.horario);
      var rf = ri + Math.max(5, inteiroSeguro(r.duracaoMin, 30));
      return inicio < rf && ri < fim;
    });
  }

  function dataHoraReserva(reserva) {
    return new Date(reserva.data + "T" + reserva.horario + ":00");
  }

  /* Política clara antes de pagar: remarcar/cancelar até X horas antes
   * transforma o sinal em crédito; depois disso, a regra do negócio vale
   * e precisa estar escrita na confirmação. */
  function avaliarRemarcacao(reserva, agora, config) {
    var c = normalizarConfig(config);
    var limite = dataHoraReserva(reserva).getTime() - c.remarcarAteHorasAntes * 3600000;
    var dentroDoPrazo = new Date(agora || Date.now()).getTime() <= limite;
    return {
      dentroDoPrazo: dentroDoPrazo,
      sinalViraCredito: dentroDoPrazo && (reserva.sinalCentavos || 0) > 0,
      limiteIso: new Date(limite).toISOString()
    };
  }

  function agendaLembretes(reserva, config) {
    var c = normalizarConfig(config);
    var quando = dataHoraReserva(reserva).getTime();
    return c.lembretesHorasAntes.map(function (horas) {
      return { horasAntes: horas, enviarEm: new Date(quando - horas * 3600000).toISOString() };
    });
  }

  function mensagemLembrete(reserva, negocio) {
    return "Oi, " + reserva.cliente + "! Lembrete do seu horário na " + negocio +
      ": " + reserva.servico + " com " + reserva.profissional + ", " +
      reserva.data.split("-").reverse().join("/") + " às " + reserva.horario + ". " +
      "Responda CONFIRMAR para manter, ou REMARCAR se precisar trocar. " +
      "Seu sinal já está registrado e é abatido no atendimento.";
  }

  function mensagemConfirmacao(reserva, negocio, config) {
    var c = normalizarConfig(config);
    return "Horário reservado na " + negocio + ": " + reserva.servico + " com " +
      reserva.profissional + ", " + reserva.data.split("-").reverse().join("/") +
      " às " + reserva.horario + ". Sinal de " + formatarReais(reserva.sinalCentavos) +
      " abatido no dia (restante " + formatarReais(Math.max(0, reserva.precoCentavos - reserva.sinalCentavos)) + "). " +
      "Remarque ou cancele até " + c.remarcarAteHorasAntes + "h antes para o sinal virar crédito.";
  }

  /* Resumo do dono: quanto da agenda está protegido pelo sinal. */
  function resumoDoDia(reservas, data) {
    var doDia = (reservas || []).filter(function (r) { return r && r.data === data && r.status !== "cancelado"; });
    var confirmados = doDia.filter(function (r) { return r.status === "confirmado" || r.status === "concluido"; });
    return {
      total: doDia.length,
      confirmados: confirmados.length,
      aguardandoSinal: doDia.filter(function (r) { return r.status === "aguardando-sinal"; }).length,
      faltas: doDia.filter(function (r) { return r.status === "faltou"; }).length,
      sinalRecebidoCentavos: confirmados.reduce(function (s, r) { return s + (r.sinalCentavos || 0); }, 0),
      aReceberCentavos: confirmados.reduce(function (s, r) { return s + Math.max(0, (r.precoCentavos || 0) - (r.sinalCentavos || 0)); }, 0)
    };
  }

  /* ---------- Aniversário (só dia/mês, sem ano) ---------- */

  var DIAS_NO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  /* Aceita "", "15/03", "15-3" ou { dia: 15, mes: 3 }. Vazio é válido:
   * o campo é opcional e o ano nunca é pedido. 29/02 é aceito. */
  function validarAniversario(valor) {
    if (valor == null || valor === "") return { ok: true, vazio: true, aniversario: null };
    var dia, mes;
    if (typeof valor === "object") {
      dia = inteiroSeguro(valor.dia, NaN);
      mes = inteiroSeguro(valor.mes, NaN);
    } else {
      var texto = String(valor).trim();
      if (!texto) return { ok: true, vazio: true, aniversario: null };
      var partes = texto.split(/[\/\-.]/);
      if (partes.length !== 2) return { ok: false, erro: "Aniversário deve ser dia/mês, ex.: 15/03." };
      dia = Number(partes[0]);
      mes = Number(partes[1]);
    }
    if (!Number.isInteger(dia) || !Number.isInteger(mes) || mes < 1 || mes > 12 ||
        dia < 1 || dia > DIAS_NO_MES[mes - 1]) {
      return { ok: false, erro: "Data de aniversário inválida. Use dia/mês, ex.: 15/03." };
    }
    return {
      ok: true, vazio: false,
      aniversario: { dia: dia, mes: mes },
      texto: String(dia).padStart(2, "0") + "/" + String(mes).padStart(2, "0")
    };
  }

  function aniversarioDe(cliente) {
    if (!cliente) return null;
    var v = validarAniversario(cliente.aniversario);
    return v.ok && !v.vazio ? v.aniversario : null;
  }

  function dataAniversarioNoAno(aniversario, ano) {
    /* 29/02 em ano sem 29/02 é comemorado em 28/02. */
    var dia = aniversario.dia;
    if (aniversario.mes === 2 && dia === 29 &&
        new Date(ano, 1, 29).getMonth() !== 1) dia = 28;
    return new Date(ano, aniversario.mes - 1, dia);
  }

  function isoData(data) {
    return data.getFullYear() + "-" + String(data.getMonth() + 1).padStart(2, "0") +
      "-" + String(data.getDate()).padStart(2, "0");
  }

  /* Aniversariantes do mês da referência ou dos próximos 7 dias (hoje
   * incluído, atravessando mês/ano). A mesma pessoa vinda de reserva e
   * da lista de espera aparece uma vez só (chave: WhatsApp ou nome). */
  function aniversariantes(clientes, referencia, periodo) {
    var ref = referencia ? new Date(referencia) : new Date();
    if (isNaN(ref.getTime())) ref = new Date();
    var hoje = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    var vistos = {};
    var resultado = [];
    (clientes || []).forEach(function (cliente) {
      var aniversario = aniversarioDe(cliente);
      if (!aniversario) return;
      var nome = String(cliente.cliente || cliente.nome || "").trim();
      var chave = somenteDigitos(cliente.whatsapp) ||
        (nome.toLowerCase() + "|" + aniversario.dia + "/" + aniversario.mes);
      if (vistos[chave]) return;
      var ocorrencia = null;
      if (periodo === "semana") {
        for (var ano = hoje.getFullYear(); ano <= hoje.getFullYear() + 1 && !ocorrencia; ano++) {
          var candidata = dataAniversarioNoAno(aniversario, ano);
          var diffDias = Math.round((candidata - hoje) / 86400000);
          if (diffDias >= 0 && diffDias < 7) ocorrencia = candidata;
        }
        if (!ocorrencia) return;
      } else {
        if (aniversario.mes !== hoje.getMonth() + 1) return;
        ocorrencia = dataAniversarioNoAno(aniversario, hoje.getFullYear());
      }
      vistos[chave] = true;
      resultado.push(Object.assign({}, cliente, {
        cliente: nome,
        aniversario: aniversario,
        aniversarioTexto: String(aniversario.dia).padStart(2, "0") + "/" +
          String(aniversario.mes).padStart(2, "0"),
        ocorrenciaIso: isoData(ocorrencia)
      }));
    });
    return resultado.sort(function (a, b) {
      return a.ocorrenciaIso < b.ocorrenciaIso ? -1 : a.ocorrenciaIso > b.ocorrenciaIso ? 1 : 0;
    });
  }

  /* Parabéns com convite. Só menciona benefício se o dono configurou um
   * texto; sem configuração, nenhum desconto é prometido. */
  function mensagemAniversario(cliente, negocio, config) {
    var c = normalizarConfig(config);
    var nome = String((cliente && (cliente.cliente || cliente.nome)) || "").trim();
    var texto = "Feliz aniversário" + (nome ? ", " + nome : "") + "! 🎉 " +
      "A equipe da " + negocio + " deseja um dia lindo para você. " +
      "Que tal comemorar cuidando de você? ";
    if (c.aniversarioBeneficio) {
      texto += "Neste mês do seu aniversário, você tem: " + c.aniversarioBeneficio + ". ";
    }
    return texto + "Responda esta mensagem e a gente encontra um horário que caiba no seu dia.";
  }

  /* ---------- Lista de espera e encaixe ---------- */

  function dataValidaIso(texto) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto || ""));
    if (!m) return false;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 &&
      d.getDate() === Number(m[3]);
  }

  function horarioValido(texto) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(texto || ""));
    return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59;
  }

  /* Mesma validação do agendamento: nome, WhatsApp com DDD, recusa de
   * número parecido com cartão e aniversário opcional dia/mês. */
  function validarEntradaListaEspera(entrada) {
    var e = entrada || {};
    var nome = String(e.cliente || e.nome || "").trim();
    if (nome.length < 2) return { ok: false, erro: "Informe seu nome." };
    if (pareceCartao(nome) || pareceCartao(e.obs || "")) {
      return { ok: false, erro: "Não informe número de cartão aqui. O sinal é pago por Pix ou na página segura da operadora." };
    }
    var fone = validarWhatsApp(e.whatsapp);
    if (!fone.ok) return { ok: false, erro: fone.erro };
    if (!String(e.servico || "").trim() || !String(e.profissionalId || "").trim() ||
        !String(e.profissional || "").trim()) {
      return { ok: false, erro: "Escolha serviço e profissional." };
    }
    if (!dataValidaIso(e.data)) return { ok: false, erro: "Escolha a data desejada." };
    if (!horarioValido(e.horario)) return { ok: false, erro: "Escolha o horário desejado." };
    var aniversario = validarAniversario(e.aniversario);
    if (!aniversario.ok) return { ok: false, erro: aniversario.erro };
    return {
      ok: true,
      entrada: Object.assign({}, e, {
        cliente: nome,
        whatsapp: fone.digitos,
        aniversario: aniversario.aniversario,
        status: "aguardando"
      })
    };
  }

  function jaNaListaEspera(lista, entrada) {
    return (lista || []).some(function (item) {
      return item && (item.status === "aguardando" || item.status === "encaixe-oferecido") &&
        somenteDigitos(item.whatsapp) === somenteDigitos(entrada.whatsapp) &&
        item.profissionalId === entrada.profissionalId &&
        item.data === entrada.data && item.horario === entrada.horario;
    });
  }

  /* Compatível com a vaga que abriu: aguardando, mesmo profissional e
   * mesma data, horário desejado dentro da janela configurada em volta
   * do horário liberado e serviço que cabe na duração da vaga (quando
   * as duas durações são conhecidas). */
  function compativelComVaga(item, vaga, config) {
    var c = normalizarConfig(config);
    if (!item || !vaga) return false;
    if (item.status && item.status !== "aguardando") return false;
    if (item.profissionalId !== vaga.profissionalId || item.data !== vaga.data) return false;
    if (!horarioValido(item.horario) || !horarioValido(vaga.horario)) return false;
    if (Math.abs(minutos(item.horario) - minutos(vaga.horario)) > c.listaEsperaJanelaMinutos) return false;
    var duracaoItem = inteiroSeguro(item.duracaoMin, 0);
    var duracaoVaga = inteiroSeguro(vaga.duracaoMin, 0);
    if (duracaoItem > 0 && duracaoVaga > 0 && duracaoItem > duracaoVaga) return false;
    return true;
  }

  /* Primeiro da fila compatível: ordem de entrada (criadoEm, depois a
   * ordem da lista). Quem não combina com esta vaga continua aguardando. */
  function primeiroDaListaEspera(lista, vaga, config) {
    var ordenada = (lista || []).map(function (item, indice) {
      return { item: item, indice: indice };
    }).sort(function (a, b) {
      var ca = String(a.item.criadoEm || ""), cb = String(b.item.criadoEm || "");
      if (ca !== cb) return ca < cb ? -1 : 1;
      return a.indice - b.indice;
    });
    for (var i = 0; i < ordenada.length; i++) {
      if (compativelComVaga(ordenada[i].item, vaga, config)) return ordenada[i].item;
    }
    return null;
  }

  function mensagemListaEspera(entrada, negocio) {
    return "Oi, " + entrada.cliente + "! Você entrou na lista de espera da " + negocio +
      " para " + entrada.servico + " com " + entrada.profissional + ", " +
      entrada.data.split("-").reverse().join("/") + " às " + entrada.horario + ". " +
      "Se abrir um horário compatível, avisamos você por aqui. Nenhum sinal é cobrado para ficar na lista.";
  }

  /* Convite de encaixe: oferece a vaga real que abriu, sem fingir que já
   * está reservada — a confirmação (e o sinal, se houver) vem depois. */
  function mensagemEncaixe(entrada, vaga, negocio, config) {
    var sinal = calcularSinal(entrada.precoCentavos || vaga.precoCentavos, config);
    var texto = "Oi, " + entrada.cliente + "! Abriu um horário na " + negocio + ": " +
      entrada.servico + " com " + entrada.profissional + ", " +
      vaga.data.split("-").reverse().join("/") + " às " + vaga.horario + ". " +
      "Você estava na lista de espera para esse dia — quer esse horário? " +
      "Responda QUERO o quanto antes para confirmarmos, pois a vaga pode ser preenchida.";
    if (sinal > 0) {
      texto += " Para garantir, o sinal é de " + formatarReais(sinal) +
        " (Pix ou link seguro da operadora), abatido no atendimento.";
    }
    return texto;
  }

  /* Promoção ao cancelar: marca o primeiro compatível como
   * "encaixe-oferecido" e devolve a lista nova (a original não muda),
   * quem foi promovido e a mensagem pronta. Sem compatível, nada muda. */
  function promoverListaEspera(lista, vaga, opcoes) {
    var o = opcoes || {};
    var promovido = primeiroDaListaEspera(lista, vaga, o.config);
    if (!promovido) return { lista: (lista || []).slice(), promovido: null, mensagem: null };
    var agoraIso = o.agora ? new Date(o.agora).toISOString() : new Date().toISOString();
    var atualizado = null;
    var novaLista = (lista || []).map(function (item) {
      if (item !== promovido) return item;
      atualizado = Object.assign({}, item, {
        status: "encaixe-oferecido",
        encaixeData: vaga.data,
        encaixeHorario: vaga.horario,
        encaixeDuracaoMin: vaga.duracaoMin || item.duracaoMin,
        encaixeReservaCanceladaId: vaga.id || null,
        encaixeOferecidoEm: agoraIso
      });
      return atualizado;
    });
    return {
      lista: novaLista,
      promovido: atualizado,
      mensagem: mensagemEncaixe(atualizado, vaga, o.negocio || "Studio Vitta", o.config)
    };
  }

  function resumoListaEspera(lista) {
    var itens = lista || [];
    return {
      aguardando: itens.filter(function (i) { return i && (!i.status || i.status === "aguardando"); }).length,
      encaixeOferecido: itens.filter(function (i) { return i && i.status === "encaixe-oferecido"; }).length,
      encaixados: itens.filter(function (i) { return i && i.status === "encaixado"; }).length
    };
  }

  var api = {
    CONFIG_PADRAO: CONFIG_PADRAO,
    normalizarConfig: normalizarConfig,
    calcularSinal: calcularSinal,
    formatarReais: formatarReais,
    validarWhatsApp: validarWhatsApp,
    escaparHtml: escaparHtml,
    pareceCartao: pareceCartao,
    haConflito: haConflito,
    avaliarRemarcacao: avaliarRemarcacao,
    agendaLembretes: agendaLembretes,
    mensagemLembrete: mensagemLembrete,
    mensagemConfirmacao: mensagemConfirmacao,
    resumoDoDia: resumoDoDia,
    validarAniversario: validarAniversario,
    aniversariantes: aniversariantes,
    mensagemAniversario: mensagemAniversario,
    validarEntradaListaEspera: validarEntradaListaEspera,
    jaNaListaEspera: jaNaListaEspera,
    compativelComVaga: compativelComVaga,
    primeiroDaListaEspera: primeiroDaListaEspera,
    mensagemListaEspera: mensagemListaEspera,
    mensagemEncaixe: mensagemEncaixe,
    promoverListaEspera: promoverListaEspera,
    resumoListaEspera: resumoListaEspera
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.AgendaCore = api;
})(typeof window !== "undefined" ? window : globalThis);
