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
    expiraReservaMinutos: 30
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
    resumoDoDia: resumoDoDia
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.AgendaCore = api;
})(typeof window !== "undefined" ? window : globalThis);
