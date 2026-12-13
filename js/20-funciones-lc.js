// Funciones traídas del sistema de referencia (dic 2026): diagnóstico, planilla general,
// WhatsApp grupal, huella nueva, ganancia neta y cobro de deuda por fiados más viejos.
(function () {
"use strict";
const PFX = window.FLC_PFX || "app";
const K = n => PFX + "_" + n;
const leer = (n, def) => {
  try {
    const v = JSON.parse(localStorage.getItem(K(n)));
    return v == null ? def : v;
  } catch {
    return def;
  }
};
const guardar = (n, v) => {
  try {
    localStorage.setItem(K(n), JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
window.flcLeer = leer;
window.flcGuardar = guardar;
const irA = p => window._flcIrA && window._flcIrA(p);
function FlcDiagnostico({
  onVolver
}) {
  const get = () => window.flcGetErrores ? window.flcGetErrores() : [];
  const [errores, setErrores] = React.useState(get);
  const refrescar = () => setErrores(get());
  return React.createElement("div", {
    style: s.screen
  }, React.createElement(HeaderApp, {
    titulo: "🩺 Diagnóstico",
    onVolver: onVolver
  }), React.createElement("div", {
    style: {
      padding: "10px 14px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginBottom: 10
    }
  }, React.createElement("button", {
    style: {
      ...s.btn,
      flex: 1
    },
    onClick: refrescar
  }, "↻ Refrescar"), React.createElement("button", {
    style: {
      ...s.btnDanger,
      flex: 1
    },
    onClick: () => {
      if (!window.confirm("¿Vaciar el registro de errores?")) return;
      if (window.flcLimpiarErrores) window.flcLimpiarErrores();
      refrescar();
    }
  }, "Vaciar registro")), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--color-text-tertiary)",
      marginBottom: 10,
      lineHeight: 1.4
    }
  }, "Se guardan los últimos 50 errores de este celular. No se mandan a ningún lado: sirven para que soporte vea qué falló."), !errores.length && React.createElement("div", {
    style: {
      color: "var(--color-text-secondary)",
      fontSize: 14,
      padding: "20px 0",
      textAlign: "center"
    }
  }, "✅ Sin errores registrados."), errores.map((e, i) => React.createElement("div", {
    key: i,
    style: {
      ...s.card,
      margin: "0 0 8px",
      padding: "10px 12px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      gap: 8
    }
  }, React.createElement("span", {
    style: {
      fontSize: 12,
      color: "var(--color-text-danger)",
      fontWeight: 600
    }
  }, e.contexto || "error"), React.createElement("span", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)"
    }
  }, e.fecha)), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--color-text-primary)",
      margin: "3px 0",
      wordBreak: "break-word"
    }
  }, e.mensaje), e.stack && React.createElement("details", null, React.createElement("summary", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      cursor: "pointer"
    }
  }, "Detalle técnico"), React.createElement("pre", {
    style: {
      fontSize: 10,
      color: "var(--color-text-secondary)",
      whiteSpace: "pre-wrap",
      marginTop: 4
    }
  }, e.stack))))));
}
window.FlcDiagnostico = FlcDiagnostico;
function flcDiasConPlanilla(planillas, fecha, repartoId) {
  const out = [];
  const resto = repartoId ? `${fecha}_${repartoId}` : fecha;
  Object.keys(planillas || {}).forEach(k => {
    const i = k.indexOf("_");
    if (i < 0 || k.slice(i + 1) !== resto) return;
    const dia = k.slice(0, i);
    if (!out.includes(dia)) out.push(dia);
  });
  const orden = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  return out.sort((a, b) => orden.indexOf(a) - orden.indexOf(b));
}
window.flcDiasConPlanilla = flcDiasConPlanilla;
function sumarCobros(lista) {
  const efectivo = lista.filter(v => v.pago === "contado" || v.pago === "mixto").reduce((a, v) => a + (v.pago === "mixto" ? Number(v.montoEfec) || 0 : (v.pagadoNum != null ? v.pagadoNum : v.neto) || 0), 0);
  const transBruto = lista.filter(v => v.pago === "transferencia" || v.pago === "mixto").reduce((a, v) => a + (v.pago === "mixto" ? Number(v.montoTrans) || 0 : (v.pagadoNum != null ? v.pagadoNum : v.neto) || 0), 0);
  const trans = transBruto - Math.round(transBruto * 0.025);
  const fiado = lista.filter(v => v.pago === "fiado").reduce((a, v) => a + (v.neto || 0), 0);
  const entregas = lista.filter(v => !v._esCobro).length;
  return {
    efectivo,
    trans,
    fiado,
    entregas,
    total: efectivo + trans
  };
}
function flcResumenGeneral({
  fecha,
  dias,
  ventas,
  clientes,
  planillas,
  repartoId,
  multi
}) {
  const cli = new Map((clientes || []).map(c => [c.id, c]));
  const delReparto = v => !multi || !repartoId || (cli.get(v.clienteId) || {}).repartoId === repartoId;
  const delDia = (ventas || []).filter(v => v.fechaKey === fecha && !v._esMixtoTrans && delReparto(v));
  const diaDe = v => (cli.get(v.clienteId) || {}).dia;
  const porDia = dias.map(d => {
    const propias = delDia.filter(v => multi ? v.dia === d : diaDe(v) === d);
    return {
      dia: d,
      ...sumarCobros(propias)
    };
  });
  let extras;
  if (multi) {
    extras = [];
  } else {
    const conPlanillaIniciada = d => !!((planillas || {})[`${d}_${fecha}`] || {}).iniciado;
    extras = delDia.filter(v => !dias.includes(diaDe(v)) && !conPlanillaIniciada(diaDe(v)));
  }
  const extra = sumarCobros(extras);
  const total = [...porDia, extra].reduce((a, r) => ({
    efectivo: a.efectivo + r.efectivo,
    trans: a.trans + r.trans,
    fiado: a.fiado + r.fiado,
    entregas: a.entregas + r.entregas,
    total: a.total + r.total
  }), {
    efectivo: 0,
    trans: 0,
    fiado: 0,
    entregas: 0,
    total: 0
  });
  return {
    porDia,
    extra,
    total
  };
}
window.flcResumenGeneral = flcResumenGeneral;
function FlcPlanillaGeneral({
  fecha,
  planillas,
  ventas,
  clientes,
  repartoId,
  multi,
  onVerPlanilla,
  onVolver
}) {
  const dias = flcDiasConPlanilla(planillas, fecha, repartoId);
  const {
    porDia,
    extra,
    total
  } = flcResumenGeneral({
    fecha,
    dias,
    ventas,
    clientes,
    planillas,
    repartoId,
    multi
  });
  let fechaFmt = fecha;
  try {
    fechaFmt = new Date(fecha + "T12:00:00").toLocaleDateString("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "long"
    });
  } catch {}
  const linea = (lbl, val, color) => React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "2px 0"
    }
  }, React.createElement("span", {
    style: {
      color: "var(--color-text-secondary)"
    }
  }, lbl), React.createElement("span", {
    style: {
      color: color || "var(--color-text-primary)",
      fontWeight: 500
    }
  }, val));
  return React.createElement("div", {
    style: s.screen
  }, React.createElement(HeaderApp, {
    titulo: "📊 Planilla general",
    onVolver: onVolver
  }), React.createElement("div", {
    style: {
      padding: "10px 14px 0",
      fontSize: 13,
      color: "var(--color-text-secondary)",
      textTransform: "capitalize"
    }
  }, fechaFmt, " · ", dias.join(" + ")), React.createElement("div", {
    style: {
      ...s.card,
      background: "var(--color-background-tertiary)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--color-text-secondary)"
    }
  }, "Total combinado cobrado"), React.createElement("div", {
    style: {
      fontSize: 26,
      fontWeight: 600,
      color: "var(--color-text-primary)",
      margin: "2px 0 6px"
    }
  }, fmt(total.total)), linea("Entregas", total.entregas), linea("Efectivo", fmt(total.efectivo)), linea("Transferencias (neto)", fmt(total.trans), "#5daaff"), total.fiado > 0 && linea("Fiado", fmt(total.fiado), "var(--color-text-warning)")), porDia.map(r => React.createElement("div", {
    key: r.dia,
    style: {
      ...s.card,
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "10px 14px"
    }
  }, React.createElement("div", null, React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)"
    }
  }, r.dia), React.createElement("div", {
    style: {
      fontSize: 12.5,
      color: "var(--color-text-secondary)",
      marginTop: 2
    }
  }, r.entregas, " entregas · ", fmt(r.total), r.fiado > 0 ? ` · fiado ${fmt(r.fiado)}` : "")), React.createElement("button", {
    style: s.btn,
    onClick: () => onVerPlanilla(r.dia)
  }, "Ver →"))), (extra.entregas > 0 || extra.total > 0 || extra.fiado > 0) && React.createElement("div", {
    style: {
      ...s.card,
      padding: "10px 14px"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)"
    }
  }, "Clientes de otros días"), React.createElement("div", {
    style: {
      fontSize: 12.5,
      color: "var(--color-text-secondary)",
      marginTop: 2
    }
  }, extra.entregas, " entregas · ", fmt(extra.total), extra.fiado > 0 ? ` · fiado ${fmt(extra.fiado)}` : "", " · contados una sola vez")));
}
window.FlcPlanillaGeneral = FlcPlanillaGeneral;
function FlcBotonGeneral({
  planillas,
  fecha,
  repartoId,
  onIr
}) {
  if (flcDiasConPlanilla(planillas, fecha, repartoId).length < 2) return null;
  return React.createElement("span", {
    role: "button",
    onClick: e => {
      e.stopPropagation();
      onIr();
    },
    style: {
      fontSize: 10.5,
      padding: "2px 7px",
      borderRadius: 6,
      background: "rgba(93,170,255,0.15)",
      color: "#5daaff",
      cursor: "pointer",
      border: "1px solid #5daaff",
      fontWeight: 600
    }
  }, "📊 General");
}
window.FlcBotonGeneral = FlcBotonGeneral;
function saludo() {
  if (typeof saludoSegunHora === "function") return saludoSegunHora();
  const h = new Date().getHours();
  return h >= 6 && h < 12 ? "Buen día" : h >= 12 && h < 20 ? "Buenas tardes" : "Buenas noches";
}
function FlcBotonWA({
  activo,
  onClick
}) {
  return React.createElement("button", {
    style: {
      ...s.btn,
      fontSize: 11,
      padding: "3px 10px",
      background: activo ? "#1D9E75" : "var(--color-background-tertiary)",
      color: activo ? "#fff" : "var(--color-text-secondary)",
      border: activo ? "none" : "0.5px solid var(--color-border-secondary)"
    },
    onClick: onClick
  }, activo ? "✕ Cancelar selección" : "📲 WhatsApp grupal");
}
window.FlcBotonWA = FlcBotonWA;
function FlcCasillaWA({
  marcado,
  onClick
}) {
  return React.createElement("div", {
    onClick: e => {
      e.stopPropagation();
      onClick();
    },
    style: {
      width: 22,
      height: 22,
      flexShrink: 0,
      marginTop: 2,
      borderRadius: 5,
      border: marcado ? "none" : "1.5px solid var(--color-border-secondary)",
      background: marcado ? "#1D9E75" : "transparent",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 13,
      color: "#fff",
      cursor: "pointer"
    }
  }, marcado ? "✓" : "");
}
window.FlcCasillaWA = FlcCasillaWA;
function FlcBarraWA({
  cantidad,
  totalVisibles,
  onMarcarTodos,
  onEnviar
}) {
  const [mensaje, setMensaje] = React.useState(() => `${saludo()}, {nombre}! `);
  const ok = mensaje.replace("{nombre}", "").replace(/[!,\s]/g, "").length > saludo().replace(/\s/g, "").length;
  return React.createElement("div", {
    style: {
      position: "fixed",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1500,
      background: "var(--color-background-secondary)",
      borderTop: "1px solid var(--color-border-secondary)",
      boxShadow: "0 -4px 16px rgba(0,0,0,0.4)",
      padding: "10px 14px calc(10px + env(safe-area-inset-bottom))"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 6
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      fontWeight: 600,
      color: "var(--color-text-primary)"
    }
  }, "📲 ", cantidad, " cliente", cantidad === 1 ? "" : "s"), totalVisibles > cantidad && React.createElement("button", {
    style: {
      ...s.btn,
      fontSize: 11,
      padding: "3px 10px"
    },
    onClick: onMarcarTodos
  }, "Marcar los ", totalVisibles, " de la lista")), React.createElement("textarea", {
    style: {
      ...s.input,
      minHeight: 56,
      resize: "vertical",
      fontSize: 14,
      marginBottom: 4
    },
    value: mensaje,
    onChange: e => setMensaje(e.target.value),
    placeholder: "Mensaje para todos"
  }), React.createElement("p", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      margin: "0 0 8px"
    }
  }, "{nombre}", " se cambia por el nombre de cada cliente."), React.createElement("button", {
    style: {
      ...s.btnPrimary,
      width: "100%",
      opacity: ok && cantidad ? 1 : 0.5
    },
    disabled: !ok || !cantidad,
    onClick: () => ok && cantidad && onEnviar(mensaje.trim())
  }, "📲 Empezar envío (", cantidad, ")"));
}
window.FlcBarraWA = FlcBarraWA;
function FlcEnvioWA({
  envio,
  onSiguiente,
  onCerrar
}) {
  const {
    mensaje,
    cola,
    indice
  } = envio;
  const cliente = cola[indice];
  const tel = String(cliente && cliente.telefono || "").replace(/\D/g, "");
  const texto = (mensaje || "").split("{nombre}").join(cliente && cliente.nombre || "");
  const href = tel ? `https://wa.me/54${tel}?text=${encodeURIComponent(texto)}` : null;
  const ultimo = indice + 1 >= cola.length;
  return React.createElement("div", {
    style: {
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.75)",
      zIndex: 2000,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 20
    }
  }, React.createElement("div", {
    style: {
      ...s.card,
      maxWidth: 380,
      width: "100%",
      margin: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--color-text-tertiary)",
      marginBottom: 2
    }
  }, "Cliente ", indice + 1, " de ", cola.length), React.createElement("div", {
    style: {
      fontSize: 17,
      fontWeight: 600,
      color: "var(--color-text-primary)",
      marginBottom: 10
    }
  }, cliente && cliente.nombre || "—"), !href ? React.createElement("p", {
    style: {
      fontSize: 13,
      color: "var(--color-text-warning)",
      marginBottom: 14
    }
  }, "⚠️ Este cliente no tiene teléfono cargado. Tocá \"Siguiente\" para seguir.") : React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      background: "var(--color-background-tertiary)",
      borderRadius: 10,
      padding: "10px 12px",
      fontSize: 13,
      color: "var(--color-text-secondary)",
      whiteSpace: "pre-wrap",
      marginBottom: 12
    }
  }, texto), React.createElement("a", {
    href: href,
    target: "_blank",
    rel: "noopener noreferrer",
    style: {
      ...s.btnPrimary,
      display: "block",
      textAlign: "center",
      textDecoration: "none",
      marginBottom: 10,
      background: "#1D9E75"
    }
  }, "📲 Abrir WhatsApp")), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    style: {
      ...s.btn,
      flex: 1
    },
    onClick: onCerrar
  }, "✕ Cancelar"), React.createElement("button", {
    style: {
      ...s.btnPrimary,
      flex: 1
    },
    onClick: onSiguiente
  }, ultimo ? "✓ Terminar" : "Siguiente ▶"))));
}
window.FlcEnvioWA = FlcEnvioWA;
const BIO_ON = K("bio2_on");
const VIEJA = "sr_bio_cred";
const bioSoportadoF = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
const bioNueva = () => {
  try {
    return localStorage.getItem(BIO_ON) === "1";
  } catch {
    return false;
  }
};
const bioVieja = () => {
  try {
    return !!localStorage.getItem(VIEJA);
  } catch {
    return false;
  }
};
const b64ABuf = b64 => {
  const x = atob(b64);
  const u = new Uint8Array(x.length);
  for (let i = 0; i < x.length; i++) u[i] = x.charCodeAt(i);
  return u.buffer;
};
async function bioRegistrarNueva() {
  if (!bioSoportadoF()) throw new Error("no_soportado");
  const nombre = PFX === "mul" ? "Sistema de Reparto Múltiple" : "Sistema de Reparto";
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: {
        name: nombre,
        id: location.hostname
      },
      user: {
        id: new TextEncoder().encode("reparto-" + PFX),
        name: nombre,
        displayName: nombre
      },
      pubKeyCredParams: [{
        type: "public-key",
        alg: -7
      }, {
        type: "public-key",
        alg: -257
      }],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required"
      },
      timeout: 60000,
      attestation: "none"
    }
  });
  if (!cred) throw new Error("cancelado");
  localStorage.setItem(BIO_ON, "1");
  try {
    localStorage.removeItem("sr_bio_no");
  } catch {}
  return true;
}
async function bioVerificarNueva() {
  const publicKey = {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rpId: location.hostname,
    userVerification: "required",
    timeout: 60000
  };
  if (!bioNueva() && bioVieja()) {
    delete publicKey.rpId;
    publicKey.allowCredentials = [{
      type: "public-key",
      id: b64ABuf(localStorage.getItem(VIEJA))
    }];
  }
  const r = await navigator.credentials.get({
    publicKey
  });
  return !!r;
}
window.bioEnrolado = () => bioNueva() || bioVieja();
window.bioRegistrar = bioRegistrarNueva;
window.srBioRegistrar = bioRegistrarNueva;
window.bioVerificar = bioVerificarNueva;
window.srBioVerificar = bioVerificarNueva;
window.flcBioApagar = () => {
  try {
    localStorage.removeItem(BIO_ON);
  } catch {}
};
function pendientesDe(ventas, clienteId) {
  return (ventas || []).filter(v => v.clienteId === clienteId && v.pago === "fiado" && !v._esCobro && !v._esAjuste && !v._esCambio && !v._pagada).sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
}
function flcAplicarCobro(prev, nuevo, monto, saldoAntes) {
  const base = Array.isArray(prev) ? prev : [];
  let restante = Math.round(Number(monto) || 0);
  if (!nuevo || restante <= 0) return nuevo ? [...base, nuevo] : base;
  if (saldoAntes == null) {
    const c = (window._flcClientes || []).find(x => x.id === nuevo.clienteId);
    saldoAntes = c ? Number(c.saldo) || 0 : null;
  }
  const pend = pendientesDe(base, nuevo.clienteId);
  const debeDe = v => Math.max(0, (Number(v.neto) || 0) - (Number(v._montoPagadoAcum) || 0));
  const totalPend = pend.reduce((a, v) => a + debeDe(v), 0);
  let saltear = saldoAntes == null ? 0 : Math.max(0, totalPend - Math.max(0, -saldoAntes));
  const cambios = {};
  const montosAplicados = {};
  const ids = [];
  for (const v of pend) {
    if (restante <= 0) break;
    let debe = debeDe(v);
    if (debe <= 0) continue;
    if (saltear > 0) {
      const s0 = Math.min(saltear, debe);
      saltear -= s0;
      debe -= s0;
      if (debe <= 0) continue;
    }
    const aplica = Math.min(restante, debe);
    const acum = (Number(v._montoPagadoAcum) || 0) + aplica;
    cambios[v.id] = {
      _montoPagadoAcum: acum,
      _pagada: acum >= (Number(v.neto) || 0),
      _upd: Date.now()
    };
    montosAplicados[v.id] = aplica;
    ids.push(v.id);
    restante -= aplica;
  }
  const out = base.map(v => cambios[v.id] ? {
    ...v,
    ...cambios[v.id]
  } : v);
  out.push(ids.length ? {
    ...nuevo,
    _ventasSaldadas: ids,
    _montosAplicados: montosAplicados
  } : nuevo);
  return out;
}
window.flcAplicarCobro = flcAplicarCobro;
function flcRevertirCobro(ventas, montos) {
  if (!montos) return ventas;
  return (ventas || []).map(v => {
    const a = Number(montos[v.id]) || 0;
    if (a <= 0) return v;
    const acum = Math.max(0, (Number(v._montoPagadoAcum) || 0) - a);
    return {
      ...v,
      _montoPagadoAcum: acum,
      _pagada: acum > 0 && acum >= (Number(v.neto) || 0),
      _upd: Date.now()
    };
  });
}
window.flcRevertirCobro = flcRevertirCobro;
window.flcReaplicarBorradas = (ventas, borradas) => {
  let out = ventas;
  (borradas || []).forEach(b => {
    if (!b._montosAplicados) return;
    out = out.map(v => {
      const a = Number(b._montosAplicados[v.id]) || 0;
      if (a <= 0) return v;
      const acum = (Number(v._montoPagadoAcum) || 0) + a;
      return {
        ...v,
        _montoPagadoAcum: acum,
        _pagada: acum >= (Number(v.neto) || 0),
        _upd: Date.now()
      };
    });
  });
  return out;
};
window.flcMontoYaCobrado = (v, pagoNuevo) => {
  if (!v || v.pago !== "fiado" || pagoNuevo === "fiado") return 0;
  return Number(v._montoPagadoAcum) || 0;
};
window.flcTextoFiado = v => {
  if (!v || v.pago !== "fiado" || v._esCobro) return "";
  if (v._pagada) return " · ✓ Pagada";
  const acum = Number(v._montoPagadoAcum) || 0;
  if (acum > 0) return ` · pagó ${fmt(acum)}, debe ${fmt((Number(v.neto) || 0) - acum)}`;
  return "";
};
const HISTORICO_PRE_APP = {};
const DIAS_POR_FRECUENCIA_VEHICULO = {
  semana: 7,
  mes: 30.44,
  año: 365.25
};
function haversineKm(lat1, lng1, lat2, lng2) {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return 0;
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function calcularKmDelDia(fechaKey, ventas, clientes, casaUbicacion) {
  const ventasDia = (ventas || []).filter(v => v.fechaKey === fechaKey && !v._esCobro && !v._esAjuste && !v._esAjusteEnvases && !v._esCambio && !v._esMixtoTrans);
  if (!ventasDia.length) return {
    km: 0,
    clientesContados: 0,
    clientesSinUbicacion: 0,
    visitas: 0
  };
  const porCliente = {};
  ventasDia.forEach(v => {
    const h = v.hora || "00:00";
    if (!porCliente[v.clienteId] || h < porCliente[v.clienteId].hora) {
      porCliente[v.clienteId] = {
        clienteId: v.clienteId,
        hora: h
      };
    }
  });
  const orden = Object.values(porCliente).sort((a, b) => a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0);
  let sinUbic = 0;
  let puntos = [];
  orden.forEach(o => {
    const c = (clientes || []).find(c => c.id === o.clienteId);
    if (c && c.lat != null && c.lng != null) puntos.push({
      lat: c.lat,
      lng: c.lng
    });else sinUbic++;
  });
  if (casaUbicacion && casaUbicacion.lat != null && casaUbicacion.lng != null && puntos.length) {
    puntos = [{
      lat: casaUbicacion.lat,
      lng: casaUbicacion.lng
    }, ...puntos, {
      lat: casaUbicacion.lat,
      lng: casaUbicacion.lng
    }];
  }
  let km = 0;
  for (let i = 1; i < puntos.length; i++) km += haversineKm(puntos[i - 1].lat, puntos[i - 1].lng, puntos[i].lat, puntos[i].lng);
  return {
    km: Math.round(km * 10) / 10,
    clientesContados: orden.length - sinUbic,
    clientesSinUbicacion: sinUbic,
    visitas: orden.length
  };
}
function calcularGastoVehiculoDelDia(costosVehiculo, kmDelDia) {
  const detalle = [];
  let totalBase = 0;
  (costosVehiculo || []).forEach(item => {
    if (item.tipo === "porcentaje") return;
    let monto = 0;
    if (item.frecuencia === "km") {
      monto = (Number(item.monto) || 0) * kmDelDia;
    } else {
      const dias = DIAS_POR_FRECUENCIA_VEHICULO[item.frecuencia] || 0;
      const repite = Number(item.repiteCada) || 1;
      monto = dias > 0 ? (Number(item.monto) || 0) / (repite * dias) : 0;
    }
    monto = Math.round(monto);
    detalle.push({
      ...item,
      montoDia: monto
    });
    totalBase += monto;
  });
  (costosVehiculo || []).forEach(item => {
    if (item.tipo !== "porcentaje") return;
    const monto = Math.round(totalBase * (Number(item.porcentaje) || 0) / 100);
    detalle.push({
      ...item,
      montoDia: monto
    });
  });
  const total = detalle.reduce((a, d) => a + d.montoDia, 0);
  return {
    detalle,
    total
  };
}
function factorBultoPorNombre(nombre) {
  if (!nombre) return 0;
  const n = String(nombre).toLowerCase();
  if (n.includes("20")) return 1.5;
  if (n.includes("10")) return 1;
  if (n.includes("sif") || n.includes("soda")) return 1 / 6;
  return 1;
}
function bultosDeDetalle(detalle) {
  const det = Array.isArray(detalle) ? detalle : Object.values(detalle || {});
  return det.reduce((a, d) => a + (Number(d.cantidad) || 0) * factorBultoPorNombre(d.nombre), 0);
}
const DIAS_SEMANA_TODAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
function diaSemanaDeFecha(fechaKey) {
  const [y, m, d] = fechaKey.split("-").map(Number);
  return DIAS_SEMANA_TODAS[new Date(y, m - 1, d).getDay()];
}
function promedioDiasEntreCobros(ventas) {
  const porCliente = {};
  (ventas || []).forEach(v => {
    if (v._esCobro && v.clienteId != null && v.fechaKey) {
      (porCliente[v.clienteId] = porCliente[v.clienteId] || []).push(v.fechaKey);
    }
  });
  const gaps = [];
  Object.values(porCliente).forEach(fechas => {
    const ordenadas = [...new Set(fechas)].sort();
    for (let i = 1; i < ordenadas.length; i++) {
      const dias = Math.round((new Date(ordenadas[i]) - new Date(ordenadas[i - 1])) / 86400000);
      if (dias > 0) gaps.push(dias);
    }
  });
  if (!gaps.length) return null;
  return gaps.reduce((a, b) => a + b, 0) / gaps.length;
}
function calcularDatosDelDia(fechaKey, ventas, clientes, costosVehiculo, casaUbicacion) {
  const ventasReales = (ventas || []).filter(v => v.fechaKey === fechaKey && !v._esCobro && !v._esAjuste && !v._esAjusteEnvases && !v._esCambio && !v._esMixtoTrans);
  const totalVendido = ventasReales.reduce((a, v) => a + (v.neto || 0), 0);
  const totalCostoLlenado = ventasReales.reduce((a, v) => a + (v.costo || 0), 0);
  const gananciaBruta = ventasReales.reduce((a, v) => a + (v.ganancia || 0), 0);
  const totalBultos = ventasReales.reduce((a, v) => a + bultosDeDetalle(v.detalle), 0);
  const {
    km,
    clientesContados,
    clientesSinUbicacion,
    visitas
  } = calcularKmDelDia(fechaKey, ventas, clientes, casaUbicacion);
  const {
    detalle,
    total: gastoVehiculo
  } = calcularGastoVehiculoDelDia(costosVehiculo, km);
  const gananciaNeta = gananciaBruta - gastoVehiculo;
  return {
    fechaKey,
    totalVendido,
    totalCostoLlenado,
    gananciaBruta,
    km,
    clientesContados,
    clientesSinUbicacion,
    visitas,
    detalleCostos: detalle,
    gastoVehiculo,
    gananciaNeta,
    totalBultos,
    pctBruto: totalVendido > 0 ? Math.round(gananciaBruta / totalVendido * 100) : 0,
    pctNeto: totalVendido > 0 ? Math.round(gananciaNeta / totalVendido * 100) : 0,
    kmPorCliente: visitas > 0 ? km / visitas : 0
  };
}
function hoyKey() {
  return new Date(Date.now() - 3 * 60 * 60 * 1000).toLocaleDateString("en-CA");
}
function sumarDiasKey(fechaKey, delta) {
  const [y, m, d] = fechaKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
function fechaLegible(fechaKey) {
  const [y, m, d] = fechaKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short"
  });
}
function diasDelMesHasta(mesKey, tope) {
  const [y, m] = mesKey.split("-").map(Number);
  const ultimoDia = new Date(y, m, 0).getDate();
  const topeKey = tope < `${mesKey}-01` ? null : tope;
  const dias = [];
  for (let d = 1; d <= ultimoDia; d++) {
    const k = `${mesKey}-${String(d).padStart(2, "0")}`;
    if (k > tope) break;
    dias.push(k);
  }
  return dias;
}
function nombreMesLegible(mesKey) {
  const [y, m] = mesKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric"
  });
}
function nombreSoloMes(mesKey) {
  const [y, m] = mesKey.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-AR", {
    month: "long"
  });
}
function FlcGananciaNetaInner({
  ventas,
  clientes,
  costosVehiculo,
  casaUbicacion,
  zonasReparto,
  onVolver,
  onConfigurar
}) {
  const hoy = hoyKey();
  const [vista, setVista] = React.useState("dia");
  const [diaSel, setDiaSel] = React.useState(hoy);
  const [mesSel, setMesSel] = React.useState(diaSel.slice(0, 7));
  const [mesZona, setMesZona] = React.useState(diaSel.slice(0, 7));
  const [diaSemanaSel, setDiaSemanaSel] = React.useState(null);
  const [objetivoInput, setObjetivoInput] = React.useState(() => {
    try {
      return localStorage.getItem(K("objetivo_neto_v1")) || "";
    } catch {
      return "";
    }
  });
  const [diasRepartoInput, setDiasRepartoInput] = React.useState(() => {
    try {
      return localStorage.getItem(K("objetivo_dias_semana_v1")) || "";
    } catch {
      return "";
    }
  });
  const [simBultosInput, setSimBultosInput] = React.useState(() => {
    try {
      return localStorage.getItem(K("sim_bultos_v1")) || "";
    } catch {
      return "";
    }
  });
  const sinConfigurar = !costosVehiculo || !costosVehiculo.length;
  const [archivoVentas, setArchivoVentas] = React.useState(null);
  const [cargandoArchivo, setCargandoArchivo] = React.useState(false);
  React.useEffect(() => {
    if (archivoVentas !== null || !window._flcColDatos) return;
    setCargandoArchivo(true);
    window._flcColDatos().where(firebase.firestore.FieldPath.documentId(), ">=", "archivo_ventas_").where(firebase.firestore.FieldPath.documentId(), "<", "archivo_ventas_~").get().then(snap => {
      const todas = [];
      snap.forEach(doc => {
        const d = doc.data() && doc.data().d;
        if (Array.isArray(d)) todas.push(...d);
      });
      setArchivoVentas(todas);
    }).catch(e => {
      console.warn("No se pudo traer el archivo de ventas:", e);
      setArchivoVentas([]);
    }).finally(() => setCargandoArchivo(false));
  }, []);
  const ventasConArchivo = React.useMemo(() => {
    if (!archivoVentas || !archivoVentas.length) return ventas;
    const idsLocales = new Set(ventas.map(v => String(v.id)));
    return ventas.concat(archivoVentas.filter(v => !idsLocales.has(String(v.id))));
  }, [ventas, archivoVentas]);
  const datosDia = React.useMemo(() => calcularDatosDelDia(diaSel, ventasConArchivo, clientes, costosVehiculo, casaUbicacion), [diaSel, ventasConArchivo, clientes, costosVehiculo, casaUbicacion]);
  const topeMes = mesSel === hoy.slice(0, 7) ? hoy : `${mesSel}-31`;
  const diasMes = React.useMemo(() => diasDelMesHasta(mesSel, topeMes), [mesSel, topeMes]);
  const filasMes = React.useMemo(() => diasMes.map(k => calcularDatosDelDia(k, ventasConArchivo, clientes, costosVehiculo, casaUbicacion)).filter(d => d.totalVendido > 0 || d.km > 0), [diasMes, ventasConArchivo, clientes, costosVehiculo, casaUbicacion]);
  const promedioKmPorClienteMes = (() => {
    const conVisitas = filasMes.filter(f => f.visitas > 0 && f.fechaKey !== diaSel);
    if (!conVisitas.length) return null;
    return conVisitas.reduce((a, f) => a + f.kmPorCliente, 0) / conVisitas.length;
  })();
  const mostrarAlerta = promedioKmPorClienteMes && datosDia.visitas > 0 && datosDia.kmPorCliente > promedioKmPorClienteMes * 1.3;
  const DIAS_SEMANA_ORDEN = [["Lun", "Lunes"], ["Mar", "Martes"], ["Mié", "Miércoles"], ["Jue", "Jueves"], ["Vie", "Viernes"], ["Sáb", "Sábado"], ["Dom", "Domingo"]];
  const filasDiaSemanaSel = React.useMemo(() => {
    if (!diaSemanaSel) return [];
    const anioDeDiaSel = diaSel.slice(0, 4);
    const topeAnio = anioDeDiaSel === hoy.slice(0, 4) ? hoy : `${anioDeDiaSel}-12-31`;
    const diasDelAnio = [];
    for (let m = 1; m <= 12; m++) {
      const mesKey = `${anioDeDiaSel}-${String(m).padStart(2, "0")}`;
      if (mesKey > topeAnio.slice(0, 7)) break;
      const topeMes = mesKey === topeAnio.slice(0, 7) ? topeAnio : `${mesKey}-31`;
      diasDelAnio.push(...diasDelMesHasta(mesKey, topeMes));
    }
    return diasDelAnio.map(k => calcularDatosDelDia(k, ventasConArchivo, clientes, costosVehiculo, casaUbicacion)).filter(d => (d.totalVendido > 0 || d.km > 0) && diaSemanaDeFecha(d.fechaKey) === diaSemanaSel);
  }, [diaSemanaSel, diaSel, ventasConArchivo, clientes, costosVehiculo, casaUbicacion]);
  const [anioSel, setAnioSel] = React.useState(Number(hoy.slice(0, 4)));
  const mesesDelAnio = React.useMemo(() => {
    const arr = [];
    for (let m = 1; m <= 12; m++) {
      const mesKey = `${anioSel}-${String(m).padStart(2, "0")}`;
      if (mesKey > hoy.slice(0, 7)) break;
      arr.push(mesKey);
    }
    return arr;
  }, [anioSel]);
  const filasAnio = React.useMemo(() => {
    return mesesDelAnio.map(mesKey => {
      const tope = mesKey === hoy.slice(0, 7) ? hoy : `${mesKey}-31`;
      const dias = diasDelMesHasta(mesKey, tope).map(k => calcularDatosDelDia(k, ventasConArchivo, clientes, costosVehiculo, casaUbicacion)).filter(d => d.totalVendido > 0 || d.km > 0);
      const totalVendido = dias.reduce((a, d) => a + d.totalVendido, 0);
      const gananciaBruta = dias.reduce((a, d) => a + d.gananciaBruta, 0);
      const gastoVehiculo = dias.reduce((a, d) => a + d.gastoVehiculo, 0);
      const gananciaNeta = dias.reduce((a, d) => a + d.gananciaNeta, 0);
      const km = dias.reduce((a, d) => a + d.km, 0);
      return {
        mesKey,
        diasConDatos: dias.length,
        km,
        totalVendido,
        gananciaBruta,
        gastoVehiculo,
        gananciaNeta,
        pctNeto: totalVendido > 0 ? Math.round(gananciaNeta / totalVendido * 100) : 0
      };
    }).filter(f => f.diasConDatos > 0);
  }, [mesesDelAnio, ventasConArchivo, clientes, costosVehiculo, casaUbicacion]);
  const irAMes = mesKey => {
    setMesSel(mesKey);
    setVista("mes");
  };
  const irADia = fechaKey => {
    setDiaSel(fechaKey);
    setVista("dia");
  };
  const abrirCompararMes = () => {
    setMesSel(diaSel.slice(0, 7));
    setVista("mes");
  };
  const diaNav = React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      padding: "10px 14px 2px"
    }
  }, React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => irADia(sumarDiasKey(diaSel, -1))
  }, "◀"), React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)",
      textTransform: "capitalize"
    }
  }, fechaLegible(diaSel)), React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => irADia(sumarDiasKey(diaSel, 1))
  }, "▶"));
  const tabBtn = (key, label, onClick) => React.createElement("button", {
    onClick: onClick || (() => setVista(key)),
    style: {
      flex: 1,
      textAlign: "center",
      fontSize: 11.5,
      padding: "8px 2px",
      background: "none",
      border: "none",
      cursor: "pointer",
      color: vista === key ? "#4dd9a0" : "var(--color-text-tertiary)",
      borderBottom: vista === key ? "2px solid #4dd9a0" : "2px solid transparent",
      fontWeight: vista === key ? 700 : 400
    }
  }, label);
  const tabs = React.createElement("div", {
    style: {
      display: "flex",
      gap: 3,
      margin: "6px 14px 10px",
      borderBottom: "1px solid var(--color-border-tertiary)"
    }
  }, tabBtn("dia", "📅 Día", null), tabBtn("mes", "📊 Mes", abrirCompararMes), tabBtn("anio", "📆 Año", () => {
    setAnioSel(Number(diaSel.slice(0, 4)));
    setVista("anio");
  }), tabBtn("zona", "🗺 Zona", () => {
    setMesZona(diaSel.slice(0, 7));
    setVista("zona");
  }), tabBtn("objetivo", "🎯 Objetivo", null), tabBtn("historico", "📜 Histórico", null));
  const chipsDiaSemana = React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      margin: "0 14px 10px",
      flexWrap: "wrap"
    }
  }, DIAS_SEMANA_ORDEN.map(([abrev, full]) => React.createElement("div", {
    key: full,
    onClick: () => setDiaSemanaSel(cur => cur === full ? null : full),
    style: {
      flex: 1,
      minWidth: 38,
      textAlign: "center",
      padding: "7px 0",
      borderRadius: 9,
      border: `1px solid ${diaSemanaSel === full ? "#4dd9a0" : "var(--color-border-tertiary)"}`,
      background: diaSemanaSel === full ? "rgba(77,217,160,0.14)" : "var(--color-background-secondary)",
      color: diaSemanaSel === full ? "#4dd9a0" : "var(--color-text-secondary)",
      fontSize: 12,
      fontWeight: 600,
      cursor: "pointer"
    }
  }, abrev)));
  const gruposDiaSemana = React.useMemo(() => {
    const porMes = {};
    filasDiaSemanaSel.forEach(f => {
      const mk = f.fechaKey.slice(0, 7);
      (porMes[mk] = porMes[mk] || []).push(f);
    });
    return Object.keys(porMes).sort().map(mk => ({
      mesKey: mk,
      filas: porMes[mk],
      totalNeto: porMes[mk].reduce((a, f) => a + f.gananciaNeta, 0)
    }));
  }, [filasDiaSemanaSel]);
  const listaDiaSemana = diaSemanaSel && React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      margin: "0 14px 6px"
    }
  }, `Todos los ${diaSemanaSel} · ${diaSel.slice(0, 4)}`), filasDiaSemanaSel.length === 0 ? React.createElement("div", {
    style: {
      padding: "14px 0",
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay ventas registradas ese día, este año.") : React.createElement(React.Fragment, null, gruposDiaSemana.map(g => React.createElement("div", {
    key: g.mesKey,
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 12,
      fontWeight: 700,
      color: "var(--color-text-primary)",
      textTransform: "capitalize",
      marginBottom: 6
    }
  }, nombreSoloMes(g.mesKey)), React.createElement("table", {
    style: {
      width: "100%",
      borderCollapse: "collapse",
      fontSize: 12.5
    }
  }, React.createElement("tr", null, React.createElement("th", {
    style: {
      textAlign: "left",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Fecha"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Km"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Neto $"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Neto %")), g.filas.map(f => React.createElement("tr", {
    key: f.fechaKey,
    onClick: () => irADia(f.fechaKey),
    style: {
      cursor: "pointer",
      background: f.fechaKey === diaSel ? "rgba(93,170,255,0.12)" : undefined
    }
  }, React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      color: f.fechaKey === diaSel ? "#5daaff" : "var(--color-text-primary)",
      fontWeight: f.fechaKey === diaSel ? 700 : 400
    }
  }, fechaLegible(f.fechaKey), f.fechaKey === diaSel ? " 👁" : ""), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, f.km || "—"), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, fmt(f.gananciaNeta)), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: f.pctNeto >= 0 ? "#4dd9a0" : "#E24B4A"
    }
  }, f.pctNeto, "%")))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      fontWeight: 700,
      marginTop: 8,
      paddingTop: 8,
      borderTop: "1px solid var(--color-border-tertiary)"
    }
  }, React.createElement("span", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, "Total ", nombreSoloMes(g.mesKey)), React.createElement("span", {
    style: {
      color: g.totalNeto >= 0 ? "#4dd9a0" : "#E24B4A"
    }
  }, fmt(g.totalNeto))))), (() => {
    const totalNetaDiaSemana = filasDiaSemanaSel.reduce((a, f) => a + f.gananciaBruta, 0);
    const totalGastoDiaSemana = filasDiaSemanaSel.reduce((a, f) => a + f.gastoVehiculo, 0);
    const totalRealDiaSemana = filasDiaSemanaSel.reduce((a, f) => a + f.gananciaNeta, 0);
    return React.createElement("div", {
      style: {
        ...s.card,
        border: "1px solid #4dd9a0",
        background: "rgba(77,217,160,0.06)"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 11,
        color: "var(--color-text-tertiary)",
        marginBottom: 6
      }
    }, "Total del año — ", diaSemanaSel), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)"
      }
    }, "Ganancia neta total"), React.createElement("span", {
      style: {
        fontSize: 15,
        fontWeight: 500,
        color: "var(--color-text-primary)"
      }
    }, fmt(totalNetaDiaSemana))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)"
      }
    }, "− Gasto vehículo total"), React.createElement("span", {
      style: {
        fontSize: 14,
        color: "#f5b942"
      }
    }, fmt(totalGastoDiaSemana))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "10px 0 2px",
        marginTop: 4,
        borderTop: "1px solid var(--color-border-tertiary)"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14,
        fontWeight: 700,
        color: "var(--color-text-primary)"
      }
    }, "Ganancia real total"), React.createElement("span", {
      style: {
        fontSize: 24,
        fontWeight: 800,
        color: totalRealDiaSemana >= 0 ? "#4dd9a0" : "#E24B4A"
      }
    }, fmt(totalRealDiaSemana))));
  })()));
  const vistaDia = () => React.createElement(React.Fragment, null, diaNav, tabs, chipsDiaSemana, listaDiaSemana, sinConfigurar && React.createElement("div", {
    style: {
      ...s.card,
      textAlign: "center"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--color-text-secondary)",
      marginBottom: 10
    }
  }, "Todavía no cargaste los costos del vehículo (combustible, seguro, etc.)."), React.createElement("button", {
    style: s.btnPrimary,
    onClick: onConfigurar
  }, "⚙️ Cargar costos del vehículo")), !sinConfigurar && datosDia.totalVendido === 0 && React.createElement("div", {
    style: {
      padding: 30,
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay ventas registradas ese día."), !sinConfigurar && datosDia.totalVendido > 0 && React.createElement(React.Fragment, null, React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 8
    }
  }, "Ventas del día"), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 14,
      padding: "4px 0",
      color: "var(--color-text-primary)"
    }
  }, React.createElement("span", null, "Total vendido"), React.createElement("span", null, fmt(datosDia.totalVendido))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "4px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "− Costo de llenado"), React.createElement("span", null, "−", fmt(datosDia.totalCostoLlenado))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 14,
      fontWeight: 700,
      paddingTop: 8,
      marginTop: 4,
      borderTop: "1px solid var(--color-border-tertiary)",
      color: "var(--color-text-primary)"
    }
  }, React.createElement("span", null, "Ganancia bruta"), React.createElement("span", {
    style: {
      color: "#4dd9a0"
    }
  }, datosDia.pctBruto, "% ", React.createElement("span", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      fontWeight: 400
    }
  }, "(", fmt(datosDia.gananciaBruta), ")")))), React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 8
    }
  }, "Gasto vehículo (", datosDia.km, " km · ", datosDia.visitas, " cliente", datosDia.visitas === 1 ? "" : "s", ")"), datosDia.detalleCostos.map(d => React.createElement("div", {
    key: d.id,
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "7px 0",
      borderBottom: "1px solid var(--color-border-tertiary)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--color-text-primary)"
    }
  }, d.nombre), React.createElement("span", {
    style: {
      fontSize: 10.5,
      color: "var(--color-text-secondary)"
    }
  }, d.tipo === "porcentaje" ? `${d.porcentaje}% sobre el gasto vehicular` : `${fmt(d.monto)} / ${d.frecuencia}${d.repiteCada > 1 ? ` cada ${d.repiteCada}` : ""}`)), React.createElement("div", {
    style: {
      textAlign: "right"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 16,
      fontWeight: 800,
      color: "#E24B4A",
      lineHeight: 1.1
    }
  }, datosDia.totalVendido > 0 ? Math.round(d.montoDia / datosDia.totalVendido * 100) : 0, "%"), React.createElement("div", {
    style: {
      fontSize: 10.5,
      color: "var(--color-text-tertiary)"
    }
  }, fmt(d.montoDia))))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 14,
      fontWeight: 700,
      paddingTop: 8,
      marginTop: 4,
      color: "var(--color-text-primary)"
    }
  }, React.createElement("span", null, "Total gasto vehículo"), React.createElement("span", {
    style: {
      color: "#E24B4A"
    }
  }, datosDia.pctBruto - datosDia.pctNeto, "% ", React.createElement("span", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      fontWeight: 400
    }
  }, "(", fmt(datosDia.gastoVehiculo), ")"))), datosDia.clientesSinUbicacion > 0 && React.createElement("div", {
    style: {
      fontSize: 10.5,
      color: "var(--color-text-tertiary)",
      marginTop: 6
    }
  }, "📍 ", datosDia.clientesSinUbicacion, " cliente", datosDia.clientesSinUbicacion === 1 ? "" : "s", " sin ubicación guardada — no entra en el cálculo de km."), mostrarAlerta && React.createElement("div", {
    style: {
      marginTop: 10,
      background: "rgba(239,159,39,0.1)",
      border: "1px solid #EF9F27",
      borderRadius: 10,
      padding: "9px 11px",
      fontSize: 12,
      color: "#f5c777",
      lineHeight: 1.4
    }
  }, "⚠️ Hoy recorriste bastante para los clientes que atendiste (", datosDia.kmPorCliente.toFixed(1), " km por cliente, contra un promedio del mes de ", promedioKmPorClienteMes.toFixed(1), " km) — por eso el gasto vehicular de hoy pesa más que lo normal.")), React.createElement("div", {
    style: {
      ...s.card,
      border: "1px solid #4dd9a0",
      background: "rgba(77,217,160,0.06)",
      textAlign: "center"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      marginBottom: 2
    }
  }, "GANANCIA NETA DEL DÍA"), React.createElement("div", {
    style: {
      fontSize: 32,
      fontWeight: 800,
      color: datosDia.gananciaNeta >= 0 ? "#4dd9a0" : "#E24B4A",
      lineHeight: 1.1
    }
  }, datosDia.pctNeto, "%"), React.createElement("div", {
    style: {
      fontSize: 12.5,
      color: "var(--color-text-secondary)",
      marginTop: 2
    }
  }, "de lo vendido · ", fmt(datosDia.gananciaNeta)), React.createElement("div", {
    style: {
      height: 9,
      borderRadius: 6,
      background: "var(--color-background-tertiary)",
      marginTop: 12,
      overflow: "hidden",
      display: "flex"
    }
  }, React.createElement("div", {
    style: {
      width: `${Math.max(0, Math.min(100, datosDia.pctNeto))}%`,
      background: "#4dd9a0"
    }
  }), React.createElement("div", {
    style: {
      width: `${Math.max(0, 100 - Math.min(100, datosDia.pctNeto))}%`,
      background: "#E24B4A"
    }
  })))));
  const vistaMes = () => React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      padding: "10px 14px 2px"
    }
  }, React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => setMesSel(m => {
      const [y, mm] = m.split("-").map(Number);
      const d = new Date(y, mm - 2, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    })
  }, "◀"), React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)",
      textTransform: "capitalize"
    }
  }, nombreMesLegible(mesSel)), React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => setMesSel(m => {
      const [y, mm] = m.split("-").map(Number);
      const d = new Date(y, mm, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    })
  }, "▶")), tabs, filasMes.length === 0 && React.createElement("div", {
    style: {
      padding: 30,
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay ventas registradas ese mes."), filasMes.length > 0 && React.createElement("div", {
    style: s.card
  }, React.createElement("table", {
    style: {
      width: "100%",
      borderCollapse: "collapse",
      fontSize: 12.5
    }
  }, React.createElement("tr", null, React.createElement("th", {
    style: {
      textAlign: "left",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Día"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Km"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Neto $"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Neto %")), filasMes.map(f => React.createElement("tr", {
    key: f.fechaKey,
    onClick: () => irADia(f.fechaKey),
    style: {
      cursor: "pointer",
      background: f.fechaKey === diaSel ? "rgba(93,170,255,0.12)" : undefined
    }
  }, React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      color: f.fechaKey === diaSel ? "#5daaff" : "var(--color-text-primary)",
      fontWeight: f.fechaKey === diaSel ? 700 : 400
    }
  }, fechaLegible(f.fechaKey), f.fechaKey === diaSel ? " 👁" : ""), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, f.km || "—"), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, fmt(f.gananciaNeta)), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: f.pctNeto >= 0 ? "#4dd9a0" : "#E24B4A"
    }
  }, f.pctNeto, "%")))), (() => {
    const prom = Math.round(filasMes.reduce((a, f) => a + f.pctNeto, 0) / filasMes.length);
    const mejor = filasMes.reduce((a, f) => f.pctNeto > a.pctNeto ? f : a, filasMes[0]);
    const peor = filasMes.reduce((a, f) => f.pctNeto < a.pctNeto ? f : a, filasMes[0]);
    return React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 12,
        color: "var(--color-text-tertiary)",
        marginTop: 10,
        paddingTop: 10,
        borderTop: "1px solid var(--color-border-tertiary)"
      }
    }, React.createElement("span", null, "Promedio del mes: ", React.createElement("b", {
      style: {
        color: "var(--color-text-secondary)"
      }
    }, prom, "%")), React.createElement("span", null, "Mejor: ", fechaLegible(mejor.fechaKey), " · Peor: ", fechaLegible(peor.fechaKey)));
  })()), filasMes.length > 0 && (() => {
    const gananciaNetaTotalMes = filasMes.reduce((a, f) => a + f.gananciaBruta, 0);
    const gastoVehiculoTotalMes = filasMes.reduce((a, f) => a + f.gastoVehiculo, 0);
    const gananciaRealTotalMes = filasMes.reduce((a, f) => a + f.gananciaNeta, 0);
    return React.createElement("div", {
      style: {
        ...s.card,
        border: "1px solid #4dd9a0",
        background: "rgba(77,217,160,0.06)"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)"
      }
    }, "Ganancia neta total del mes"), React.createElement("span", {
      style: {
        fontSize: 15,
        fontWeight: 500,
        color: "var(--color-text-primary)"
      }
    }, fmt(gananciaNetaTotalMes))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)"
      }
    }, "− Gasto vehículo total"), React.createElement("span", {
      style: {
        fontSize: 14,
        color: "#f5b942"
      }
    }, fmt(gastoVehiculoTotalMes))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "10px 0 2px",
        marginTop: 4,
        borderTop: "1px solid var(--color-border-tertiary)"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14,
        fontWeight: 700,
        color: "var(--color-text-primary)"
      }
    }, "Ganancia real del mes"), React.createElement("span", {
      style: {
        fontSize: 24,
        fontWeight: 800,
        color: gananciaRealTotalMes >= 0 ? "#4dd9a0" : "#E24B4A"
      }
    }, fmt(gananciaRealTotalMes))));
  })());
  const mesNavZona = React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      padding: "10px 14px 2px"
    }
  }, React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => setMesZona(m => {
      const [y, mm] = m.split("-").map(Number);
      const d = new Date(y, mm - 2, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    })
  }, "◀"), React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)",
      textTransform: "capitalize"
    }
  }, nombreMesLegible(mesZona)), React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => setMesZona(m => {
      const [y, mm] = m.split("-").map(Number);
      const d = new Date(y, mm, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    })
  }, "▶"));
  const topeZona = mesZona === hoy.slice(0, 7) ? hoy : `${mesZona}-31`;
  const diasDelMesZona = diasDelMesHasta(mesZona, topeZona);
  const filasZona = DIAS.map(dia => {
    const diasDeEseDiaSemana = diasDelMesZona.filter(k => diaSemanaDeFecha(k) === dia);
    const datosDias = diasDeEseDiaSemana.map(k => calcularDatosDelDia(k, ventasConArchivo, clientes, costosVehiculo, casaUbicacion)).filter(d => d.totalVendido > 0);
    const totalVendido = datosDias.reduce((a, d) => a + d.totalVendido, 0);
    const gananciaNetaZona = datosDias.reduce((a, d) => a + d.gananciaNeta, 0);
    const totalBultos = datosDias.reduce((a, d) => a + d.totalBultos, 0);
    const clientesZona = datosDias.reduce((a, d) => a + d.visitas, 0);
    const km = datosDias.reduce((a, d) => a + d.km, 0);
    return {
      dia,
      zona: (zonasReparto || {})[dia] || "",
      diasConDatos: datosDias.length,
      totalVendido,
      gananciaNeta: gananciaNetaZona,
      totalBultos,
      clientes: clientesZona,
      km,
      pctNeto: totalVendido > 0 ? Math.round(gananciaNetaZona / totalVendido * 100) : 0,
      bultosPorCliente: clientesZona > 0 ? totalBultos / clientesZona : 0,
      kmPromedioDia: datosDias.length > 0 ? km / datosDias.length : 0,
      kmPorCliente: clientesZona > 0 ? km / clientesZona : 0
    };
  }).filter(f => f.zona && f.diasConDatos > 0);
  const sinZona = DIAS.filter(dia => !(zonasReparto || {})[dia]);
  const mejorZona = filasZona.length ? filasZona.reduce((a, f) => f.pctNeto > a.pctNeto ? f : a, filasZona[0]) : null;
  const peorZona = filasZona.length ? filasZona.reduce((a, f) => f.pctNeto < a.pctNeto ? f : a, filasZona[0]) : null;
  const anioNav = React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 14,
      padding: "10px 14px 2px"
    }
  }, React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => setAnioSel(a => a - 1)
  }, "◀"), React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)"
    }
  }, String(anioSel)), React.createElement("button", {
    style: {
      ...s.btn,
      padding: "4px 10px"
    },
    onClick: () => setAnioSel(a => Math.min(a + 1, Number(hoy.slice(0, 4))))
  }, "▶"));
  const vistaAnio = () => React.createElement(React.Fragment, null, anioNav, tabs, cargandoArchivo && React.createElement("div", {
    style: {
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 12,
      padding: "10px 0"
    }
  }, "⏳ Trayendo meses archivados…"), filasAnio.length === 0 && !cargandoArchivo && React.createElement("div", {
    style: {
      padding: 30,
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay ventas registradas ese año."), filasAnio.length > 0 && React.createElement("div", {
    style: s.card
  }, React.createElement("table", {
    style: {
      width: "100%",
      borderCollapse: "collapse",
      fontSize: 12.5
    }
  }, React.createElement("tr", null, React.createElement("th", {
    style: {
      textAlign: "left",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Mes"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Km"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Neto $"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Neto %")), filasAnio.map(f => React.createElement("tr", {
    key: f.mesKey,
    onClick: () => irAMes(f.mesKey),
    style: {
      cursor: "pointer"
    }
  }, React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      color: "var(--color-text-primary)",
      textTransform: "capitalize"
    }
  }, nombreSoloMes(f.mesKey)), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, f.km || "—"), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, fmt(f.gananciaNeta)), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: f.pctNeto >= 0 ? "#4dd9a0" : "#E24B4A"
    }
  }, f.pctNeto, "%")))), (() => {
    const prom = Math.round(filasAnio.reduce((a, f) => a + f.pctNeto, 0) / filasAnio.length);
    const mejor = filasAnio.reduce((a, f) => f.pctNeto > a.pctNeto ? f : a, filasAnio[0]);
    const peor = filasAnio.reduce((a, f) => f.pctNeto < a.pctNeto ? f : a, filasAnio[0]);
    return React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 12,
        color: "var(--color-text-tertiary)",
        marginTop: 10,
        paddingTop: 10,
        borderTop: "1px solid var(--color-border-tertiary)"
      }
    }, React.createElement("span", null, "Promedio del año: ", React.createElement("b", {
      style: {
        color: "var(--color-text-secondary)"
      }
    }, prom, "%")), React.createElement("span", null, "Mejor: ", nombreSoloMes(mejor.mesKey), " · Peor: ", nombreSoloMes(peor.mesKey)));
  })()), filasAnio.length > 0 && (() => {
    const gananciaNetaTotalAnio = filasAnio.reduce((a, f) => a + f.gananciaBruta, 0);
    const gastoVehiculoTotalAnio = filasAnio.reduce((a, f) => a + f.gastoVehiculo, 0);
    const gananciaRealTotalAnio = filasAnio.reduce((a, f) => a + f.gananciaNeta, 0);
    return React.createElement("div", {
      style: {
        ...s.card,
        border: "1px solid #4dd9a0",
        background: "rgba(77,217,160,0.06)"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)"
      }
    }, "Ganancia neta total del año"), React.createElement("span", {
      style: {
        fontSize: 15,
        fontWeight: 500,
        color: "var(--color-text-primary)"
      }
    }, fmt(gananciaNetaTotalAnio))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)"
      }
    }, "− Gasto vehículo total"), React.createElement("span", {
      style: {
        fontSize: 14,
        color: "#f5b942"
      }
    }, fmt(gastoVehiculoTotalAnio))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        padding: "10px 0 2px",
        marginTop: 4,
        borderTop: "1px solid var(--color-border-tertiary)"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14,
        fontWeight: 700,
        color: "var(--color-text-primary)"
      }
    }, "Ganancia real del año"), React.createElement("span", {
      style: {
        fontSize: 24,
        fontWeight: 800,
        color: gananciaRealTotalAnio >= 0 ? "#4dd9a0" : "#E24B4A"
      }
    }, fmt(gananciaRealTotalAnio))));
  })());
  const filasHistorico = (() => {
    const porAnioApp = {};
    (ventasConArchivo || []).forEach(v => {
      if (!v.fechaKey) return;
      const anio = Number(v.fechaKey.slice(0, 4));
      if (!anio) return;
      if (!porAnioApp[anio]) porAnioApp[anio] = {
        ventas: 0,
        ganancia: 0
      };
      porAnioApp[anio].ventas += Number(v.neto) || 0;
      porAnioApp[anio].ganancia += Number(v.ganancia) || 0;
    });
    const anios = new Set([...Object.keys(HISTORICO_PRE_APP).map(Number), ...Object.keys(porAnioApp).map(Number)]);
    return [...anios].sort((a, b) => a - b).map(anio => {
      const previo = HISTORICO_PRE_APP[anio];
      const app = porAnioApp[anio];
      return {
        anio,
        esApp: !!app,
        ventas: previo ? previo.ingresos : app.ventas,
        resultado: previo ? previo.ingresos - previo.egresos : app.ganancia
      };
    });
  })();
  const vistaHistorico = () => React.createElement(React.Fragment, null, filasHistorico.length === 0 && React.createElement("div", {
    style: {
      padding: 30,
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay datos históricos todavía."), filasHistorico.length > 0 && React.createElement("div", {
    style: {
      ...s.card,
      marginTop: 10
    }
  }, React.createElement("table", {
    style: {
      width: "100%",
      borderCollapse: "collapse",
      fontSize: 12.5
    }
  }, React.createElement("tr", null, React.createElement("th", {
    style: {
      textAlign: "left",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Año"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Ventas"), React.createElement("th", {
    style: {
      textAlign: "right",
      color: "var(--color-text-tertiary)",
      fontSize: 10.5,
      paddingBottom: 6
    }
  }, "Ganancia")), filasHistorico.map(f => React.createElement("tr", {
    key: f.anio
  }, React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      color: "var(--color-text-primary)",
      fontWeight: 600
    }
  }, f.anio, !f.esApp && React.createElement("span", {
    style: {
      fontSize: 9.5,
      color: "var(--color-text-tertiary)",
      fontWeight: 400
    }
  }, " (antes)")), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: "var(--color-text-primary)"
    }
  }, fmt(f.ventas)), React.createElement("td", {
    style: {
      padding: "6px 4px",
      borderBottom: "1px solid var(--color-border-tertiary)",
      textAlign: "right",
      color: f.resultado >= 0 ? "#4dd9a0" : "#E24B4A"
    }
  }, fmt(f.resultado)))))), React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      padding: "10px 14px",
      lineHeight: 1.5
    }
  }, "Pesos de cada año, sin ajustar por inflación: no se pueden comparar tal cual entre años."));
  const vistaZona = () => React.createElement(React.Fragment, null, mesNavZona, tabs, filasZona.length === 0 && React.createElement("div", {
    style: {
      padding: 30,
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay zonas con ventas registradas ese mes."), filasZona.map(f => {
    const esMejor = mejorZona && f.dia === mejorZona.dia;
    const esPeor = peorZona && f.dia === peorZona.dia && filasZona.length > 1 && !esMejor;
    return React.createElement("div", {
      key: f.dia,
      style: {
        ...s.card,
        position: "relative",
        ...(esMejor ? {
          border: "1px solid #4dd9a0"
        } : esPeor ? {
          border: "1px solid #E24B4A"
        } : {})
      }
    }, esMejor && React.createElement("div", {
      style: {
        position: "absolute",
        top: -10,
        right: 12,
        fontSize: 10.5,
        fontWeight: 800,
        padding: "2px 9px",
        borderRadius: 12,
        background: "#0d2318",
        color: "#4dd9a0",
        border: "1px solid #4dd9a0"
      }
    }, "🏆 MEJOR ZONA"), esPeor && React.createElement("div", {
      style: {
        position: "absolute",
        top: -10,
        right: 12,
        fontSize: 10.5,
        fontWeight: 800,
        padding: "2px 9px",
        borderRadius: 12,
        background: "#2a0f0f",
        color: "#E24B4A",
        border: "1px solid #E24B4A"
      }
    }, "⚠ LA MÁS COSTOSA"), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        marginBottom: 8
      }
    }, React.createElement("div", null, React.createElement("div", {
      style: {
        fontSize: 15,
        fontWeight: 700,
        color: "var(--color-text-primary)"
      }
    }, f.zona), React.createElement("div", {
      style: {
        fontSize: 11,
        color: "var(--color-text-secondary)"
      }
    }, f.dia)), React.createElement("div", {
      style: {
        fontSize: 22,
        fontWeight: 800,
        color: f.pctNeto >= 0 ? "#4dd9a0" : "#E24B4A"
      }
    }, f.pctNeto, "%")), React.createElement("div", {
      style: {
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: 6,
        fontSize: 11,
        color: "var(--color-text-secondary)",
        borderTop: "1px solid var(--color-border-tertiary)",
        paddingTop: 8
      }
    }, React.createElement("div", null, "Clientes", React.createElement("b", {
      style: {
        display: "block",
        color: "var(--color-text-primary)",
        fontSize: 13
      }
    }, f.clientes)), React.createElement("div", null, "Bultos/cliente", React.createElement("b", {
      style: {
        display: "block",
        color: "var(--color-text-primary)",
        fontSize: 13
      }
    }, f.bultosPorCliente.toFixed(1))), React.createElement("div", null, "Ventas (mes)", React.createElement("b", {
      style: {
        display: "block",
        color: "var(--color-text-primary)",
        fontSize: 13
      }
    }, fmt(f.totalVendido))), React.createElement("div", null, "Neto (mes)", React.createElement("b", {
      style: {
        display: "block",
        color: "var(--color-text-primary)",
        fontSize: 13
      }
    }, fmt(f.gananciaNeta))), React.createElement("div", null, "Km prom./día", React.createElement("b", {
      style: {
        display: "block",
        color: "var(--color-text-primary)",
        fontSize: 13
      }
    }, f.kmPromedioDia.toFixed(0), " km")), React.createElement("div", null, "Km/cliente", React.createElement("b", {
      style: {
        display: "block",
        color: "var(--color-text-primary)",
        fontSize: 13
      }
    }, f.kmPorCliente.toFixed(1)))));
  }), (() => {
    const filasConProm = filasZona.map(f => ({
      ...f,
      clientesProm: f.diasConDatos > 0 ? f.clientes / f.diasConDatos : 0,
      ventaProm: f.diasConDatos > 0 ? f.totalVendido / f.diasConDatos : 0
    }));
    if (filasConProm.length < 2) return null;
    const diaMejorVenta = filasConProm.reduce((a, f) => f.ventaProm > a.ventaProm ? f : a, filasConProm[0]);
    const mejorClientesProm = Math.max(...filasConProm.map(f => f.clientesProm));
    const mejorVentaProm = diaMejorVenta.ventaProm;
    const gananciaNetaRealMesZona = filasZona.reduce((a, f) => a + f.gananciaNeta, 0);
    const ventaProyectadaMes = mejorVentaProm * diasRepartoMes;
    const gananciaNetaProyectadaMes = ventaProyectadaMes * (diaMejorVenta.pctNeto / 100);
    const diferenciaProyeccion = gananciaNetaProyectadaMes - gananciaNetaRealMesZona;
    return React.createElement(React.Fragment, null, React.createElement("div", {
      style: s.card
    }, React.createElement("div", {
      style: {
        fontSize: 11,
        fontWeight: 700,
        color: "var(--color-text-tertiary)",
        textTransform: "uppercase",
        letterSpacing: 0.3,
        marginBottom: 10
      }
    }, "📉 Qué le falta a cada día (promedio por jornada, vs ", diaMejorVenta.dia, ")"), filasConProm.map((f, i) => {
      const esElMejor = f.dia === diaMejorVenta.dia;
      const faltanClientes = Math.max(0, Math.round(mejorClientesProm - f.clientesProm));
      const faltaVenta = hayDatosObjetivo && ventaPorClienteProm > 0 ? faltanClientes * ventaPorClienteProm : Math.max(0, mejorVentaProm - f.ventaProm);
      return React.createElement("div", {
        key: f.dia,
        style: {
          padding: "8px 0",
          borderTop: i > 0 ? "1px solid var(--color-border-tertiary)" : "none"
        }
      }, React.createElement("div", {
        style: {
          display: "flex",
          justifyContent: "space-between",
          fontSize: 13
        }
      }, React.createElement("span", {
        style: {
          fontWeight: 700,
          color: "var(--color-text-primary)"
        }
      }, f.dia), React.createElement("span", {
        style: {
          color: "var(--color-text-secondary)"
        }
      }, "≈", f.clientesProm.toFixed(1), " clientes · ", fmt(f.ventaProm), "/jornada")), esElMejor ? React.createElement("div", {
        style: {
          fontSize: 12,
          color: "#4dd9a0",
          marginTop: 2
        }
      }, "🏆 Tu mejor día") : React.createElement("div", {
        style: {
          fontSize: 12,
          color: "#f5b942",
          marginTop: 2
        }
      }, "Le faltan ≈", faltanClientes, " cliente", faltanClientes === 1 ? "" : "s", " y ", fmt(faltaVenta), " en venta por jornada para igualar a ", diaMejorVenta.dia));
    }), ventaPorClienteProm > 0 && React.createElement("div", {
      style: {
        fontSize: 10.5,
        color: "var(--color-text-tertiary)",
        marginTop: 8
      }
    }, "La venta que falta = clientes que faltan × tu promedio real de ", fmt(ventaPorClienteProm), "/cliente (de los últimos ", diasVentanaObjetivo, " días) — no el promedio propio de cada día.")), React.createElement("div", {
      style: {
        ...s.card,
        border: "1px solid #4dd9a0",
        background: "rgba(77,217,160,0.06)"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 11,
        fontWeight: 700,
        color: "var(--color-text-tertiary)",
        textTransform: "uppercase",
        letterSpacing: 0.3,
        marginBottom: 10
      }
    }, "💡 Si emparejás tus ", diasRepartoSemana, " días con ", diaMejorVenta.dia), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 13,
        padding: "4px 0",
        color: "var(--color-text-secondary)"
      }
    }, React.createElement("span", null, "Venta/jornada al nivel de ", diaMejorVenta.dia), React.createElement("b", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, fmt(mejorVentaProm))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 13,
        padding: "4px 0",
        color: "var(--color-text-secondary)"
      }
    }, React.createElement("span", null, "Venta proyectada /mes"), React.createElement("b", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, fmt(ventaProyectadaMes))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 14,
        fontWeight: 700,
        padding: "6px 0",
        marginTop: 4,
        borderTop: "1px solid var(--color-border-tertiary)"
      }
    }, React.createElement("span", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, "Ganancia neta proyectada /mes (a ", diaMejorVenta.pctNeto, "%)"), React.createElement("span", {
      style: {
        color: "#4dd9a0"
      }
    }, fmt(gananciaNetaProyectadaMes))), React.createElement("div", {
      style: {
        fontSize: 12.5,
        color: "var(--color-text-secondary)",
        marginTop: 6
      }
    }, "Hoy tenés (los días con zona asignada, este mes): ", fmt(gananciaNetaRealMesZona), " netos — ", diferenciaProyeccion > 0 ? React.createElement("b", {
      style: {
        color: "#f5b942"
      }
    }, Math.round(diferenciaProyeccion / Math.max(gananciaNetaRealMesZona, 1) * 100), "% más si emparejás (", fmt(diferenciaProyeccion), " extra)") : React.createElement("b", {
      style: {
        color: "#4dd9a0"
      }
    }, "ya estás a ese nivel")), React.createElement("div", {
      style: {
        fontSize: 10.5,
        color: "var(--color-text-tertiary)",
        marginTop: 6
      }
    }, "Usa el % neto real que tuvo ", diaMejorVenta.dia, " (", diaMejorVenta.pctNeto, "%), no el promedio general — es la hipótesis más fiel a “todos los días rinden como ese día”.")));
  })(), sinZona.length > 0 && React.createElement("div", {
    style: {
      fontSize: 11.5,
      color: "var(--color-text-tertiary)",
      textAlign: "center",
      marginTop: 6
    }
  }, "(", sinZona.join(", "), " ", sinZona.length === 1 ? "no tiene" : "no tienen", " zona asignada todavía)"));
  const diasVentanaObjetivo = 60;
  const diasObjetivoKeys = [];
  for (let i = 0; i < diasVentanaObjetivo; i++) diasObjetivoKeys.push(sumarDiasKey(hoy, -i));
  const datosVentanaObjetivo = diasObjetivoKeys.map(k => calcularDatosDelDia(k, ventas, clientes, costosVehiculo, casaUbicacion)).filter(d => d.totalVendido > 0);
  const totalVendidoVentana = datosVentanaObjetivo.reduce((a, d) => a + d.totalVendido, 0);
  const totalNetoVentana = datosVentanaObjetivo.reduce((a, d) => a + d.gananciaNeta, 0);
  const totalBultosVentana = datosVentanaObjetivo.reduce((a, d) => a + d.totalBultos, 0);
  const totalClientesVentana = datosVentanaObjetivo.reduce((a, d) => a + d.visitas, 0);
  const hayDatosObjetivo = totalVendidoVentana > 0 && totalClientesVentana > 0 && totalBultosVentana > 0;
  const pctNetoProm = hayDatosObjetivo ? totalNetoVentana / totalVendidoVentana : 0;
  const ventaPorClienteProm = hayDatosObjetivo ? totalVendidoVentana / totalClientesVentana : 0;
  const precioPorBultoProm = hayDatosObjetivo ? totalVendidoVentana / totalBultosVentana : 0;
  const bultosPorClienteProm = hayDatosObjetivo ? totalBultosVentana / totalClientesVentana : 0;
  const diasRepartoDetectado = new Set(datosVentanaObjetivo.map(d => diaSemanaDeFecha(d.fechaKey))).size || DIAS.length;
  const diasRepartoSemana = Number(diasRepartoInput) > 0 ? Number(diasRepartoInput) : diasRepartoDetectado;
  const guardarDiasReparto = valor => {
    setDiasRepartoInput(valor);
    try {
      localStorage.setItem(K("objetivo_dias_semana_v1"), valor);
    } catch {}
  };
  const diasRepartoMes = diasRepartoSemana * (30.44 / 7);
  const objetivoNum = Number(String(objetivoInput).replace(/[^\d]/g, "")) || 0;
  const guardarObjetivo = valor => {
    setObjetivoInput(valor);
    try {
      localStorage.setItem(K("objetivo_neto_v1"), valor);
    } catch {}
  };
  const gananciaNetaDiaNecesaria = objetivoNum > 0 && hayDatosObjetivo ? objetivoNum / diasRepartoMes : 0;
  const ventaDiaNecesaria = pctNetoProm > 0 ? gananciaNetaDiaNecesaria / pctNetoProm : 0;
  const clientesDiaNecesarios = ventaPorClienteProm > 0 ? ventaDiaNecesaria / ventaPorClienteProm : 0;
  const bultosDiaNecesarios = precioPorBultoProm > 0 ? ventaDiaNecesaria / precioPorBultoProm : 0;
  const gananciaNetaMensualReal = hayDatosObjetivo ? totalNetoVentana / diasVentanaObjetivo * 30.44 : 0;
  const ventaMensualReal = hayDatosObjetivo ? totalVendidoVentana / diasVentanaObjetivo * 30.44 : 0;
  const clientesMensualReal = hayDatosObjetivo ? totalClientesVentana / diasVentanaObjetivo * 30.44 : 0;
  const bultosMensualReal = hayDatosObjetivo ? totalBultosVentana / diasVentanaObjetivo * 30.44 : 0;
  const ventaMensualObjetivo = ventaDiaNecesaria * diasRepartoMes;
  const clientesMensualObjetivo = clientesDiaNecesarios * diasRepartoMes;
  const bultosMensualObjetivo = bultosDiaNecesarios * diasRepartoMes;
  const faltaGananciaNeta = objetivoNum - gananciaNetaMensualReal;
  const fiadoPendienteTotal = (clientes || []).filter(c => (c.saldo || 0) < 0).reduce((a, c) => a + Math.abs(c.saldo), 0);
  const promedioDiasCobro = React.useMemo(() => promedioDiasEntreCobros(ventas), [ventas]);
  const filasDiaObjetivo = DIAS.map(dia => {
    const diasDeEseDiaSemana = diasObjetivoKeys.filter(k => diaSemanaDeFecha(k) === dia);
    const datosDias = diasDeEseDiaSemana.map(k => calcularDatosDelDia(k, ventas, clientes, costosVehiculo, casaUbicacion)).filter(d => d.totalVendido > 0);
    const n = datosDias.length;
    const clientesProm = n > 0 ? datosDias.reduce((a, d) => a + d.visitas, 0) / n : 0;
    const bultosProm = n > 0 ? datosDias.reduce((a, d) => a + d.totalBultos, 0) / n : 0;
    return {
      dia,
      diasConDatos: n,
      clientesProm,
      bultosProm,
      ventaProm: n > 0 ? datosDias.reduce((a, d) => a + d.totalVendido, 0) / n : 0,
      bultosPorClienteReal: clientesProm > 0 ? bultosProm / clientesProm : 0
    };
  }).filter(f => f.diasConDatos > 0);
  const vistaObjetivo = () => React.createElement(React.Fragment, null, tabs, !hayDatosObjetivo && React.createElement("div", {
    style: {
      padding: 30,
      textAlign: "center",
      color: "var(--color-text-tertiary)",
      fontSize: 13
    }
  }, "No hay suficientes ventas en los últimos ", diasVentanaObjetivo, " días para calcular tu promedio real."), hayDatosObjetivo && React.createElement(React.Fragment, null, React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 8
    }
  }, "Tu promedio real (últimos ", diasVentanaObjetivo, " días)"), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "4px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Ganancia neta promedio"), React.createElement("b", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, Math.round(pctNetoProm * 100), "%")), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "4px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Venta promedio por cliente"), React.createElement("b", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, fmt(ventaPorClienteProm))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "4px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Precio promedio por bulto"), React.createElement("b", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, fmt(precioPorBultoProm))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "4px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Bultos por cliente"), React.createElement("b", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, bultosPorClienteProm.toFixed(1))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      fontSize: 13,
      padding: "4px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Días de reparto por semana"), React.createElement("input", {
    type: "number",
    min: 1,
    max: 7,
    inputMode: "numeric",
    value: diasRepartoInput || String(diasRepartoDetectado),
    onChange: e => guardarDiasReparto(e.target.value),
    style: {
      width: 44,
      padding: "4px 6px",
      borderRadius: 6,
      border: "1px solid var(--color-border-secondary)",
      background: "var(--color-background-tertiary)",
      color: "var(--color-text-primary)",
      fontSize: 14,
      fontWeight: 700,
      textAlign: "center",
      boxSizing: "border-box"
    }
  }))), React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 8
    }
  }, "🔢 ¿Y si vendo X bultos por día?"), React.createElement("input", {
    type: "number",
    inputMode: "numeric",
    value: simBultosInput,
    onChange: e => {
      setSimBultosInput(e.target.value);
      try {
        localStorage.setItem(K("sim_bultos_v1"), e.target.value);
      } catch {}
    },
    placeholder: "Ej: 90",
    style: {
      width: "100%",
      padding: "11px 12px",
      borderRadius: 10,
      border: "1px solid var(--color-border-secondary)",
      background: "var(--color-background-tertiary)",
      color: "var(--color-text-primary)",
      fontSize: 17,
      fontWeight: 700,
      boxSizing: "border-box"
    }
  }), (() => {
    const simBultos = Number(simBultosInput) || 0;
    if (simBultos <= 0 || !hayDatosObjetivo) return null;
    const simVentaDia = simBultos * precioPorBultoProm;
    const simGananciaNetaDia = simVentaDia * pctNetoProm;
    return React.createElement(React.Fragment, null, React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 13,
        padding: "8px 0 2px",
        marginTop: 8,
        borderTop: "1px solid var(--color-border-tertiary)",
        color: "var(--color-text-secondary)"
      }
    }, React.createElement("span", null, "Venta estimada /día"), React.createElement("b", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, fmt(simVentaDia))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 14,
        fontWeight: 700,
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, "Ganancia neta estimada /día (a tu ", Math.round(pctNetoProm * 100), "%)"), React.createElement("span", {
      style: {
        color: "#4dd9a0"
      }
    }, fmt(simGananciaNetaDia))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 13,
        padding: "4px 0",
        color: "var(--color-text-secondary)"
      }
    }, React.createElement("span", null, "Venta estimada /mes (", diasRepartoSemana, " días/sem.)"), React.createElement("b", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, fmt(simVentaDia * diasRepartoMes))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        fontSize: 14,
        fontWeight: 700,
        padding: "4px 0"
      }
    }, React.createElement("span", {
      style: {
        color: "var(--color-text-primary)"
      }
    }, "Ganancia neta estimada /mes"), React.createElement("span", {
      style: {
        color: "#4dd9a0"
      }
    }, fmt(simGananciaNetaDia * diasRepartoMes))));
  })(), React.createElement("div", {
    style: {
      fontSize: 10.5,
      color: "var(--color-text-tertiary)",
      marginTop: 6
    }
  }, "Usa tu precio promedio real por bulto (", fmt(precioPorBultoProm), ") y tu % neto real promedio (", Math.round(pctNetoProm * 100), "%) de los últimos ", diasVentanaObjetivo, " días.")), React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 8
    }
  }, "¿Cuánto querés ganar NETO por mes?"), React.createElement("input", {
    type: "text",
    inputMode: "numeric",
    value: objetivoInput,
    onChange: e => guardarObjetivo(e.target.value),
    placeholder: "Ej: 4.000.000",
    style: {
      width: "100%",
      padding: "11px 12px",
      borderRadius: 10,
      border: "1px solid var(--color-border-secondary)",
      background: "var(--color-background-tertiary)",
      color: "var(--color-text-primary)",
      fontSize: 17,
      fontWeight: 700,
      boxSizing: "border-box"
    }
  })), objetivoNum > 0 && React.createElement("div", {
    style: {
      ...s.card,
      border: "1px solid #4dd9a0",
      background: "rgba(77,217,160,0.06)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      marginBottom: 10
    }
  }, "PARA LLEGAR A ", fmt(objetivoNum), " NETOS/MES, NECESITÁS POR CADA DÍA DE REPARTO (≈", diasRepartoMes.toFixed(1), " días/mes):"), [["Ganancia neta por día", fmt(gananciaNetaDiaNecesaria)], ["Venta por día (a tu " + Math.round(pctNetoProm * 100) + "%)", fmt(ventaDiaNecesaria)], ["Clientes por día (a " + fmt(ventaPorClienteProm) + " c/u)", "≈" + Math.round(clientesDiaNecesarios)], ["Bultos por día (a " + fmt(precioPorBultoProm) + " c/u)", "≈" + Math.round(bultosDiaNecesarios)]].map(([label, val], i) => React.createElement("div", {
    key: i,
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      padding: "8px 0",
      borderBottom: i < 3 ? "1px solid var(--color-border-tertiary)" : "none"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--color-text-secondary)"
    }
  }, label), React.createElement("span", {
    style: {
      fontSize: 19,
      fontWeight: 800,
      color: "#4dd9a0"
    }
  }, val)))), objetivoNum > 0 && React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 10
    }
  }, "Dónde estás vs. tu objetivo"), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "1.3fr 1fr 1fr",
      gap: 4,
      fontSize: 10.5,
      color: "var(--color-text-tertiary)",
      marginBottom: 4
    }
  }, React.createElement("div", null), React.createElement("div", {
    style: {
      textAlign: "right",
      fontWeight: 700
    }
  }, "Real (", diasVentanaObjetivo, "d)"), React.createElement("div", {
    style: {
      textAlign: "right",
      fontWeight: 700,
      color: "#4dd9a0"
    }
  }, "Objetivo")), [["Ganancia neta /mes", gananciaNetaMensualReal, objetivoNum, v => fmt(v)], ["Venta /mes", ventaMensualReal, ventaMensualObjetivo, v => fmt(v)], ["Clientes /mes", clientesMensualReal, clientesMensualObjetivo, v => "≈" + Math.round(v)], ["Bultos /mes", bultosMensualReal, bultosMensualObjetivo, v => "≈" + Math.round(v)]].map(([label, a, b, formatear], i) => React.createElement("div", {
    key: i,
    style: {
      display: "grid",
      gridTemplateColumns: "1.3fr 1fr 1fr",
      gap: 4,
      fontSize: 13,
      padding: "6px 0",
      borderTop: "1px solid var(--color-border-tertiary)",
      alignItems: "center"
    }
  }, React.createElement("span", {
    style: {
      color: "var(--color-text-secondary)"
    }
  }, label), React.createElement("span", {
    style: {
      textAlign: "right",
      color: "var(--color-text-primary)",
      fontWeight: 700
    }
  }, formatear(a)), React.createElement("span", {
    style: {
      textAlign: "right",
      color: "#4dd9a0",
      fontWeight: 700
    }
  }, formatear(b)))), React.createElement("div", {
    style: {
      marginTop: 10,
      textAlign: "center",
      fontSize: 13,
      fontWeight: 700,
      color: faltaGananciaNeta > 0 ? "#f5b942" : "#4dd9a0"
    }
  }, faltaGananciaNeta > 0 ? `Te faltan ${fmt(faltaGananciaNeta)} netos más por mes para llegar` : "🎉 Ya estás llegando a tu objetivo"), React.createElement("div", {
    style: {
      marginTop: 10,
      paddingTop: 10,
      borderTop: "1px solid var(--color-border-tertiary)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 12.5,
      padding: "3px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Fiado pendiente de cobro"), React.createElement("b", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, fmt(fiadoPendienteTotal))), promedioDiasCobro != null && React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 12.5,
      padding: "3px 0",
      color: "var(--color-text-secondary)"
    }
  }, React.createElement("span", null, "Promedio de cobro"), React.createElement("b", {
    style: {
      color: "var(--color-text-primary)"
    }
  }, "cada ~", Math.round(promedioDiasCobro), " días")), React.createElement("div", {
    style: {
      fontSize: 10.5,
      color: "var(--color-text-tertiary)",
      marginTop: 4
    }
  }, "El fiado ya cuenta como ganancia (la venta ya se hizo) — esto es solo para que sepas cuánta plata está ‘a plazo’ sin cobrar."))), objetivoNum > 0 && filasDiaObjetivo.length > 0 && React.createElement("div", {
    style: s.card
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--color-text-tertiary)",
      textTransform: "uppercase",
      letterSpacing: 0.3,
      marginBottom: 4
    }
  }, "📅 Bultos por día: lo real vs. lo que necesitás"), React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--color-text-tertiary)",
      marginBottom: 10
    }
  }, "Cuántos bultos vendés, en promedio, CADA jornada de ese día (últimos ", diasVentanaObjetivo, " días) — contra cuántos necesitarías vender en CADA jornada para llegar a tu objetivo repartido en tus ", diasRepartoSemana, " días de reparto por semana."), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr 1fr",
      gap: 6,
      fontSize: 10.5,
      color: "var(--color-text-tertiary)",
      marginBottom: 4
    }
  }, React.createElement("div", null), React.createElement("div", {
    style: {
      textAlign: "right",
      fontWeight: 700
    }
  }, "Real/jornada"), React.createElement("div", {
    style: {
      textAlign: "right",
      fontWeight: 700,
      color: "#4dd9a0"
    }
  }, "Necesario")), filasDiaObjetivo.map((f, i) => {
    const faltan = Math.max(0, Math.round(bultosDiaNecesarios - f.bultosProm));
    const bultosPorClienteNecesario = f.clientesProm > 0 ? bultosDiaNecesarios / f.clientesProm : null;
    return React.createElement("div", {
      key: f.dia,
      style: {
        padding: "6px 0",
        borderTop: i > 0 ? "1px solid var(--color-border-tertiary)" : "none"
      }
    }, React.createElement("div", {
      style: {
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: 6,
        fontSize: 13,
        alignItems: "center"
      }
    }, React.createElement("span", {
      style: {
        fontWeight: 700,
        color: "var(--color-text-primary)"
      }
    }, f.dia), React.createElement("span", {
      style: {
        textAlign: "right",
        color: faltan > 0 ? "#E24B4A" : "#4dd9a0",
        fontWeight: 700
      }
    }, Math.round(f.bultosProm), " bultos"), React.createElement("span", {
      style: {
        textAlign: "right",
        color: "#4dd9a0",
        fontWeight: 700
      }
    }, Math.round(bultosDiaNecesarios), " bultos")), React.createElement("div", {
      style: {
        fontSize: 11,
        color: "var(--color-text-tertiary)",
        marginTop: 2
      }
    }, "≈", f.clientesProm.toFixed(1), " clientes reales · ", f.bultosPorClienteReal.toFixed(1), " bultos/cliente real", bultosPorClienteNecesario != null && " · necesitarías ≈" + bultosPorClienteNecesario.toFixed(1) + " bultos/cliente"), faltan > 0 ? React.createElement("div", {
      style: {
        fontSize: 11,
        color: "#f5b942",
        marginTop: 2
      }
    }, "Le faltan ≈", faltan, " bultos esa jornada para llegar al objetivo") : React.createElement("div", {
      style: {
        fontSize: 11,
        color: "#4dd9a0",
        marginTop: 2
      }
    }, "✅ Ya llega al objetivo"));
  }), React.createElement("div", {
    style: {
      fontSize: 10.5,
      color: "var(--color-text-tertiary)",
      marginTop: 8
    }
  }, "Cada día tiene su propia cantidad real de clientes y su propia compra por cliente (un día lejos con pocos clientes puede compensar con compras más grandes, uno corto y eficiente puede tener más clientes) — por eso “necesitarías ≈X bultos/cliente” sale distinto en cada fila, aunque el total de bultos necesarios por jornada sea el mismo."), (() => {
    const diasSinDatos = DIAS.filter(d => !filasDiaObjetivo.some(f => f.dia === d));
    return diasSinDatos.length > 0 && React.createElement("div", {
      style: {
        fontSize: 10.5,
        color: "var(--color-text-tertiary)",
        marginTop: 6
      }
    }, "(", diasSinDatos.join(", "), " no ", diasSinDatos.length === 1 ? "tiene" : "tienen", " ventas registradas en los últimos ", diasVentanaObjetivo, " días, por eso no ", diasSinDatos.length === 1 ? "aparece" : "aparecen", " acá)");
  })())));
  return React.createElement("div", {
    style: s.screen
  }, React.createElement("div", {
    style: s.header
  }, React.createElement("button", {
    style: s.backBtn,
    onClick: onVolver
  }, "← Volver"), React.createElement("div", {
    style: s.headerTitle
  }, "📊 Ganancia neta"), React.createElement("button", {
    style: {
      ...s.btn,
      fontSize: 16,
      padding: "4px 8px"
    },
    title: "Costos del vehículo",
    onClick: onConfigurar
  }, "⚙️")), vista === "dia" ? vistaDia() : vista === "mes" ? vistaMes() : vista === "anio" ? vistaAnio() : vista === "zona" ? vistaZona() : vista === "historico" ? vistaHistorico() : vistaObjetivo());
}
const FRECUENCIAS_COSTO_VEHICULO = ["km", "semana", "mes", "año"];
const COSTOS_SUGERIDOS = [{
  nombre: "Combustible",
  tipo: "monto",
  monto: 0,
  frecuencia: "km"
}, {
  nombre: "Seguro",
  tipo: "monto",
  monto: 0,
  frecuencia: "mes"
}, {
  nombre: "Patente",
  tipo: "monto",
  monto: 0,
  frecuencia: "mes"
}, {
  nombre: "Service / aceite",
  tipo: "monto",
  monto: 0,
  frecuencia: "mes",
  repiteCada: 3
}, {
  nombre: "Cubiertas",
  tipo: "monto",
  monto: 0,
  frecuencia: "año"
}, {
  nombre: "Imprevistos",
  tipo: "porcentaje",
  porcentaje: 10
}];
const nuevoId = () => Date.now() + Math.floor(Math.random() * 1000);
function FlcConfigVehiculo({
  costos,
  casa,
  onCostos,
  onCasa,
  onVolver
}) {
  const [casaInput, setCasaInput] = React.useState("");
  const [gps, setGps] = React.useState("");
  const editar = (id, campo, valor) => onCostos(costos.map(it => it.id === id ? {
    ...it,
    [campo]: valor
  } : it));
  const caja = {
    border: "0.5px solid var(--color-border-tertiary)",
    borderRadius: 10,
    padding: 8,
    marginBottom: 8
  };
  return React.createElement("div", {
    style: s.screen
  }, React.createElement(HeaderApp, {
    titulo: "⚙️ Costos del vehículo",
    onVolver: onVolver
  }), React.createElement("div", {
    style: {
      ...s.card
    }
  }, React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)"
    }
  }, "🏠 Punto de salida"), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--color-text-tertiary)",
      margin: "2px 0 8px"
    }
  }, "Desde dónde salís y a dónde volvés. Sirve para calcular los km del día con la ubicación de cada cliente."), casa && casa.lat != null && React.createElement("div", {
    style: {
      fontSize: 13,
      color: "#4dd9a0",
      marginBottom: 8
    }
  }, "✓ Guardada: ", Number(casa.lat).toFixed(5), ", ", Number(casa.lng).toFixed(5)), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6
    }
  }, React.createElement("input", {
    style: {
      ...s.input,
      flex: 1
    },
    placeholder: "Link de Google Maps o 'lat, lng'",
    value: casaInput,
    onChange: e => setCasaInput(e.target.value)
  }), React.createElement("button", {
    style: {
      ...s.btn,
      fontSize: 12
    },
    onClick: () => {
      const co = typeof extraerCoordsDeURL === "function" ? extraerCoordsDeURL(casaInput) : null;
      if (!co) {
        alert("No pude leer la ubicación. Pegá un link de Google Maps o 'lat, lng' (ej: -26.8659, -65.2178).");
        return;
      }
      onCasa({
        lat: co.lat,
        lng: co.lng
      });
      setCasaInput("");
    }
  }, "Guardar")), React.createElement("button", {
    style: {
      ...s.btn,
      fontSize: 12,
      marginTop: 8,
      width: "100%"
    },
    onClick: () => {
      if (!navigator.geolocation) {
        alert("Este celular no deja usar la ubicación.");
        return;
      }
      setGps("Buscando...");
      navigator.geolocation.getCurrentPosition(p => {
        onCasa({
          lat: p.coords.latitude,
          lng: p.coords.longitude
        });
        setGps("✓ Ubicación guardada");
      }, () => setGps("No se pudo obtener la ubicación"));
    }
  }, "📍 Usar mi ubicación actual"), gps && React.createElement("div", {
    style: {
      fontSize: 11.5,
      color: "var(--color-text-tertiary)",
      marginTop: 4
    }
  }, gps)), React.createElement("div", {
    style: {
      ...s.card
    }
  }, React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: "var(--color-text-primary)"
    }
  }, "🚚 Costos del vehículo"), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--color-text-tertiary)",
      margin: "2px 0 8px"
    }
  }, "Cada costo es un monto (por km, semana, mes o año) o un % sobre los demás. \"cada\" = cada cuántos meses/semanas/años se paga."), !costos.length && React.createElement("button", {
    style: {
      ...s.btnPrimary,
      width: "100%",
      marginBottom: 8
    },
    onClick: () => onCostos(COSTOS_SUGERIDOS.map((c, i) => ({
      ...c,
      id: nuevoId() + i
    })))
  }, "Cargar lista sugerida (después ponés los montos)"), costos.map(it => React.createElement("div", {
    key: it.id,
    style: caja
  }, React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginBottom: 6
    }
  }, React.createElement("input", {
    style: {
      ...s.input,
      flex: 1
    },
    value: it.nombre,
    onChange: e => editar(it.id, "nombre", e.target.value)
  }), React.createElement("select", {
    style: {
      ...s.select,
      width: 92
    },
    value: it.tipo,
    onChange: e => editar(it.id, "tipo", e.target.value)
  }, React.createElement("option", {
    value: "monto"
  }, "Monto"), React.createElement("option", {
    value: "porcentaje"
  }, "%")), React.createElement("button", {
    style: s.btnDanger,
    onClick: () => {
      if (window.confirm(`¿Borrar "${it.nombre}"?`)) onCostos(costos.filter(x => x.id !== it.id));
    }
  }, "✕")), it.tipo === "porcentaje" ? React.createElement("input", {
    type: "number",
    style: s.inputNum,
    placeholder: "% sobre el total",
    value: it.porcentaje || "",
    onChange: e => editar(it.id, "porcentaje", Number(e.target.value) || 0)
  }) : React.createElement("div", {
    style: {
      display: "flex",
      gap: 6
    }
  }, React.createElement("input", {
    type: "number",
    style: {
      ...s.inputNum,
      flex: 1
    },
    placeholder: "Monto $",
    value: it.monto || "",
    onChange: e => editar(it.id, "monto", Number(e.target.value) || 0)
  }), React.createElement("select", {
    style: {
      ...s.select,
      flex: 1
    },
    value: it.frecuencia,
    onChange: e => editar(it.id, "frecuencia", e.target.value)
  }, FRECUENCIAS_COSTO_VEHICULO.map(f => React.createElement("option", {
    key: f,
    value: f
  }, "por ", f))), it.frecuencia !== "km" && React.createElement("input", {
    type: "number",
    style: {
      ...s.inputNum,
      width: 62
    },
    title: "cada cuántos",
    placeholder: "cada",
    value: it.repiteCada || 1,
    onChange: e => editar(it.id, "repiteCada", Math.max(1, Number(e.target.value) || 1))
  })))), React.createElement("button", {
    style: {
      ...s.btn,
      width: "100%",
      fontSize: 12.5
    },
    onClick: () => onCostos([...costos, {
      id: nuevoId(),
      nombre: "Nuevo costo",
      tipo: "monto",
      monto: 0,
      frecuencia: "mes",
      repiteCada: 1
    }])
  }, "+ Agregar costo")));
}
function FlcGananciaNeta({
  ventas,
  clientes,
  zonasReparto,
  onVolver,
  syncData
}) {
  const [costos, setCostos] = React.useState(() => leer("costos_vehiculo_v1", []));
  const [casa, setCasa] = React.useState(() => leer("casa_ubicacion_v1", null));
  const [config, setConfig] = React.useState(false);
  const sucio = React.useRef(false);
  const guardarCostos = l => {
    setCostos(l);
    guardar("costos_vehiculo_v1", l);
    sucio.current = true;
  };
  const guardarCasa = o => {
    setCasa(o);
    guardar("casa_ubicacion_v1", o);
    sucio.current = true;
  };
  const cerrarConfig = () => {
    if (sucio.current && syncData) {
      try {
        syncData({
          costosVehiculo: costos,
          casaUbicacion: casa
        });
      } catch (e) {
        if (window.logError) window.logError("ganancia neta: guardar costos", e);
      }
    }
    sucio.current = false;
    setConfig(false);
  };
  if (config) {
    return React.createElement(FlcConfigVehiculo, {
      costos: costos,
      casa: casa,
      onCostos: guardarCostos,
      onCasa: guardarCasa,
      onVolver: cerrarConfig
    });
  }
  return React.createElement(FlcGananciaNetaInner, {
    ventas: ventas || [],
    clientes: clientes || [],
    costosVehiculo: costos,
    casaUbicacion: casa,
    zonasReparto: zonasReparto || {},
    onVolver: onVolver,
    onConfigurar: () => setConfig(true)
  });
}
window.FlcGananciaNeta = FlcGananciaNeta;
window.flcRestaurarVehiculo = data => {
  if (!data) return;
  if (Array.isArray(data.costosVehiculo) && data.costosVehiculo.length) guardar("costos_vehiculo_v1", data.costosVehiculo);
  if (data.casaUbicacion && data.casaUbicacion.lat != null) guardar("casa_ubicacion_v1", data.casaUbicacion);
};
function FlcLineaVehiculo({
  fecha,
  ventas,
  clientes
}) {
  const costos = leer("costos_vehiculo_v1", []);
  if (!costos.length || !fecha) return null;
  let d;
  try {
    d = calcularDatosDelDia(fecha, ventas, clientes, costos, leer("casa_ubicacion_v1", null));
  } catch (e) {
    return null;
  }
  if (!d.totalVendido) return null;
  return React.createElement("div", {
    onClick: () => irA("gananciaNeta"),
    style: {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 12,
      color: "var(--color-text-secondary)",
      marginTop: 4,
      cursor: "pointer"
    }
  }, React.createElement("span", null, "🚚 ", d.km, " km · vehículo -", fmt(d.gastoVehiculo)), React.createElement("span", {
    style: {
      color: d.gananciaNeta >= 0 ? "#4dd9a0" : "#E24B4A",
      fontWeight: 600
    }
  }, "Ganancia real ", fmt(d.gananciaNeta), " ›"));
}
window.FlcLineaVehiculo = FlcLineaVehiculo;
})();
