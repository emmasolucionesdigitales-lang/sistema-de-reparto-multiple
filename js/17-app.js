// ════════════════════════════════════════════════════════════════════
// ◆  16-app.js — App (auth) · AppPrincipal (estado global)
// ════════════════════════════════════════════════════════════════════

// Prestado histórico de un cliente para un producto — se usa UNA sola vez,
// para sembrar el campo c.prestado la primera vez que se toca ese cliente
// con este sistema. Después, c.prestado se mantiene solo con sumas y restas
// directas (ya no hace falta recorrer todo el historial de nuevo).
function prestadoHistoricoDe(ventasPrev, clienteId, k) {
  let n = 0;
  (ventasPrev || []).forEach(v => {
    if (v.clienteId !== clienteId) return;
    (v.envPrest || []).forEach(e => {
      if (KEY_PROD_ENV[e.prod] === k) n += Number(e.cant) || 0;
    });
    (v.envDev || []).forEach(e => {
      if (KEY_PROD_ENV[e.prod] === k) n -= Number(e.cant) || 0;
    });
  });
  return Math.max(0, n);
}

// Aplica el movimiento de envases de UNA venta al cliente:
// - Préstamo: se suma directo a c.prestado[k].
// - Devolución: primero descuenta de c.prestado[k]. Si devuelve más de lo
//   que tenía prestado, el resto se descuenta del stock FIJO del cliente
//   (c.sifon/bidon10/bidon20) — ya no es devolver un préstamo, es que se
//   queda con menos envases propios.
function aplicarMovimientoEnvases(clientesPrev, ventasPrev, clienteId, envPrest, envDev) {
  return (clientesPrev || []).map(c => {
    if (c.id !== clienteId) return c;
    const prestado = {
      sifon: c.prestado?.sifon,
      bidon10: c.prestado?.bidon10,
      bidon20: c.prestado?.bidon20,
      dispenser: c.prestado?.dispenser
    };
    // "fijo" (envases propios del cliente, no prestados) se arma solo, a
    // partir de los campos reales del cliente (c[k]) -- asi sirve para
    // CUALQUIER producto, no solo sifon/bidon10/bidon20 (antes "dispenser"
    // tampoco se ajustaba aca -- se corrige de paso, portado de La
    // Catalina, 19/11/2026).
    const fijo = {};
    const fijoDe = k => fijo[k] !== undefined ? fijo[k] : (fijo[k] = Number(c[k]) || 0);
    const seed = k => {
      if (prestado[k] === undefined) prestado[k] = prestadoHistoricoDe(ventasPrev, clienteId, k);
    };
    (envPrest || []).forEach(e => {
      const k = KEY_PROD_ENV[e.prod];
      const cant = Number(e.cant) || 0;
      if (!k || cant <= 0) return;
      seed(k);
      prestado[k] += cant;
    });
    (envDev || []).forEach(e => {
      const k = KEY_PROD_ENV[e.prod];
      let cant = Number(e.cant) || 0;
      if (!k || cant <= 0) return;
      seed(k);
      const deLoPrestado = Math.min(prestado[k], cant);
      prestado[k] -= deLoPrestado;
      cant -= deLoPrestado;
      if (cant > 0) fijo[k] = Math.max(0, fijoDe(k) - cant);
    });
    ["sifon", "bidon10", "bidon20", "dispenser"].forEach(k => {
      if (prestado[k] === undefined) prestado[k] = c.prestado?.[k] || 0;
    });
    return {
      ...c,
      prestado,
      ...fijo
    };
  });
}

function App() {
  // ── Todos los hooks primero (regla de React: nunca hooks después de un return) ──
  const [perfilRecuperado, setPerfilRecuperado] = React.useState(null);
  const [buscandoSesion, setBuscandoSesion] = React.useState(() => {
    // Si ya hay sesión local de cualquier tipo, no necesitamos buscar en Firebase
    const hayLocal = !!localStorage.getItem("rm_licencia") || !!localStorage.getItem("rm_licencia_dueno");
    return !hayLocal; // true = hay que buscar, false = ya tenemos sesión
  });
  const _srLic = (() => {
    try {
      const d = JSON.parse(localStorage.getItem("rm_licencia_dueno") || "null");
      if (d) return d;
      const r = JSON.parse(localStorage.getItem("rm_licencia") || "null");
      if (r && r.rol === "dueño") return r; // dueño guardado en rm_licencia (compatibilidad)
      return null;
    } catch {
      return null;
    }
  })();
  const [fase, setFase] = React.useState(() => !_srLic || !_srLic.activado ? "activacion" : "pin");
  const [temaElegido, setTemaElegido] = React.useState(() => !!localStorage.getItem("rm_tema"));

  // ── Recuperar sesión de repartidor desde Firebase si se borró el caché ──
  React.useEffect(() => {
    if (!buscandoSesion) return; // ya tenía sesión local, no buscar
    const deviceId = localStorage.getItem("sr_device_id");
    if (!deviceId || !window.db) {
      setBuscandoSesion(false);
      return;
    }
    // ▶ Buscar en subcolección: negocios/{negocioId}/repartidores/
    window.db.collectionGroup("repartidores").where("deviceId", "==", deviceId).where("activado", "==", true).limit(1).get().then(snap => {
      if (!snap.empty) {
        const d = snap.docs[0].data();
        const perfil = {
          rol: "repartidor",
          negocioId: d.negocioId,
          nombre: d.nombre || "Repartidor",
          sectores: d.sectores || [],
          deviceId,
          codigo: snap.docs[0].id,
          activado: true
        };
        localStorage.setItem("rm_licencia", JSON.stringify(perfil));
        setPerfilRecuperado(perfil);
      }
      setBuscandoSesion(false);
    }).catch(() => setBuscandoSesion(false));
  }, []);
  const handleActivado = lic => {
    if (lic.rol === "repartidor") {
      localStorage.setItem("rm_licencia", JSON.stringify({
        ...lic,
        activado: true
      }));
      window.location.reload();
    } else {
      setFase("pin");
    }
  };

  // ── PASO 1: Repartidor desde localStorage ─────────────────────────
  const _rmLic = (() => {
    try {
      return JSON.parse(localStorage.getItem("rm_licencia") || "null");
    } catch {
      return null;
    }
  })();
  if (_rmLic && _rmLic.activado && _rmLic.rol === "repartidor") {
    return /*#__PURE__*/React.createElement(AppRepartidorWrapper, {
      uid: _rmLic.deviceId,
      perfil: _rmLic,
      onSalir: () => {
        localStorage.removeItem("rm_licencia");
        window.location.reload();
      }
    });
  }

  // ── PASO 1b: Buscando sesión en Firebase ──────────────────────────
  if (buscandoSesion) return /*#__PURE__*/React.createElement("div", {
    style: {
      minHeight: "100vh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      background: "var(--color-background-primary)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 36
    }
  }, "💧"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 14,
      color: "var(--color-text-secondary)"
    }
  }, "Verificando sesión..."));

  // ── PASO 1c: Sesión recuperada de Firebase ────────────────────────
  if (perfilRecuperado && perfilRecuperado.rol === "repartidor") {
    return /*#__PURE__*/React.createElement(AppRepartidorWrapper, {
      uid: perfilRecuperado.deviceId,
      perfil: perfilRecuperado,
      onSalir: () => {
        localStorage.removeItem("rm_licencia");
        window.location.reload();
      }
    });
  }

  // ── PASO 2: Dueño — flujo normal ─────────────────────────────────
  if (fase === "activacion") return /*#__PURE__*/React.createElement(PantallaActivacionRM, {
    onActivado: handleActivado
  });
  if (fase === "pin") return /*#__PURE__*/React.createElement(PantallaPin, {
    pin: _srLic?.pin,
    onOk: () => setFase("app")
  });
  if (!temaElegido) return /*#__PURE__*/React.createElement(PantallaElegirTema, {
    onElegido: id => {
      localStorage.setItem("rm_tema", JSON.stringify(id));
      aplicarTemaLC(id);
      setTemaElegido(true);
    }
  });
  if (!_srLic) return /*#__PURE__*/React.createElement(PantallaActivacionRM, {
    onActivado: handleActivado
  });
  return /*#__PURE__*/React.createElement(AppPrincipal, {
    uid: _srLic.deviceId || _srLic.negocioId,
    email: _srLic.email,
    perfil: _srLic
  });
}
function AppPrincipal({
  uid,
  email: emailProp,
  perfil
}) {
  const negocioId = perfil?.negocioId || uid;

  // Vínculo de seguridad: el negocio queda atado a la sesión real de este
  // dueño (no al "uid" viejo de arriba, que es sólo un identificador de
  // dispositivo). Si este negocio es de antes de este cambio y todavía
  // nadie lo reclamó, queda reclamado acá mismo, la primera vez que el
  // dueño abre la app. Si ya está reclamado por este mismo dueño, no pasa
  // nada (se repite sin problema). Si estuviera reclamado por otra sesión,
  // Firestore simplemente rechaza el pedido y no rompe nada más.
  React.useEffect(() => {
    if (!window.db || !window.auth || !window.auth.currentUser || !negocioId) return;
    window.db.collection("negocios").doc(negocioId).update({
      ownerAuthUid: window.auth.currentUser.uid
    }).catch(() => {});
  }, [negocioId]);
  const [operandoReparto, setOperandoReparto] = React.useState(null);
  const [tabConfig, setTabConfig] = React.useState("stock");
  const [modalResumenDia, setModalResumenDia] = React.useState(null);
  const [tabMenu, setTabMenu] = React.useState("repartos");
  const [pantalla, setPantalla] = useState(() => {
    const h = window.location.hash.slice(1) || "portada";
    const needsDia = ["diaPrincipal", "selectorFechaClientes", "selectorFechaPlanilla", "inicioReparto", "clientes", "detalleCliente", "venta", "planilla"]; // historial does NOT need dia
    const savedDia = (() => {
      try {
        return JSON.parse(localStorage.getItem("rm_dia_actual") || '""');
      } catch {
        return "";
      }
    })();
    if (needsDia.includes(h) && !savedDia) return "portada";
    return h;
  });
  // Base del historial: así el primer "Volver" (window.history.back())
  // aterriza en esta pantalla inicial en vez de salir de la app.
  React.useEffect(() => {
    try {
      window.history.replaceState({
        pantalla
      }, '', `#${pantalla}`);
    } catch (e) {}
  }, []);
  const [diaActual, setDiaActual] = useLS("rm_dia_actual", "");
  const [repartos, setRepartos] = useLS("rm_repartos_v1", []);
  const [repartoActual, setRepartoActual] = useLS("rm_reparto_actual_v1", null);
  // repartos: [{id, numero, nombre, repartidorNombre, codigo}]
  const repartidoresUnicos = React.useMemo(() => [...new Set((repartos || []).map(r => r.repartidorNombre).filter(Boolean))].map(nombre => ({
    nombre
  })), [repartos]);
  const saveRepartos = v => {
    setRepartos(v);
    syncData({
      repartos: v
    });
    // Sincronizar en licencias del dueño para que los repartidores puedan activar
    if (typeof sincronizarInvitaciones === "function") {
      sincronizarInvitaciones(v, negocioId, perfil?.codigo).catch(() => {});
    }
  };

  // Auto-sincronizar las invitaciones de repartidores cada vez que se abre
  // la app (no sólo cuando el dueño edita un reparto a mano). Sin esto,
  // un negocio ya existente antes de este cambio se queda sin el dato
  // nuevo que necesitan las reglas (repartoId) hasta que alguien toque
  // "Editar → Guardar" — con esto se autocompleta solo, sin que el dueño
  // tenga que hacer nada.
  React.useEffect(() => {
    if (!negocioId || !repartos || !repartos.length) return;
    if (typeof sincronizarInvitaciones === "function") {
      sincronizarInvitaciones(repartos, negocioId, perfil?.codigo).catch(() => {});
    }
  }, [negocioId, repartos]);
  // Reset diaActual when it's invalid
  React.useEffect(() => {
    if (diaActual && !DIAS.includes(diaActual)) setDiaActual("");
  }, []);
  const [fechaActual, setFechaActual] = useLS("rm_fecha_actual", ""); // ISO date key YYYY-MM-DD
  const [fechaObj, setFechaObj] = useState(null);
  // Recuerda si se entró a "clientes" por un atajo directo del menú (con el
  // camión ya iniciado) o por el camino normal (selectorFechaClientes →
  // inicioReparto/clientes). "Volver" usa esto para no obligar a pasar por
  // pantallas intermedias que ni siquiera se pisaron para entrar.
  const [origenClientes, setOrigenClientes] = useState(null);
  // Antes había 2 pantallas de perfil de cliente casi idénticas: una para
  // cuando entrabas desde Clientes del día ("detalleCliente") y otra para
  // Gestión/Agenda/Mapa/Dormidos ("detalleDesdeGestion") — se unificaron en
  // una sola ("detalleCliente"); origenDetalle guarda de dónde viniste para
  // que "Volver" y "Eliminar cliente" te devuelvan ahí. Portado de La Catalina.
  const [origenDetalle, setOrigenDetalle] = useState("clientes");
  // A dónde vuelve "Volver" desde la pantalla de venta (NuevaVenta) — cada
  // punto de entrada la setea antes de irA("venta"). rutaDiariaVenta indica
  // si esta carga es parte del recorrido diario real (auto-avanza al
  // siguiente cliente pendiente al guardar/saltar) o una visita puntual
  // (Gestión/Agenda/Mapa/Dormidos: guarda y vuelve, sin recorrer la ruta).
  const [volverVentaA, setVolverVentaA] = useState("detalleCliente");
  const [rutaDiariaVenta, setRutaDiariaVenta] = useState(true);
  // Mismo criterio que origenClientes, pero para la pantalla "planilla":
  // de dónde vino la selección de fecha ("planilla" normal, "atajo" desde
  // atajoPlanillaSemana, o "menu" desde el atajo directo de diasReparto) —
  // así "Volver" deshace el mismo camino que se usó para entrar.
  const [origenFecha, setOrigenFecha] = useState("planilla");
  const [clienteId, setClienteId] = useState(null);
  const [initCierre, setInitCierre] = useState(false);
  const [noVisitas, setNoVisitas] = useLS("rm_novisitas_v1", []);
  // Registro de envases perdidos — rotos durante el reparto, o no
  // recuperados al eliminar un cliente (se mudó y no avisó, etc).
  const [perdidas, setPerdidas] = useLS("rm_perdidas_v1", []);
  const registrarPerdida = (items, motivo, clienteNombre) => {
    setPerdidas(prev => {
      const next = [...prev, {
        id: Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        fecha: new Date().toISOString(),
        motivo,
        clienteNombre: clienteNombre || null,
        sifon: items.sifon || 0,
        bidon10: items.bidon10 || 0,
        bidon20: items.bidon20 || 0,
        dispenser: items.dispenser || 0,
        _upd: Date.now()
      }];
      syncData({
        perdidas: next
      });
      return next;
    });
  };
  // Registro de movimientos de dispenser (comodato) — préstamo/retiro directo
  // al cliente, por día. Se guarda para poder informar cuánto se prestó/
  // retiró en el Cierre del día, junto con sifón/bidones.
  const [dispMovs, setDispMovs] = useLS("rm_dispmovs_v1", []);
  const registrarDispMov = (clienteId, clienteNombre, delta) => {
    if (!delta) return;
    setDispMovs(prev => {
      const next = [...prev, {
        id: Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        fechaKey: new Date().toLocaleDateString("en-CA"),
        clienteId,
        clienteNombre: clienteNombre || null,
        delta,
        _upd: Date.now()
      }];
      syncData({
        dispMovs: next
      });
      return next;
    });
  };
  // Registro de correcciones manuales de envases (♻️ Envases, en
  // PieEnvases — 03-utils.js) — deja constancia de qué cliente, qué cambió
  // (Fijos o Prestados, por producto) y los valores antes/después.
  const [ajustesEnvases, setAjustesEnvases] = useLS("rm_ajustesenvases_v1", []);
  const registrarAjusteEnvases = (clienteId, clienteNombre, cambios) => {
    if (!cambios || !cambios.length) return;
    setAjustesEnvases(prev => {
      const next = [...prev, {
        id: Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        fecha: new Date().toLocaleString("es-AR"),
        fechaKey: new Date().toLocaleDateString("en-CA"),
        clienteId,
        clienteNombre: clienteNombre || null,
        cambios,
        _upd: Date.now()
      }];
      syncData({
        ajustesEnvases: next
      });
      return next;
    });
  };
  // Registro de movimientos internos de stock entre Sodería y Depósito —
  // el cierre del día (confirmarCierre, 08-menu.js) mueve stock
  // automáticamente; queda anotado acá cuánto se movió y cuándo. No toca
  // "camiones" (eso es stock real por repartidor, no se auto-registra acá).
  const [movStock, setMovStock] = useLS("rm_movstock_v1", []);
  const registrarMovimientoStock = (tipo, detalle, nota) => {
    if (!detalle || !Object.keys(detalle).length) return;
    setMovStock(prev => {
      const next = [...prev, {
        id: Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        fecha: new Date().toLocaleString("es-AR"),
        fechaKey: new Date().toLocaleDateString("en-CA"),
        tipo,
        detalle,
        nota: nota || null,
        _upd: Date.now()
      }];
      syncData({
        movStock: next
      });
      return next;
    });
  };
  // ── Auditoría de cambios en ventas ──────────────────────────────────────────
  // Pedido del usuario: un registro aparte de lo que NO queda a la vista en
  // el historial normal de cada cliente — ventas ELIMINADAS (desaparecen del
  // todo) y ventas EDITADAS (se pisa el valor viejo sin dejar rastro). Los
  // ajustes de saldo YA quedan como ventas _esAjuste (se ven en el historial
  // de cada cliente); la pantalla de Auditoría los junta en vivo desde
  // `ventas`, no se duplican acá. Capado a 200 para no crecer sin límite.
  const [auditoria, setAuditoria] = useLS("rm_auditoria_v1", []);
  const registrarAuditoria = (tipo, detalle) => {
    setAuditoria(prev => {
      const next = [...prev, {
        id: Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        fecha: new Date().toISOString(),
        tipo,
        ...detalle,
        _upd: Date.now()
      }];
      const acotado = next.length > 200 ? next.slice(next.length - 200) : next;
      syncData({
        auditoria: acotado
      });
      return acotado;
    });
  };
  React.useEffect(() => {
    window._rmRegistrarAjusteEnvases = registrarAjusteEnvases;
    window._rmRegistrarMovimientoStock = registrarMovimientoStock;
    return () => {
      if (window._rmRegistrarAjusteEnvases === registrarAjusteEnvases) delete window._rmRegistrarAjusteEnvases;
      if (window._rmRegistrarMovimientoStock === registrarMovimientoStock) delete window._rmRegistrarMovimientoStock;
    };
  });
  const [recordatorios, setRecordatorios] = useLS("rm_recordatorios_v1", []);
  // recordatorio: {id, clienteId, clienteNombre, fecha, hora, motivo, dia, confirmado}
  // BUG: clientes (y productos/recordatorios) borrados podían volver a
  // aparecer solos después de unos días. Causa: el patrón de guardado le
  // ponía un _upd (marca de "última modificación") NUEVO a TODOS los
  // registros en CADA guardado, hubieran cambiado o no. Como el borrado usa
  // un "tombstone" (fecha del borrado) que solo gana si es más nuevo que el
  // _upd que tenga la nube, bastaba con que OTRO dispositivo (uno que
  // todavía no se había enterado del borrado, ej. un celular con una
  // pestaña vieja abierta) guardara CUALQUIER cosa — aunque fuera un
  // cambio totalmente distinto — para que ese guardado le pisara la fecha
  // al registro ya borrado con la hora actual, "ganándole" al tombstone y
  // resucitándolo para todos. Esta función solo renueva el _upd de los
  // registros que realmente cambiaron.
  const _soloUpdCambiados = (prevArr, baseArr, _t) => {
    const porId = {};
    (prevArr || []).forEach(x => {
      if (x && x.id != null) porId[x.id] = x;
    });
    return (baseArr || []).map(x => {
      if (!x || x.id == null) return { ...x, _upd: _t }; // sin id: no se puede comparar, se estampa
      const antes = porId[x.id];
      if (!antes) return { ...x, _upd: _t }; // nuevo
      const sinUpdAntes = JSON.stringify({ ...antes, _upd: undefined });
      const sinUpdAhora = JSON.stringify({ ...x, _upd: undefined });
      return sinUpdAntes !== sinUpdAhora ? { ...x, _upd: _t } : x; // solo si cambió algo más que _upd
    });
  };
  const saveRecordatorios = r => {
    setRecordatorios(prev => {
      const base = typeof r === "function" ? r(prev) : r;
      const _t = Date.now();
      const next = _soloUpdCambiados(prev, base, _t);
      syncData({
        recordatorios: next
      });
      return next;
    });
  };
  const recordatoriosActivos = (recordatorios || []).filter(r => !r.confirmado); // [{clienteId,dia,fecha,motivo}]
  // ── Prospectos: gente visitada en una promoción que todavía no es
  // cliente. Es info del negocio (no de un reparto puntual), así que viaja
  // en el documento compartido (ver index.html: cloudSave/cloudLoad).
  const [prospectos, setProspectos] = useLS("rm_prospectos_v1", []);
  const saveProspectos = r => {
    setProspectos(prev => {
      const base = typeof r === "function" ? r(prev) : r;
      const _t = Date.now();
      const next = _soloUpdCambiados(prev, base, _t);
      syncData({
        prospectos: next
      });
      return next;
    });
  };
  // Cuando se toca "Convertir en cliente" en un prospecto, se guarda acá
  // para precargar el formulario de Nuevo Cliente con nombre/teléfono/dirección.
  const [prospectoAConvertir, setProspectoAConvertir] = useState(null);
  const [clientes, setClientes] = useLS("rm_clientes_v3", CLIENTES_INICIALES);
  const [ventasRaw, setVentasRaw] = useLS("rm_ventas_v3", []);
  const normalizarFechaKey = v => {
    if (v.fechaKey) return v;
    const fk = v.fecha ? (() => {
      const parts = v.fecha.split('/');
      if (parts.length >= 3) {
        const d = parts[0].trim(),
          m = parts[1].trim(),
          y = parts[2].split(',')[0].trim();
        if (y.length === 4) return y + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0');
      }
      return '';
    })() : '';
    return {
      ...v,
      fechaKey: fk
    };
  };
  const ventas = React.useMemo(() => (ventasRaw || []).map(normalizarFechaKey), [ventasRaw]);
  const setVentas = arg => setVentasRaw(typeof arg === 'function' ? prev => arg(prev) : arg);
  // Migración única: corrige cobros de deuda cuyo campo "dia" quedó mal por
  // el bug reportado (onCobrarSaldo guardaba diaActual en vez del día real
  // del cliente — un pago de un cliente de los martes podía archivarse bajo
  // otro día si esa era la última ruta activa cuando se cargó el pago).
  // Solo toca el campo "dia" de ventas _esCobro; no toca saldo, fecha ni el
  // enganche con ventas fiadas que haya saldado. Es idempotente. Portado de
  // La Catalina.
  React.useEffect(() => {
    if (localStorage.getItem("rm_cobros_dia_migrados_v1")) return;
    if (!ventas.length || !clientes.length) return;
    const clientesPorId = {};
    clientes.forEach(c => {
      clientesPorId[c.id] = c;
    });
    const aCorregir = ventas.filter(v => v._esCobro && v.dia && clientesPorId[v.clienteId] && clientesPorId[v.clienteId].dia && v.dia !== clientesPorId[v.clienteId].dia);
    if (aCorregir.length > 0) {
      const idsCorregir = new Set(aCorregir.map(v => v.id));
      saveVentas(prev => prev.map(v => idsCorregir.has(v.id) ? {
        ...v,
        dia: clientesPorId[v.clienteId].dia,
        _upd: Date.now()
      } : v));
      console.log(`✓ Corregidos ${aCorregir.length} cobro(s) de deuda con el día equivocado.`);
    }
    localStorage.setItem("rm_cobros_dia_migrados_v1", "1");
  }, [ventas, clientes]);
  const [productos, setProductos] = useLS("rm_productos_v3", PRODUCTOS_INICIALES);
  // Pedido de Guillermo (19/11/2026, portado de La Catalina / Individual):
  // mantiene KEY_PROD_ENV (03-utils.js) al dia con la lista real de
  // productos en cada render, y expone esa lista como global para que
  // PieEnvases/FormCliente/stockCamionVacio (03-utils.js, 02-constantes.js)
  // puedan armar sus claves dinamicas sin que haya que pasarles un prop
  // nuevo en cada pantalla que los usa.
  actualizarKeyProdEnv(productos);
  window._rmProductos = productos;
  const BASE_DEFAULT_FIJA = {
    sifon: 150,
    bidon10: 70,
    bidon20: 21,
    dispenser: 0
  };
  // El stock antes solo conocia estas 4 claves fijas -- y normStock, por
  // donde pasa TODO guardado de stock (ver setStock mas abajo), ni siquiera
  // preservaba capacidadFijaPorReparto (la base del checksum "cuadra con el
  // fijo" POR REPARTO que ya usa 08-menu.js). Ahora se arma solo a partir
  // de la lista real de productos (los 4 de siempre quedan con la misma
  // clave de toda la vida, asi no se pierde ni se mueve ningun dato
  // guardado) y capacidadFijaPorReparto viaja siempre.
  const clavesStock = productos.filter(p => p.trackStock !== false).map(p => ({
    clave: claveStockDeProducto(p),
    capacidadBase: p.capacidadBase ?? BASE_DEFAULT_FIJA[claveStockDeProducto(p)] ?? 0
  }));
  const normStock = s => {
    const e = () => {
      const o = {};
      clavesStock.forEach(c => { o[c.clave] = 0; });
      return o;
    };
    const pick = o => {
      const r = {};
      clavesStock.forEach(c => { r[c.clave] = Math.max(0, Math.round(Number(o?.[c.clave]) || 0)); });
      return r;
    };
    const pickCamiones = o => {
      const r = {};
      if (o && typeof o === "object") {
        for (const rid in o) {
          r[rid] = pick(o[rid]);
        }
      }
      return r;
    };
    const pickCapFijaPorReparto = o => {
      const r = {};
      if (o && typeof o === "object") {
        for (const rid in o) {
          r[rid] = { ...o[rid] };
        }
      }
      return r;
    };
    const base = {
      soderia: e(),
      soderia_vacios: e(),
      casa: e(),
      camiones: {},
      capacidadFijaPorReparto: {}
    };
    if (!s || typeof s !== "object") return base;
    if (s.soderia && typeof s.soderia === "object") {
      let camiones = s.camiones && typeof s.camiones === "object" ? pickCamiones(s.camiones) : {};
      // Migración única: el "camion" viejo (una sola ruta) se asigna al primer
      // reparto configurado, así no se pierde el stock que ya estaba cargado.
      // Si en realidad estaba repartido entre 2 camiones, se corrige a mano
      // desde la pantalla de Stock una sola vez.
      if (Object.keys(camiones).length === 0 && s.camion && typeof s.camion === "object") {
        const legacy = pick(s.camion);
        if (Object.values(legacy).some(v => v > 0) && repartos && repartos[0]) camiones[repartos[0].id] = legacy;
      }
      return {
        soderia: pick(s.soderia),
        soderia_vacios: pick(s.soderia_vacios),
        casa: pick(s.casa),
        camiones,
        capacidadFijaPorReparto: pickCapFijaPorReparto(s.capacidadFijaPorReparto)
      };
    }
    return {
      soderia: pick(s),
      soderia_vacios: e(),
      casa: e(),
      camiones: {},
      capacidadFijaPorReparto: pickCapFijaPorReparto(s.capacidadFijaPorReparto)
    };
  };
  const [stockRaw, setStockRaw] = useLS("rm_stock_v4", {
    soderia: {
      sifon: 0,
      bidon10: 0,
      bidon20: 0,
      dispenser: 0
    },
    soderia_vacios: {
      sifon: 0,
      bidon10: 0,
      bidon20: 0,
      dispenser: 0
    },
    casa: {
      sifon: 0,
      bidon10: 0,
      bidon20: 0,
      dispenser: 0
    },
    camiones: {}
  });
  const stockNorm = React.useMemo(() => normStock(stockRaw), [JSON.stringify(stockRaw), JSON.stringify(repartos)]);
  const getCamion = repartoId => stockNorm.camiones && stockNorm.camiones[repartoId] || stockCamionVacio();
  const setStock = sOrFn => {
    if (typeof sOrFn === "function") {
      setStockRaw(prev => normStock(sOrFn(normStock(prev))));
    } else {
      setStockRaw(normStock(sOrFn));
    }
  };
  // Auto-migrate old stock format on first load
  React.useEffect(() => {
    // Force normalize stock on every mount
    const normalized = normStock(stockRaw);
    if (JSON.stringify(normalized) !== JSON.stringify(stockRaw)) setStockRaw(normalized);
  }, []);
  // Helper: transferir del camión de UN reparto a sodería al cerrar el día
  const cerrarCamion = (repartoId, sobrLlenos, vacios) => {
    setStock(prev => {
      const s = JSON.parse(JSON.stringify(normStock(prev)));
      if (!s.camiones[repartoId]) s.camiones[repartoId] = stockCamionVacio();
      clavesStock.map(c => c.clave).forEach(k => {
        s.soderia[k] = (s.soderia[k] || 0) + (sobrLlenos[k] || 0);
        s.soderia_vacios[k] = (s.soderia_vacios[k] || 0) + (vacios[k] || 0);
        s.camiones[repartoId][k] = Math.max(0, (s.camiones[repartoId][k] || 0) - (sobrLlenos[k] || 0) - (vacios[k] || 0));
      });
      syncData({
        stock: s
      });
      return s;
    });
  };
  const [planillas, setPlanillas] = useLS("rm_planillas_v1", {});
  // Firebase — credentials embedded in SDK config above
  const apiKey = "firebase";
  const binId = "firebase";
  const [syncStatus, setSyncStatus] = useState("idle");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingOfflineSync, setPendingOfflineSync] = useState(() => !!localStorage.getItem("sr_offline_pending"));
  const [cloudSetup, setCloudSetup] = useState(false);
  const [zonasReparto, setZonasReparto] = useLS("rm_zonas_v1", {});
  const [scaleIdx, setScaleIdx] = useLS("rm_scale_v1", 1); // 0=S 1=M 2=L 3=XL
  const SCALES = [0.82, 1.0, 1.18, 1.36];
  const SCALE_LABELS = ["S", "M", "L", "XL"];

  // Al iniciar, si hay credenciales guardadas, cargar datos de la nube
  const {
    useEffect
  } = React;
  useEffect(() => {
    if (!apiKey || !binId) return;
    setSyncStatus("saving");
    setSyncStatus("loading");
    cloudLoad(uid, negocioId).then(function (data) {
      if (!data) {
        setSyncStatus("idle");
        return;
      }
      // ═══════════════════════════════════════════════════════════════════
      // LEER ESTO ANTES DE TOCAR CUALQUIER MERGE DE ACÁ ABAJO
      // ═══════════════════════════════════════════════════════════════════
      // Patrón que se repite para clientes/ventas/noVisitas: al cargar de la
      // nube, se compara registro por registro usando `_upd`, y gana el más
      // nuevo — NUNCA pisar el array local entero con el de la nube.
      // REGLA DE ORO: comparar con > estricto, nunca con >=. Un empate
      // significa "ya sincronizado sin cambios" — tratarlo como cambio hace
      // que se re-suba de nuevo en cada carga. Esto ya pasó de verdad en La
      // Catalina: un >= en el merge de noVisitas gastó toda la cuota gratis
      // de Firestore en un día (julio 2026). Si la cuota se agota sin
      // explicación, ACÁ es el primer lugar para revisar.
      // ═══════════════════════════════════════════════════════════════════
      if (data.clientes?.length) {
        // ── Clientes: MERGEAR por id en vez de sobreescribir ──────────────
        const clientesLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_clientes_v3") || "[]");
          } catch {
            return [];
          }
        })();
        const porIdCli = {};
        (data.clientes || []).forEach(c => {
          porIdCli[c.id] = c;
        });
        // "Vistos en la nube alguna vez": para distinguir un cliente
        // GENUINAMENTE nuevo (creado en este aparato, todavía no llegó a
        // subirse) de un cliente que se borró en OTRO aparato. Antes, si
        // faltaba de la nube se asumía siempre "solo local → lo agrego", lo
        // que resucitaba clientes borrados desde otro celular/PC cada vez
        // que este aparato sincronizaba (y encima los volvía a subir,
        // deshaciendo el borrado para todos).
        let vistosNubeCli = [];
        try {
          vistosNubeCli = JSON.parse(localStorage.getItem("rm_clientes_vistos_nube_v1") || "[]");
        } catch {}
        const vistosNubeSet = new Set(vistosNubeCli);
        let cambiosLocalesCli = 0;
        let resucitadosEvitados = 0;
        clientesLocales.forEach(c => {
          const enNube = porIdCli[c.id];
          if (!enNube) {
            if (vistosNubeSet.has(c.id)) {
              resucitadosEvitados++;
              return;
            }
            porIdCli[c.id] = c;
            cambiosLocalesCli++;
            return;
          }
          const uL = Number(c._upd) || 0,
            uN = Number(enNube._upd) || 0;
          if (uL > uN) {
            porIdCli[c.id] = c;
            cambiosLocalesCli++;
          }
        });
        try {
          localStorage.setItem("rm_clientes_vistos_nube_v1", JSON.stringify((data.clientes || []).map(c => c.id)));
        } catch {}
        if (resucitadosEvitados > 0) {
          console.log("Merge: " + resucitadosEvitados + " clientes borrados en otro aparato, no se resucitan.");
        }
        const mergedCli = Object.values(porIdCli);
        setClientes(mergedCli);
        if (cambiosLocalesCli > 0) {
          console.log("Merge: " + cambiosLocalesCli + " clientes locales más nuevos, sincronizando");
          setTimeout(() => syncData({
            clientes: mergedCli
          }), 2000);
        }
      }
      if (data.ventas?.length) {
        // Merge: no pisar ventas locales más nuevas que Firebase
        // ── MERGE INTELIGENTE: por cada venta, quedarse con la versión MÁS NUEVA ──
        // Compara el sello _upd. En empate (o datos viejos sin sello) prioriza la transferencia confirmada.
        const ventasLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_ventas_v3") || "[]");
          } catch {
            return [];
          }
        })();
        const porId = {};
        (data.ventas || []).forEach(v => {
          porId[v.id] = v;
        });
        let cambiosLocales = 0;
        ventasLocales.forEach(v => {
          const enNube = porId[v.id];
          if (!enNube) {
            porId[v.id] = v;
            cambiosLocales++;
            return;
          }
          const uL = Number(v._upd) || 0,
            uN = Number(enNube._upd) || 0;
          const ganaLocal = uL !== uN ? uL > uN : !!v.transConfirmada && !enNube.transConfirmada;
          if (ganaLocal) {
            porId[v.id] = v;
            cambiosLocales++;
          }
        });
        const merged = Object.values(porId);
        setVentasRaw(merged);
        if (cambiosLocales > 0) {
          console.log("Merge: " + cambiosLocales + " ventas locales más nuevas, sincronizando");
          setTimeout(() => syncData({
            ventas: merged
          }), 2000);
        }
      }
      if (data.planillas) {
        // ── Planillas: MERGEAR por día en vez de sobreescribir ────────────
        const planillasLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_planillas_v1") || "{}");
          } catch {
            return {};
          }
        })();
        const mergedPla = {
          ...data.planillas
        };
        let cambiosLocalesPla = 0;
        Object.keys(planillasLocales).forEach(dia => {
          const loc = planillasLocales[dia];
          const nub = mergedPla[dia];
          if (!nub) {
            mergedPla[dia] = loc;
            cambiosLocalesPla++;
            return;
          }
          const uL = Number(loc?._upd) || 0,
            uN = Number(nub?._upd) || 0;
          if (uL > uN) {
            mergedPla[dia] = loc;
            cambiosLocalesPla++;
          }
        });
        setPlanillas(mergedPla);
        if (cambiosLocalesPla > 0) {
          console.log("Merge: " + cambiosLocalesPla + " planillas locales más nuevas, sincronizando");
          setTimeout(() => syncData({
            planillas: mergedPla
          }), 2000);
        }
      }
      if (data.stock) {
        const ds = data.stock;
        const normStock = ds.soderia ? ds : {
          soderia: {
            sifon: ds.sifon || 0,
            bidon10: ds.bidon10 || 0,
            bidon20: ds.bidon20 || 0
          },
          casa: {
            sifon: 0,
            bidon10: 0,
            bidon20: 0
          },
          camion: {
            sifon: 0,
            bidon10: 0,
            bidon20: 0
          }
        };
        setStock(normStock);
      }
      if (data.productos?.length) {
        // ── Productos: MERGEAR por id + _upd (antes se pisaba entero) ────
        const productosLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_productos_v3") || "[]");
          } catch {
            return [];
          }
        })();
        const porIdProd = {};
        (data.productos || []).forEach(p => {
          porIdProd[p.id] = p;
        });
        let cambiosLocalesProd = 0;
        productosLocales.forEach(p => {
          const enNube = porIdProd[p.id];
          if (!enNube) {
            porIdProd[p.id] = p;
            cambiosLocalesProd++;
            return;
          }
          const uL = Number(p._upd) || 0,
            uN = Number(enNube._upd) || 0;
          if (uL > uN) {
            porIdProd[p.id] = p;
            cambiosLocalesProd++;
          }
        });
        const mergedProd = Object.values(porIdProd);
        setProductos(mergedProd);
        if (cambiosLocalesProd > 0) {
          console.log("Merge: " + cambiosLocalesProd + " productos locales más nuevos, sincronizando");
          setTimeout(() => syncData({
            productos: mergedProd
          }), 2000);
        }
      }
      if (data.perdidas?.length) {
        // ── Perdidas: MERGEAR por id + _upd (antes no se sincronizaba) ────
        const perdidasLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_perdidas_v1") || "[]");
          } catch {
            return [];
          }
        })();
        const porIdPerd = {};
        (data.perdidas || []).forEach(p => {
          porIdPerd[p.id] = p;
        });
        let cambiosLocalesPerd = 0;
        perdidasLocales.forEach(p => {
          const enNube = porIdPerd[p.id];
          if (!enNube) {
            porIdPerd[p.id] = p;
            cambiosLocalesPerd++;
            return;
          }
          const uL = Number(p._upd) || 0,
            uN = Number(enNube._upd) || 0;
          if (uL > uN) {
            porIdPerd[p.id] = p;
            cambiosLocalesPerd++;
          }
        });
        const mergedPerd = Object.values(porIdPerd);
        setPerdidas(mergedPerd);
        if (cambiosLocalesPerd > 0) {
          console.log("Merge: " + cambiosLocalesPerd + " pérdidas locales más nuevas, sincronizando");
          setTimeout(() => syncData({
            perdidas: mergedPerd
          }), 2000);
        }
      }
      if (data.ajustesEnvases?.length) {
        const ajustesLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_ajustesenvases_v1") || "[]");
          } catch {
            return [];
          }
        })();
        const porIdAj = {};
        (data.ajustesEnvases || []).forEach(a => {
          porIdAj[a.id] = a;
        });
        let cambiosLocalesAj = 0;
        ajustesLocales.forEach(a => {
          const enNube = porIdAj[a.id];
          if (!enNube) {
            porIdAj[a.id] = a;
            cambiosLocalesAj++;
            return;
          }
          const uL = Number(a._upd) || 0,
            uN = Number(enNube._upd) || 0;
          if (uL > uN) {
            porIdAj[a.id] = a;
            cambiosLocalesAj++;
          }
        });
        const mergedAj = Object.values(porIdAj);
        setAjustesEnvases(mergedAj);
        if (cambiosLocalesAj > 0) {
          console.log("Merge: " + cambiosLocalesAj + " ajustes de envases locales más nuevos, sincronizando");
          setTimeout(() => syncData({
            ajustesEnvases: mergedAj
          }), 2000);
        }
      }
      if (data.movStock?.length) {
        const movLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_movstock_v1") || "[]");
          } catch {
            return [];
          }
        })();
        const porIdMov = {};
        (data.movStock || []).forEach(m => {
          porIdMov[m.id] = m;
        });
        let cambiosLocalesMov = 0;
        movLocales.forEach(m => {
          const enNube = porIdMov[m.id];
          if (!enNube) {
            porIdMov[m.id] = m;
            cambiosLocalesMov++;
            return;
          }
          const uL = Number(m._upd) || 0,
            uN = Number(enNube._upd) || 0;
          if (uL > uN) {
            porIdMov[m.id] = m;
            cambiosLocalesMov++;
          }
        });
        const mergedMov = Object.values(porIdMov);
        setMovStock(mergedMov);
        if (cambiosLocalesMov > 0) {
          console.log("Merge: " + cambiosLocalesMov + " movimientos de stock locales más nuevos, sincronizando");
          setTimeout(() => syncData({
            movStock: mergedMov
          }), 2000);
        }
      }
      if (data.noVisitas?.length) {
        // ── noVisitas: MERGEAR por clave (cliente+día+fecha) ──────────────
        const noVisitasLocales = (() => {
          try {
            return JSON.parse(localStorage.getItem("rm_novisitas_v1") || "[]");
          } catch {
            return [];
          }
        })();
        const clave = v => `${v.clienteId}|${v.dia}|${v.fecha}`;
        const porClaveNV = {};
        (data.noVisitas || []).forEach(v => {
          porClaveNV[clave(v)] = v;
        });
        let cambiosLocalesNV = 0;
        noVisitasLocales.forEach(v => {
          const k = clave(v);
          const enNube = porClaveNV[k];
          if (!enNube) {
            porClaveNV[k] = v;
            cambiosLocalesNV++;
            return;
          }
          const uL = Number(v._upd) || 0,
            uN = Number(enNube._upd) || 0;
          if (uL > uN) {
            porClaveNV[k] = v;
            cambiosLocalesNV++;
          }
        });
        const mergedNV = Object.values(porClaveNV);
        setNoVisitas(mergedNV);
        if (cambiosLocalesNV > 0) {
          console.log("Merge: " + cambiosLocalesNV + " marcas de visita locales más nuevas, sincronizando");
          setTimeout(() => syncData({
            noVisitas: mergedNV
          }), 2000);
        }
      }
      if (data.recordatorios?.length) setRecordatorios(data.recordatorios);
      if (data.prospectos?.length) setProspectos(data.prospectos);
      if (data.mantVeh?.length) localStorage.setItem("rm_mant_vehiculo_v1", JSON.stringify(data.mantVeh));
      if (data.histPrecios?.length) localStorage.setItem("rm_lc_hist_precios", JSON.stringify(data.histPrecios));
      if (data.horaAvisoCierre) localStorage.setItem("rm_hora_notif_cierre", data.horaAvisoCierre);
      if (data.horasAvisoTrans) localStorage.setItem("rm_horas_notif_trans", JSON.stringify(data.horasAvisoTrans));
      if (data.diasAvisoMant) localStorage.setItem("rm_dias_notif_mant", data.diasAvisoMant.join(','));
      if (typeof data.ecSincToken === "string") {
        window._srEcTokenNube = data.ecSincToken;
        if (data.ecSincToken && !localStorage.getItem("sr_ec_token")) localStorage.setItem("sr_ec_token", data.ecSincToken);
      }
      if (data.zonasReparto && Object.keys(data.zonasReparto).length) setZonasReparto(data.zonasReparto);
      if (window.flcRestaurarVehiculo) window.flcRestaurarVehiculo(data);
      if (data.repartos?.length) {
        setRepartos(data.repartos);
        try {
          localStorage.setItem("rm_repartos_v1", JSON.stringify(data.repartos));
        } catch {}
      }
      // Refrescar logo desde licencia
      const lic = (() => {
        try {
          return JSON.parse(localStorage.getItem("rm_licencia_dueno") || "null");
        } catch {
          return null;
        }
      })();
      if (lic?.codigo && window.dbLicencias) {
        window.dbLicencias.collection("licencias").doc(lic.codigo).get().then(doc => {
          if (doc.exists) {
            const d = doc.data();
            if (d.logo !== undefined && d.logo !== lic.logo) {
              lic.logo = d.logo;
              localStorage.setItem("rm_licencia_dueno", JSON.stringify(lic));
            }
          }
        }).catch(() => {});
      }
      setSyncStatus("saved");
      setTimeout(() => setSyncStatus("idle"), 2000);
    });

    // Refrescar ventas/clientes/planillas del repartidor cada 60 segundos automáticamente.
    // OJO: acá NO hay que pisar nunca sin comparar — el dueño puede tener un
    // cambio recién hecho (ej. cobrar un saldo) que todavía no terminó de
    // sincronizarse cuando cae este refresh; si lo pisamos, se pierde.
    const _refreshInterval = setInterval(() => {
      cloudLoad(uid, negocioId).then(function (data) {
        if (!data) return;
        if (data.ventas?.length) setVentasRaw(prev => {
          // Merge por id + _upd: agrega ventas nuevas del repartidor Y
          // actualiza las que cambiaron en la nube, sin perder ediciones
          // locales más nuevas que todavía no se subieron.
          const porId = {};
          prev.forEach(v => {
            porId[v.id] = v;
          });
          let huboCambios = false;
          data.ventas.forEach(v => {
            const local = porId[v.id];
            if (!local) {
              porId[v.id] = v;
              huboCambios = true;
              return;
            }
            const uL = Number(local._upd) || 0,
              uN = Number(v._upd) || 0;
            if (uN > uL) {
              porId[v.id] = v;
              huboCambios = true;
            }
          });
          return huboCambios ? Object.values(porId) : prev;
        });
        if (data.clientes?.length) setClientes(prev => {
          const porId = {};
          prev.forEach(c => {
            porId[c.id] = c;
          });
          let huboCambios = false;
          data.clientes.forEach(c => {
            const local = porId[c.id];
            if (!local) {
              porId[c.id] = c;
              huboCambios = true;
              return;
            }
            const uL = Number(local._upd) || 0,
              uN = Number(c._upd) || 0;
            if (uN > uL) {
              porId[c.id] = c;
              huboCambios = true;
            }
          });
          return huboCambios ? Object.values(porId) : prev;
        });
        if (data.planillas) setPlanillas(prev => {
          const merged = {
            ...prev
          };
          let huboCambios = false;
          Object.keys(data.planillas).forEach(dia => {
            const nub = data.planillas[dia];
            const loc = prev[dia];
            if (!loc) {
              merged[dia] = nub;
              huboCambios = true;
              return;
            }
            const uL = Number(loc?._upd) || 0,
              uN = Number(nub?._upd) || 0;
            if (uN > uL) {
              merged[dia] = nub;
              huboCambios = true;
            }
          });
          return huboCambios ? merged : prev;
        });
      }).catch(() => {});
    }, 60000);
    return () => clearInterval(_refreshInterval);
  }, []);

  // Ref siempre actualizado — evita datos viejos en el debounce
  const estadoRef = React.useRef({
    clientes,
    ventas,
    planillas,
    stock: stockNorm,
    productos,
    noVisitas,
    recordatorios,
    ajustesEnvases,
    movStock,
    prospectos
  });
  // Guards anti doble-tap: evitan sumar/restar el saldo dos veces si el
  // cartel de confirmación tarda en desaparecer y se vuelve a tocar el botón.
  const ultimoRegistroRef = React.useRef({
    firma: null,
    ts: 0
  });
  const ultimoBorradoRef = React.useRef({
    id: null,
    ts: 0
  });
  const [deshacerVenta, setDeshacerVenta] = React.useState(null);
  const deshacerTimerRef = React.useRef(null);
  const ultimoEditadoRef = React.useRef({
    firma: null,
    ts: 0
  });
  // Cobros de deuda → Emma Control comercial, uno por uno (13/12/2026).
  // Solo encola lo que cambió desde el último envío de este dispositivo.
  React.useEffect(() => {
    if (window.srECC) window.srECC.revisarCobros(ventas);
  }, [ventas]);
  window._srGuardarTokenEC = t => syncData({
    ecSincToken: t
  });
  const ultimoClienteBorradoRef = React.useRef({
    id: null,
    ts: 0
  });
  React.useEffect(() => {
    estadoRef.current = {
      clientes,
      ventas,
      planillas,
      stock: stockNorm,
      productos,
      noVisitas,
      recordatorios,
      zonasReparto,
      repartos,
      cargasDia: cargasDiaRaw,
      perdidas,
      ajustesEnvases,
      movStock,
      prospectos
    };
  });

  // Descarga un archivo JSON al PC — usado por la limpieza automática de
  // abajo, para que quede un registro a mano además del que se guarda en
  // Firebase (por si algún día hace falta mirarlo sin entrar a la nube).
  const _descargarArchivoLC = (nombre, contenido) => {
    try {
      const blob = new Blob([JSON.stringify(contenido, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (e) {
      console.warn("No se pudo descargar el archivo de respaldo:", e);
    }
  };

  // ── LIMPIEZA AUTOMÁTICA de ventas y marcas "no está/no quiere" antiguas ──
  // Esta app todavía no tenía ninguna de las dos — sin este límite, con el
  // tiempo se acumulan miles de registros que hacen cada vez más lenta la
  // carga (esto ya pasó en La Catalina, con 1027 marcas acumuladas sin
  // límite). Archiva a Firebase y borra localmente lo de más de 3 meses.
  React.useEffect(() => {
    if (!window.db || !negocioId) return;
    const hoy = new Date();
    const limite = new Date(hoy.getFullYear(), hoy.getMonth() - 3, hoy.getDate());
    const limiteKey = limite.toLocaleDateString("en-CA");
    const col = window.db.collection("negocios").doc(negocioId).collection("datos");
    if (ventas && ventas.length) {
      const yaHasta = localStorage.getItem("rm_archivado_ventas_hasta") || "";
      if (yaHasta < limiteKey) {
        const viejas = ventas.filter(v => v.fechaKey && v.fechaKey < limiteKey);
        if (!viejas.length) {
          localStorage.setItem("rm_archivado_ventas_hasta", limiteKey);
        }
        if (viejas.length) {
          col.doc("archivo_ventas_" + limiteKey).set({
            d: viejas,
            archivadasEl: hoy.toISOString()
          }).then(() => {
            // Releer localStorage FRESCO acá (no la `ventas` capturada al
            // montar el efecto): si llegó una venta nueva por sync mientras
            // se archivaba, filtrar el array viejo la borraría. Se borran
            // sólo los ids que efectivamente se archivaron. Portado de La
            // Catalina.
            const idsViejas = new Set(viejas.map(v => v.id));
            let actualLS = [];
            try {
              actualLS = JSON.parse(localStorage.getItem("rm_ventas_v3") || "[]");
            } catch {
              actualLS = ventasRaw || [];
            }
            const recientes = actualLS.filter(v => !idsViejas.has(v.id));
            if (recientes.length < actualLS.length) {
              console.log("Limpieza automática: archivadas " + viejas.length + " ventas antiguas en Firebase");
              setVentasRaw(recientes);
              syncData({
                ventas: recientes
              });
              _descargarArchivoLC(`ventas-archivadas_${limiteKey}.json`, viejas);
              // Avisar por email: de los clientes con ventas en este archivado,
              // ¿cuáles tienen deuda (saldo negativo) ahora mismo? El saldo total
              // sigue siendo correcto — lo que se va del panel principal es el
              // DETALLE de esas ventas puntuales (queda en el archivo descargado).
              const idsAfectados = new Set(viejas.map(v => v.clienteId));
              const deudores = clientes.filter(c => idsAfectados.has(c.id) && (Number(c.saldo) || 0) < 0);
              if (deudores.length && window.enviarEmailBrevoRM && emailProp) {
                const filas = deudores.map(c => `<tr><td style="padding:6px 10px;border-bottom:1px solid #eee">${c.nombre}</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;color:#c93030">$${Math.abs(Number(c.saldo) || 0).toLocaleString("es-AR")}</td></tr>`).join("");
                window.enviarEmailBrevoRM({
                  to: emailProp,
                  toName: perfil?.negocio || "",
                  subject: `⚠️ ${deudores.length} cliente(s) con deuda — historial archivado`,
                  htmlContent: `<div style="font-family:sans-serif;padding:20px;max-width:500px">
                    <h2 style="color:#c93030">⚠️ Ojo con estos clientes</h2>
                    <p>Se acaba de archivar el historial de ventas de más de 3 meses. Los siguientes clientes tienen ventas en ese archivado y <b>siguen debiendo</b> a día de hoy:</p>
                    <table style="width:100%;border-collapse:collapse;margin:12px 0">${filas}</table>
                    <p style="font-size:13px;color:#666">El saldo de cada uno sigue siendo el correcto — lo que ya no vas a ver en la app es el DETALLE de esas ventas puntuales. Quedaron guardadas en el archivo <b>ventas-archivadas_${limiteKey}.json</b> que se descargó en la PC, y también en Firebase por las dudas.</p>
                  </div>`
                }).catch(() => {});
              }
            }
            localStorage.setItem("rm_archivado_ventas_hasta", limiteKey);
          }).catch(e => console.warn("No se pudieron archivar ventas antiguas:", e));
        }
      }
    }
    if (noVisitas && noVisitas.length) {
      const yaHastaNV = localStorage.getItem("rm_archivado_novisitas_hasta") || "";
      if (yaHastaNV < limiteKey) {
        const viejasNV = noVisitas.filter(v => v.fecha && v.fecha < limiteKey);
        if (!viejasNV.length) {
          localStorage.setItem("rm_archivado_novisitas_hasta", limiteKey);
        }
        if (viejasNV.length) {
          col.doc("archivo_novisitas_" + limiteKey).set({
            d: viejasNV,
            archivadasEl: hoy.toISOString()
          }).then(() => {
            // Mismo criterio que arriba: releer localStorage fresco y borrar
            // sólo las claves archivadas, no filtrar el array capturado al
            // montar el efecto. Los registros de noVisitas no tienen id
            // propio (se identifican por clienteId+dia+fecha). Portado de
            // La Catalina.
            const claveNV = v => `${v.clienteId}|${v.dia}|${v.fecha}`;
            const clavesViejas = new Set(viejasNV.map(claveNV));
            let actualNV = [];
            try {
              actualNV = JSON.parse(localStorage.getItem("rm_novisitas_v1") || "[]");
            } catch {
              actualNV = noVisitas || [];
            }
            const recientesNV = actualNV.filter(v => !clavesViejas.has(claveNV(v)));
            if (recientesNV.length < actualNV.length) {
              console.log("Limpieza automática: archivadas " + viejasNV.length + " marcas de visita antiguas en Firebase");
              setNoVisitas(recientesNV);
              syncData({
                noVisitas: recientesNV
              });
              _descargarArchivoLC(`visitas-archivadas_${limiteKey}.json`, viejasNV);
            }
            localStorage.setItem("rm_archivado_novisitas_hasta", limiteKey);
          }).catch(e => console.warn("No se pudieron archivar marcas de visita antiguas:", e));
        }
      }
    }
  }, []); // solo al arrancar

  // ── Migración: minimoMensual → dispenser + dispenserProducto/dispenserMinimoMensual ──
  // La función de "consumo mínimo mensual" dejó de cobrarse sola (era un
  // cobro automático y silencioso, sin pantalla de revisión) y pasó a ser
  // manual, igual que en La Catalina: ahora se revisa y cobra desde
  // "🌡 Dispenser" (pestaña de Gestión de clientes), con botón "Cobrar
  // faltante" + confirm. Este efecto corre UNA sola vez (checkpoint en
  // localStorage) y copia los valores viejos (c.minimoMensual =
  // {activo, producto, cantidad}) a los campos nuevos (c.dispenserProducto,
  // c.dispenserMinimoMensual) para no perder lo que ya estaba configurado.
  // No borra minimoMensual: queda como historial.
  React.useEffect(() => {
    if (!clientes || !clientes.length) return;
    const MIGR_KEY = "rm_migracion_dispenser_v1";
    if (localStorage.getItem(MIGR_KEY)) return;
    const necesitaMigrar = c => c.minimoMensual && c.minimoMensual.activo && c.minimoMensual.producto && Number(c.minimoMensual.cantidad) > 0 && !c.dispenserProducto && !(Number(c.dispenserMinimoMensual) > 0);
    const aMigrar = clientes.filter(necesitaMigrar);
    if (aMigrar.length) {
      saveClientes(prev => prev.map(c => necesitaMigrar(c) ? {
        ...c,
        dispenserProducto: c.minimoMensual.producto,
        dispenserMinimoMensual: Number(c.minimoMensual.cantidad) || 0
      } : c));
      console.log(`Migración dispenser: ${aMigrar.length} cliente(s) con mínimo mensual (minimoMensual) pasados a los campos nuevos (dispenserProducto/dispenserMinimoMensual). Revisar cada uno tiene dispenser > 0 cargado para que el botón de configuración se vea en su ficha.`);
    }
    localStorage.setItem(MIGR_KEY, "1");
  }, [clientes]);

  // Respaldo COMPLETO descargable + restaurar (solo dueño)
  React.useEffect(() => {
    window._descargarRespaldo = () => {
      const mantVeh = (() => {
        try {
          return JSON.parse(localStorage.getItem("rm_mant_vehiculo_v1") || "[]");
        } catch {
          return [];
        }
      })();
      const data = {
        ...estadoRef.current,
        mantVeh,
        _respaldo: true,
        _app: "reparto-multi",
        _fecha: new Date().toISOString()
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const fkk = new Date().toLocaleDateString("es-AR").replace(/\//g, "-");
      a.href = url;
      a.download = `respaldo-completo_reparto_${fkk}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    window._restaurarRespaldo = data => {
      if (!data || typeof data !== "object") {
        alert("El archivo no es un respaldo válido.");
        return false;
      }
      try {
        // cloudSave de esta app escribe cada array COMPLETO (clientes,
        // ventas, etc.) de una — no borra registro por registro como en
        // Individual/La Catalina, así que no hay un "sinBorrar" que pasarle:
        // si acá se mandara el backup tal cual, se PISARÍA en la nube
        // cualquier venta/cliente más nuevo que otro aparato haya subido
        // después de que se hizo ese backup. Por eso primero se trae lo que
        // hay ahora en la nube y se MERGEA por id (gana el _upd más nuevo,
        // igual que el merge normal al cargar la app) antes de guardar.
        // Portado de La Catalina/Individual, adaptado a esta arquitectura.
        const mergePorId = (delBackup, deNube) => {
          const porId = {};
          (deNube || []).forEach(x => {
            if (x && x.id != null) porId[x.id] = x;
          });
          (delBackup || []).forEach(x => {
            if (!x || x.id == null) return;
            const enNube = porId[x.id];
            if (!enNube || (Number(x._upd) || 0) > (Number(enNube._upd) || 0)) {
              porId[x.id] = x;
            }
          });
          return Object.values(porId);
        };
        cloudLoad(uid, negocioId).then(deNube => {
          deNube = deNube || {};
          const clientesM = data.clientes !== undefined ? mergePorId(data.clientes, deNube.clientes) : undefined;
          const ventasM = data.ventas !== undefined ? mergePorId(data.ventas, deNube.ventas) : undefined;
          const noVisitasM = data.noVisitas !== undefined ? mergePorId(data.noVisitas, deNube.noVisitas) : undefined;
          const recordatoriosM = data.recordatorios !== undefined ? mergePorId(data.recordatorios, deNube.recordatorios) : undefined;
          const planillasM = data.planillas !== undefined ? { ...(deNube.planillas || {}), ...data.planillas } : undefined;
          if (clientesM !== undefined) setClientes(clientesM);
          if (ventasM !== undefined) setVentasRaw(ventasM);
          if (planillasM !== undefined) setPlanillas(planillasM);
          if (data.stock) setStock(normStock(data.stock));
          if (data.productos !== undefined) setProductos(data.productos || []);
          if (noVisitasM !== undefined) setNoVisitas(noVisitasM);
          if (data.perdidas !== undefined) setPerdidas(data.perdidas || []);
          if (data.ajustesEnvases !== undefined) setAjustesEnvases(data.ajustesEnvases || []);
          if (data.movStock !== undefined) setMovStock(data.movStock || []);
          if (data.auditoria !== undefined) setAuditoria(data.auditoria || []);
          if (recordatoriosM !== undefined) setRecordatorios(recordatoriosM);
          if (data.mantVeh !== undefined) {
            try {
              localStorage.setItem("rm_mant_vehiculo_v1", JSON.stringify(data.mantVeh || []));
            } catch {}
          }
          try {
            syncData({
              clientes: clientesM,
              ventas: ventasM,
              planillas: planillasM,
              productos: data.productos,
              noVisitas: noVisitasM,
              recordatorios: recordatoriosM
            });
          } catch {}
        }).catch(e => console.warn("Restaurar: no se pudo mergear con la nube, se aplicó el backup tal cual localmente.", e));
        return true;
      } catch (e) {
        alert("Error al restaurar: " + e.message);
        return false;
      }
    };
    return () => {
      delete window._descargarRespaldo;
      delete window._restaurarRespaldo;
    };
  }, []);

  // Auto backup DIARIO a localStorage
  React.useEffect(() => {
    const ultimoBackup = localStorage.getItem("rm_lc_ultimo_backup");
    const hoy = new Date().toLocaleDateString("en-CA");
    if (ultimoBackup === hoy) return; // ya se hizo hoy
    try {
      // Borrar los backups que sobran de los últimos 7 ANTES de escribir el
      // nuevo (no después): si el almacenamiento está casi lleno, escribir
      // primero podría fallar por quedarse sin lugar. Portado de La Catalina.
      const keysViejas = Object.keys(localStorage).filter(k => k.startsWith("rm_lc_backup_")).sort().reverse();
      keysViejas.slice(6).forEach(k => localStorage.removeItem(k));
      try {
        localStorage.setItem("rm_lc_backup_" + hoy, JSON.stringify({
          clientes,
          ventas,
          planillas
        }));
        localStorage.setItem("rm_lc_ultimo_backup", hoy);
        console.log("Auto-backup diario guardado:", hoy);
      } catch (e2) {
        localStorage.removeItem("rm_lc_backup_" + hoy);
        throw e2;
      }
    } catch (e) {
      console.warn("Auto-backup falló:", e);
    }
  }, []);
  const syncData = (overrides = {}) => {
    if (!window.db) return;
    setSyncStatus("saving");
    // Foto de cómo estaban las cosas ACÁ (en esta pantalla) antes de este
    // cambio puntual — hace falta para poder mergear bien con la nube más
    // abajo (para saber, por ejemplo, qué venta se borró de verdad acá y
    // cuál simplemente no se tocó en este guardado).
    const prevData = estadoRef.current;
    const mantVehActual = (() => {
      try {
        return JSON.parse(localStorage.getItem("rm_mant_vehiculo_v1") || "[]");
      } catch {
        return [];
      }
    })();
    const histPreciosActual = (() => {
      try {
        return JSON.parse(localStorage.getItem("rm_lc_hist_precios") || "[]");
      } catch {
        return [];
      }
    })();
    const data = {
      ...prevData,
      ...overrides,
      noVisitas: overrides.noVisitas !== undefined ? overrides.noVisitas : prevData.noVisitas || [],
      recordatorios: overrides.recordatorios !== undefined ? overrides.recordatorios : prevData.recordatorios || [],
      mantVeh: overrides.mantVeh || mantVehActual,
      histPrecios: overrides.histPrecios || histPreciosActual,
      zonasReparto: overrides.zonasReparto || prevData.zonasReparto || {},
      costosVehiculo: overrides.costosVehiculo || prevData.costosVehiculo || (window.flcLeer ? window.flcLeer("costos_vehiculo_v1", undefined) : undefined),
      casaUbicacion: overrides.casaUbicacion || prevData.casaUbicacion || (window.flcLeer ? window.flcLeer("casa_ubicacion_v1", undefined) : undefined),
      repartos: overrides.repartos || prevData.repartos || [],
      horaAvisoCierre: overrides.horaAvisoCierre || localStorage.getItem('rm_hora_notif_cierre') || '18:00',
      horasAvisoTrans: overrides.horasAvisoTrans || (() => {
        try {
          return JSON.parse(localStorage.getItem('rm_horas_notif_trans') || '["13:00","19:00"]');
        } catch {
          return ['13:00', '19:00'];
        }
      })(),
      diasAvisoMant: overrides.diasAvisoMant || (localStorage.getItem('rm_dias_notif_mant') || '3,2,1,0').split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n)),
      // Código de Emma Control: compartido para que todos los celulares del
      // negocio manden (13/12/2026).
      ecSincToken: overrides.ecSincToken !== undefined ? overrides.ecSincToken : localStorage.getItem('sr_ec_token') || window._srEcTokenNube || ''
    };
    estadoRef.current = data;
    debounceSave(() => {
      const guardarFinal = toSave => {
        cloudSave(toSave, uid, negocioId).then(function (ok) {
          if (ok) {
            localStorage.removeItem("sr_offline_pending");
            setPendingOfflineSync(false);
            setSyncStatus("saved");
          } else {
            // Puede que Firestore esté cacheando (persistence activa) → guardar cola igual
            try {
              localStorage.setItem("sr_offline_pending", JSON.stringify(toSave));
            } catch {}
            setPendingOfflineSync(true);
            setSyncStatus(navigator.onLine ? "error" : "offline_pending");
          }
        }).catch(function () {
          try {
            localStorage.setItem("sr_offline_pending", JSON.stringify(toSave));
          } catch {}
          setPendingOfflineSync(true);
          setSyncStatus(navigator.onLine ? "error" : "offline_pending");
        });
      };
      if (!navigator.onLine) {
        // Sin red → guardar en cola local
        try {
          localStorage.setItem("sr_offline_pending", JSON.stringify(data));
        } catch {}
        setPendingOfflineSync(true);
        setSyncStatus("offline_pending");
        return;
      }
      // Guardado seguro: traer lo último de la nube y pisar SOLO lo que este
      // guardado puntual cambió (según "overrides"), no toda la copia local.
      // Antes acá vivía el bug raíz de la app: el dueño (o un repartidor
      // guardando algo suyo segundos antes) podía perder su cambio de stock,
      // cierre de caja o agenda porque este guardado pisaba todo con una
      // copia local vieja.
      cloudLoad(uid, negocioId).then(function (fresh) {
        if (!fresh) {
          guardarFinal(data);
          return;
        }
        const merged = {
          ...fresh,
          ...data
        };
        if (overrides.ventas !== undefined) {
          merged.ventas = mergeArrayPorClave(prevData.ventas, data.ventas, fresh.ventas, v => v.id);
        }
        // "clientes" se mergea SIEMPRE, no sólo cuando este guardado los
        // tocó: cloudSave usa el cliente de cada venta para saber a qué
        // reparto pertenece. Si la copia local del dueño estuviera un
        // poco vieja (por ejemplo, un repartidor agregó un cliente nuevo
        // mientras esta pantalla estaba abierta), una venta se podía
        // guardar en el reparto equivocado y aparecer duplicada.
        merged.clientes = mergeClientesPorUpd(prevData.clientes, overrides.clientes !== undefined ? data.clientes : prevData.clientes, fresh.clientes);
        if (overrides.planillas !== undefined) {
          merged.planillas = mergePorClavesCambiadas(prevData.planillas, data.planillas, fresh.planillas);
        }
        if (overrides.stock !== undefined) {
          merged.stock = mergeNumericoConDeltas(prevData.stock, data.stock, fresh.stock);
        }
        if (overrides.cargasDia !== undefined) {
          merged.cargasDia = mergeNumericoConDeltas(prevData.cargasDia, data.cargasDia, fresh.cargasDia);
        }
        if (overrides.productos !== undefined) {
          merged.productos = mergeArrayPorClave(prevData.productos, data.productos, fresh.productos, p => p.id);
        }
        if (overrides.perdidas !== undefined) {
          merged.perdidas = mergeArrayPorClave(prevData.perdidas, data.perdidas, fresh.perdidas, p => p.id);
        }
        if (overrides.ajustesEnvases !== undefined) {
          merged.ajustesEnvases = mergeArrayPorClave(prevData.ajustesEnvases, data.ajustesEnvases, fresh.ajustesEnvases, a => a.id);
        }
        if (overrides.movStock !== undefined) {
          merged.movStock = mergeArrayPorClave(prevData.movStock, data.movStock, fresh.movStock, m => m.id);
        }
        if (overrides.recordatorios !== undefined) {
          merged.recordatorios = mergeArrayPorClave(prevData.recordatorios, data.recordatorios, fresh.recordatorios, r => r.id);
        }
        if (overrides.prospectos !== undefined) {
          merged.prospectos = mergeArrayPorClave(prevData.prospectos, data.prospectos, fresh.prospectos, p => p.id);
        }
        if (overrides.noVisitas !== undefined) {
          merged.noVisitas = mergeArrayPorClave(prevData.noVisitas, data.noVisitas, fresh.noVisitas, v => `${v.clienteId}|${v.dia}|${v.fecha}`);
        }
        guardarFinal(merged);
      }).catch(function () {
        guardarFinal(data);
      });
    });
  };

  // Todas aceptan un valor directo O una función (prev => nuevoValor). Usar
  // la forma función en cualquier lugar que calcule el nuevo valor a partir
  // del estado actual — así no se pierden cambios si dos acciones se
  // disparan casi juntas (incluye el refresh cada 60s de más arriba).
  const saveClientes = v => {
    setClientes(prev => {
      const base = typeof v === "function" ? v(prev) : v;
      const _t = Date.now();
      const vv = _soloUpdCambiados(prev, base, _t);
      syncData({
        clientes: vv
      });
      return vv;
    });
  };
  const saveVentas = v => {
    setVentasRaw(prev => {
      const nv = typeof v === "function" ? v(prev) : v;
      syncData({
        ventas: nv
      });
      return nv;
    });
  };
  const savePlanillasCloud = v => {
    setPlanillas(prev => {
      const next = typeof v === "function" ? v(prev) : v;
      syncData({
        planillas: next
      });
      return next;
    });
  };

  // Limpieza automática: partes-transferencia de pago mixto cuya venta principal ya no existe
  React.useEffect(() => {
    const huerfanas = ventasRaw.filter(v => v._esMixtoTrans && v._mixtoDe !== undefined && !ventasRaw.some(x => x.id === v._mixtoDe));
    if (huerfanas.length > 0) {
      const ids = new Set(huerfanas.map(v => v.id));
      setVentasRaw(ventasRaw.filter(v => !ids.has(v.id)));
    }
  }, [ventasRaw]);

  // ── MODO OFFLINE ──────────────────────────────────────────────────
  React.useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      // Al reconectar, si hay datos pendientes → intentar sync
      const pending = localStorage.getItem("sr_offline_pending");
      if (pending) {
        setSyncStatus("saving");
        try {
          // OJO: antes acá se hacía JSON.parse(pending) y se reenviaba ESA
          // foto vieja. Si pasó rato (o hubo más cambios mientras tanto)
          // reenviarla podía pisar datos más nuevos sin pasar por ningún
          // merge. Usar estadoRef.current en cambio: es el estado más
          // actualizado que existe en memoria, así el reintento siempre
          // manda lo más nuevo, nunca una foto vieja.
          const data = estadoRef.current;
          cloudSave(data, uid, negocioId).then(ok => {
            if (ok) {
              localStorage.removeItem("sr_offline_pending");
              setPendingOfflineSync(false);
              setSyncStatus("saved");
              setTimeout(() => setSyncStatus("idle"), 2500);
            } else {
              setSyncStatus("error");
              setTimeout(() => setSyncStatus("offline_pending"), 3000);
            }
          }).catch(() => {
            setSyncStatus("error");
            setTimeout(() => setSyncStatus("offline_pending"), 3000);
          });
        } catch {
          localStorage.removeItem("sr_offline_pending");
          setPendingOfflineSync(false);
        }
      }
    };
    const goOffline = () => {
      setIsOnline(false);
      setSyncStatus("offline");
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    // Reintento periódico: cubre el caso de un guardado que falló ESTANDO
    // online (permisos, cuota momentánea) — sin esto, solo se reintentaba
    // al pasar de sin señal a con señal.
    const reintentoPeriodico = setInterval(() => {
      if (navigator.onLine && localStorage.getItem("sr_offline_pending")) goOnline();
    }, 45000);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      clearInterval(reintentoPeriodico);
    };
  }, []);

  // ── NOTIFICACIONES ─────────────────────────────────────────────────
  // Los avisos (cierre, mantenimiento, transferencias, agenda) los manda el
  // servidor (GitHub Actions) por push real — funciona con la app cerrada.
  // Acá solo pedimos permiso; la suscripción vive en index.html.
  React.useEffect(() => {
    if (!("Notification" in window)) return;
    if (Notification.permission === "default") Notification.requestPermission();
  }, []);

  // ── INFORMES PDF ─────────────────────────────────────────────────
  const {
    enviarDiario,
    enviarSemanal,
    enviarMensual
  } = usarInformes({
    ventas,
    clientes,
    planillas,
    noVisitas: noVisitas || [],
    productos,
    repartoId: repartoActual?.id
  });
  const cerrarDia = async (fecha, dia, imgData) => {
    const key = `sr_informe_${claveDiaReparto(dia, fecha, repartoActual?.id)}`;
    const envios = Number(localStorage.getItem(key) || 0);
    if (envios >= 3) return false; // máximo 3 envíos por planilla (día+fecha+reparto)
    setSyncStatus("saving");
    const ok = await enviarDiario(fecha, dia, imgData);
    if (ok) {
      localStorage.setItem(key, String(envios + 1));
      // Sábado → también enviar semanal (solo la primera vez)
      const d = new Date(fecha + "T12:00:00");
      if (d.getDay() === 6 && !localStorage.getItem(`sr_informe_sem_${fecha}`)) {
        const okSem = await enviarSemanal(fecha);
        if (okSem) localStorage.setItem(`sr_informe_sem_${fecha}`, "1");
      }
      // Último día hábil del mes → también mensual (solo la primera vez)
      const manana = new Date(d);
      manana.setDate(d.getDate() + 1);
      const esUltimoDiaHabil = manana.getMonth() !== d.getMonth() || manana.getDay() === 6 && manana.getDate() > 25;
      if (esUltimoDiaHabil && !localStorage.getItem(`sr_informe_mes_${d.getFullYear()}_${d.getMonth() + 1}`)) {
        const okMes = await enviarMensual(d.getMonth() + 1, d.getFullYear());
        if (okMes) localStorage.setItem(`sr_informe_mes_${d.getFullYear()}_${d.getMonth() + 1}`, "1");
      }
    }
    setSyncStatus(ok ? "saved" : "error");
    setTimeout(() => setSyncStatus("idle"), 3000);
    return ok;
  };
  const saveStock = v => {
    setStock(prev => {
      const next = typeof v === "function" ? v(prev) : v;
      syncData({
        stock: next
      });
      return next;
    });
  };
  const saveProductos = v => {
    setProductos(prev => {
      const base = typeof v === "function" ? v(prev) : v;
      // Estampar _upd solo en los productos que cambiaron de verdad (ver
      // _soloUpdCambiados más arriba) — estampar TODOS pisaba tombstones de
      // borrado en otros dispositivos y resucitaba productos eliminados.
      const _t = Date.now();
      const next = _soloUpdCambiados(prev, base, _t);
      // Registrar cambio de precio en historial
      const hoy = (() => {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      })();
      const histPrecios = JSON.parse(localStorage.getItem("rm_lc_hist_precios") || "[]");
      histPrecios.push({
        fecha: hoy,
        productos: next.map(p => ({
          nombre: p.nombre,
          precio: p.precio,
          costo: p.costo
        }))
      });
      localStorage.setItem("rm_lc_hist_precios", JSON.stringify(histPrecios.slice(-50)));
      syncData({
        productos: next
      });
      return next;
    });
  };
  // cargasDia ahora vive por reparto: {[repartoId]: {Lunes:{...}, Martes:{...}, ...}}.
  // Migración: si lo guardado es el formato viejo (plano, sin reparto — las
  // claves de primer nivel son directamente los días), se asigna al primer
  // reparto configurado la primera vez que se detecta.
  const [cargasDiaRaw, setCargasDiaRaw] = useLS("rm_cargas_dia_v1", {});
  const cargasDiaPorReparto = React.useMemo(() => {
    const c = cargasDiaRaw || {};
    const esFormatoViejo = DIAS.some(d => c[d]);
    if (esFormatoViejo && repartos && repartos[0]) return {
      [repartos[0].id]: c
    };
    return c;
  }, [JSON.stringify(cargasDiaRaw), JSON.stringify(repartos)]);
  const saveCargasDia = v => {
    setCargasDiaRaw(prev => typeof v === "function" ? v(prev) : v);
  };
  // Carga diaria de UN reparto puntual — lo que usan InicioReparto/StockGeneral
  const cargasDiaDe = repartoId => repartoId && cargasDiaPorReparto[repartoId] || CARGA_DIA_DEFAULT;
  const saveCargasDiaDe = (repartoId, v) => {
    if (!repartoId) return;
    saveCargasDia(prev => {
      const base = prev && prev[repartoId] || CARGA_DIA_DEFAULT;
      const nuevo = typeof v === "function" ? v(base) : v;
      return {
        ...prev,
        [repartoId]: nuevo
      };
    });
  };
  const saveNoVisitas = v => {
    setNoVisitas(prev => {
      const next = typeof v === "function" ? v(prev) : v;
      syncData({
        noVisitas: next
      });
      return next;
    });
  };
  const cliente = clientes.find(c => c.id === clienteId) || null;
  // A qué pantalla vuelve el perfil del cliente ("Volver", "Eliminar
  // cliente") según por dónde se entró — ver comentario junto a
  // origenDetalle más arriba. Portado de La Catalina.
  const pantallaOrigenDetalle = () => ({
    clientes: "clientes",
    gestion: "gestionClientes",
    agenda: "agenda",
    dormidos: "clientesDormidos",
    mapa: "mapaClientes",
    resumen: "resumen",
    diasReparto: "diasReparto"
  })[origenDetalle] || "clientes";
  const irA = p => {
    const needsDia = ["diaPrincipal", "selectorFechaClientes", "selectorFechaPlanilla", "inicioReparto", "clientes", "detalleCliente", "venta", "planilla"]; // historial does NOT need dia
    if (needsDia.includes(p) && !diaActual) {
      setPantalla("menu");
      window.history.pushState({
        pantalla: "menu"
      }, '', '#menu');
      window.scrollTo(0, 0);
      return;
    }
    setPantalla(p);
    window.scrollTo(0, 0);
    window.history.pushState({
      pantalla: p
    }, '', `#${p}`);
  };
  window._lcIrInicio = () => irA("menu");
  window._flcIrA = irA;
  window._flcClientes = clientes;
  window._flcColDatos = () => negocioId ? window.db.collection("negocios").doc(negocioId).collection("datos") : null;

  // Handle back button
  React.useEffect(() => {
    const handler = e => {
      const p = e.state?.pantalla || "portada";
      const needsDia = ["diaPrincipal", "selectorFechaClientes", "selectorFechaPlanilla", "inicioReparto", "clientes", "detalleCliente", "venta", "planilla"]; // historial does NOT need dia
      if (needsDia.includes(p) && !diaActual) {
        setPantalla("menu");
        return;
      }
      setPantalla(p);
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', handler);
    return () => window.removeEventListener('popstate', handler);
  }, []);
  // ── Ajusta stock.casa (depósito) cuando se crea o edita el fijo de
  // envases/dispenser de un cliente. Antes esto NO pasaba en ningún lado:
  // al dar de alta un cliente con envases fijos (o un dispenser), esos
  // envases nunca se descontaban del depósito — el stock quedaba mal desde
  // el primer día. "antes" = valores previos (null si es alta nueva),
  // "despues" = valores nuevos.
  const ajustarStockFijoCliente = (antes, despues) => {
    const a = antes || {};
    const d = despues || {};
    const delta = {
      sifon: (Number(d.sifon) || 0) - (Number(a.sifon) || 0),
      bidon10: (Number(d.bidon10) || 0) - (Number(a.bidon10) || 0),
      bidon20: (Number(d.bidon20) || 0) - (Number(a.bidon20) || 0),
      dispenser: (Number(d.dispenser) || 0) - (Number(a.dispenser) || 0)
    };
    if (!delta.sifon && !delta.bidon10 && !delta.bidon20 && !delta.dispenser) return;
    setStock(prev => {
      const s = JSON.parse(JSON.stringify(normStock(prev)));
      if (!s.casa) s.casa = { sifon: 0, bidon10: 0, bidon20: 0, dispenser: 0 };
      s.casa.sifon = Math.max(0, (s.casa.sifon || 0) - delta.sifon);
      s.casa.bidon10 = Math.max(0, (s.casa.bidon10 || 0) - delta.bidon10);
      s.casa.bidon20 = Math.max(0, (s.casa.bidon20 || 0) - delta.bidon20);
      s.casa.dispenser = Math.max(0, (s.casa.dispenser || 0) - delta.dispenser);
      syncData({
        stock: s
      });
      return s;
    });
  };
  const updateCliente = (id, cambios) => {
    const antes = clientes.find(c => c.id === id);
    saveClientes(prev => prev.map(c => c.id === id ? {
      ...c,
      ...cambios
    } : c));
    if (antes) ajustarStockFijoCliente(antes, { ...antes, ...cambios });
  };
  const savePlanilla = (dia, datos) => {
    savePlanillasCloud(prev => ({
      ...prev,
      [dia]: {
        ...datos,
        _upd: Date.now()
      }
    }));
  };
  const getPlanilla = dia => planillas[dia] || planillaDiaVacia();

  // ── Reparación: cierres que quedaron marcados sólo en este dispositivo ──
  // Cerrar un día deja DOS marcas: una en localStorage (`cierre_<dia>_<fecha>_
  // <repartoId>`, que confirmarCierre escribe de inmediato) y `_diaCerrado` en
  // la planilla, que es la que sincroniza a la nube. Si está la primera y
  // falta la segunda, el cierre se hizo pero no llegó a guardarse (falló, o
  // un merge de la nube lo pisó justo después): el día se ve cerrado acá y
  // abierto en otro equipo. Se repone SÓLO la bandera — el movimiento de
  // stock del cierre ya se hizo en su momento y NO se repite. Portado de La
  // Catalina / Individual, adaptado a la clave con repartoId (claveDiaReparto).
  const cierresReparadosRef = React.useRef(false);
  React.useEffect(() => {
    if (cierresReparadosRef.current) return;
    const claves = Object.keys(planillas || {});
    if (claves.length === 0) return;
    const aReparar = claves.filter(k => {
      const pl = planillas[k];
      if (!pl || pl._diaCerrado) return false;
      try {
        // La clave de planilla es `dia_fecha` o `dia_fecha_repartoId`
        // (claveDiaReparto); la del cierre siempre lleva el 3er segmento,
        // vacío si no hay repartoId.
        const partes = k.split("_");
        const dia = partes[0];
        const fecha = partes[1];
        const repartoId = partes.length > 2 ? partes.slice(2).join("_") : "";
        return !!localStorage.getItem(`cierre_${dia}_${fecha}_${repartoId}`);
      } catch {
        return false;
      }
    });
    if (aReparar.length === 0) return;
    cierresReparadosRef.current = true; // una sola vez por sesión
    console.log(`✓ Reponiendo la marca de cierre en ${aReparar.length} planilla(s):`, aReparar);
    savePlanillasCloud(prev => {
      const next = {
        ...prev
      };
      aReparar.forEach(k => {
        if (next[k] && !next[k]._diaCerrado) {
          next[k] = {
            ...next[k],
            _diaCerrado: true,
            _upd: Date.now()
          };
        }
      });
      return next;
    });
  }, [planillas]);

  // Auto-guardado de planilla cuando todos los clientes del día tienen estado
  React.useEffect(() => {
    if (!diaActual || !fechaActual) return;
    const clientesDia = clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id));
    if (clientesDia.length === 0) return;
    const clientesDiaIds = new Set(clientesDia.map(c => c.id));
    const ventasDia = ventas.filter(v => v.dia === diaActual && v.fechaKey === fechaActual && clientesDiaIds.has(v.clienteId));
    const noVisitasDia = (noVisitas || []).filter(v => v.dia === diaActual && v.fecha === fechaActual && clientesDiaIds.has(v.clienteId));
    const atendidos = new Set(ventasDia.filter(v => !v._esCobro && !v._esAjuste).map(v => v.clienteId));
    const conEstado = new Set([...atendidos, ...noVisitasDia.map(v => v.clienteId)]);
    const todosVisitados = clientesDia.every(c => conEstado.has(c.id));
    if (!todosVisitados) return;
    // Calcular valores automáticos para la planilla
    const CAJON_SODA = 6;
    const getProdCosto = nombre => {
      const p = (productos || []).find(x => x.nombre === nombre);
      return p ? p.costo || 0 : 0;
    };
    const costSifon = getProdCosto("Sifón 1.5L") || 133.33;
    const costB10 = getProdCosto("Bidón 10L") || 800;
    const costB20 = getProdCosto("Bidón 20L") || 1100;
    const tots = {
      b10: {
        vacios: 0
      },
      b20: {
        vacios: 0
      },
      soda: {
        vacios: 0
      }
    };
    const prodKey = {
      "Bidón 10L": "b10",
      "Bidón 20L": "b20",
      "Sifón 1.5L": "soda"
    };
    ventasDia.forEach(v => v.detalle.forEach(d => {
      const k = prodKey[d.nombre];
      if (k) tots[k].vacios += d.cantidad;
    }));
    const sodaCajones = Math.floor(tots.soda.vacios / CAJON_SODA) || 0;
    // Pago mixto: venta principal pago="contado" con montoEfec+montoTrans
    const cobEfectivo = ventasDia.filter(v => v.pago === "contado" && !v._esMixtoTrans).reduce((a, v) => {
      const esMixto = (Number(v.montoTrans) || 0) > 0;
      return a + (esMixto ? Number(v.montoEfec) || 0 : (v.pagadoNum != null ? v.pagadoNum : v.neto) || 0);
    }, 0);
    const cobFiado = ventasDia.filter(v => v.pago === "fiado").reduce((a, v) => a + (v.neto || 0), 0);
    const cobTransBruto = ventasDia.filter(v => !v._esMixtoTrans).reduce((a, v) => {
      if (v.pago === "transferencia") return a + ((v.pagadoNum != null ? v.pagadoNum : v.neto) || 0);
      if (v.pago === "contado" && (Number(v.montoTrans) || 0) > 0) return a + (Number(v.montoTrans) || 0);
      return a;
    }, 0);
    const cobTransDesc = Math.round(cobTransBruto * 0.025);
    const planillaKey = claveDiaReparto(diaActual, fechaActual, repartoActual?.id);
    const planillaActual = planillas[planillaKey] || planillaDiaVacia();
    // Solo auto-completar campos vacíos, nunca pisar lo que el usuario editó
    const nueva = {
      ...planillaActual,
      fecha: planillaActual.fecha || fechaActual,
      efectivo: planillaActual.efectivo || (cobEfectivo > 0 ? String(Math.round(cobEfectivo)) : ""),
      fiado: planillaActual.fiado || (cobFiado > 0 ? String(Math.round(cobFiado)) : ""),
      retenciones: planillaActual.retenciones || (cobTransDesc > 0 ? String(cobTransDesc) : ""),
      _autoGuardado: true
    };
    // Solo guardar si cambió algo
    if (JSON.stringify(nueva) !== JSON.stringify(planillaActual)) {
      savePlanilla(planillaKey, nueva);
    }
  }, [ventas, noVisitas, clientes, diaActual, fechaActual, repartoActual]);
  const registrarNoQuiereConEnvases = (clienteIdObj, envPrest, envDev) => {
    const cli = clientes.find(c => c.id === clienteIdObj);
    const nv = [...(noVisitas || []).filter(v => !(v.clienteId === clienteIdObj && v.dia === diaActual && v.fecha === fechaActual)), {
      clienteId: clienteIdObj,
      dia: diaActual,
      fecha: fechaActual,
      motivo: "noquiso",
      _upd: Date.now()
    }];
    saveNoVisitas(nv);
    const _ep = (envPrest || []).filter(e => e.prod && Number(e.cant) > 0);
    const _ed = (envDev || []).filter(e => e.prod && Number(e.cant) > 0);
    if (_ep.length || _ed.length) {
      const fk = new Date().toLocaleDateString("en-CA");
      saveVentas(prev => [...prev, {
        id: Date.now(),
        clienteId: clienteIdObj,
        cliente: cli ? cli.nombre : "",
        dia: diaActual,
        fechaKey: fk,
        fecha: new Date().toLocaleString("es-AR"),
        hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
        detalle: [{
          nombre: "Movimiento de envases (No quiere)",
          cantidad: 1,
          precio: 0,
          total: 0
        }],
        pago: "-",
        obs: "Envases marcados al no comprar",
        neto: 0,
        bruto: 0,
        desc: 0,
        costo: 0,
        ganancia: 0,
        pagadoNum: 0,
        saldoDelta: 0,
        envPrest: _ep,
        envDev: _ed,
        _esAjuste: true
      }]);
      saveClientes(prev => aplicarMovimientoEnvases(prev, ventas, clienteIdObj, _ep, _ed));
    }
    return nv;
  };
  const registrarVenta = (ventaClienteId, detalle, pago, montoPagado, saldoAplicado, envPrest, envDev, obs, opcionSaldo, montoTrans2, saldoDeltaMixto, transConfirmadaInicial) => {
    // Resolver el cliente por id explícito en vez de depender del estado
    // global `cliente` — necesario para poder registrar desde la tarjeta
    // inline en ListaClientes, donde nunca se navegó a la pantalla "venta".
    const c = clientes.find(cl => cl.id === ventaClienteId);
    if (!c) {
      console.warn("registrarVenta: cliente no encontrado", ventaClienteId);
      return;
    }
    // Guard anti doble-tap: ignora una llamada idéntica al mismo cliente
    // dentro de 1.5s (botón sin lock + toque duplicado en el celular)
    const firmaReg = JSON.stringify({
      cid: c.id,
      detalle,
      pago,
      montoPagado,
      opcionSaldo
    });
    const ahoraReg = Date.now();
    if (ultimoRegistroRef.current.firma === firmaReg && ahoraReg - ultimoRegistroRef.current.ts < 1500) {
      console.warn("⚠️ Venta duplicada bloqueada (doble tap):", c.nombre);
      return;
    }
    ultimoRegistroRef.current = {
      firma: firmaReg,
      ts: ahoraReg
    };
    // Auto-detectar envases prestados (solo si no es cobro de deuda).
    // Si el cliente no tiene Fijos asignados (asignado === 0) puede ser
    // simplemente que nunca se le configuraron — no necesariamente que
    // TODO lo que lleva hoy sea prestado. Para no inflar "prestados" de
    // más con clientes nuevos o mal configurados, se auto-calibra el Fijo
    // (en vez de marcarlo como préstamo) cuando es la primera venta de ese
    // producto para el cliente, o cuando las últimas 2 cantidades vendidas
    // de ese producto coinciden (patrón estable → es su Fijo real).
    const envAutoDetect = [];
    const fijosAutoAjuste = {};
    if (opcionSaldo !== "cobro_deuda" && opcionSaldo !== "cambio_envase") {
      const campoFijo = Object.fromEntries((productos || []).filter(p => p.trackStock !== false && !p.esDispenser).map(p => [p.nombre, claveStockDeProducto(p)]));
      detalle.forEach(d => {
        const k = campoFijo[d.nombre];
        if (!k) return;
        const asignado = Number(c[k]) || 0;
        const extra = d.cantidad - asignado;
        if (extra <= 0) return;
        if ((envPrest || []).some(ep => ep.prod === d.nombre)) return;
        if (asignado === 0) {
          const cantsPrevias = ventas.filter(v => v.clienteId === c.id && !v._esCobro && !v._esCambio).map(v => (v.detalle || []).find(x => x.nombre === d.nombre)?.cantidad).filter(cant => cant !== undefined);
          const esPrimeraVez = cantsPrevias.length === 0;
          const ultimasDosIguales = cantsPrevias.length >= 2 && cantsPrevias.slice(-2).every(cant => cant === d.cantidad);
          if (esPrimeraVez || ultimasDosIguales) {
            fijosAutoAjuste[k] = d.cantidad;
            return;
          }
        }
        envAutoDetect.push({
          prod: d.nombre,
          cant: String(extra)
        });
      });
    }
    const envPrestFinal = [...(envPrest || []).filter(e => e.prod && e.cant), ...envAutoDetect.filter(e => !(envPrest || []).some(ep => ep.prod === e.prod))];

    // Pago mixto: UNA sola venta con ambos montos
    const esMixto = opcionSaldo === "mixto_ef" || opcionSaldo === "mixto_tr";
    const pagoReal = esMixto ? "mixto" : pago;
    const ef = esMixto ? opcionSaldo === "mixto_ef" ? Number(montoPagado) : Number(montoTrans2 || 0) : 0;
    const tr = esMixto ? opcionSaldo === "mixto_ef" ? Number(montoTrans2 || 0) : Number(montoPagado) : 0;
    const totalMixto = esMixto ? ef + tr : 0;
    const montoFinalCalc = esMixto ? String(totalMixto) : montoPagado;
    const deudaCobrada = opcionSaldo === "todo" && c.saldo < 0 ? Math.abs(c.saldo) : 0;
    const obsDeuda = deudaCobrada > 0 ? ` [Incluye deuda cobrada: $${deudaCobrada.toLocaleString("es-AR")}]` : "";
    const obsExtra = (esMixto && totalMixto > 0 ? ` [Mixto: ef $${ef} + tr $${tr}]` : "") + obsDeuda;
    const calc = calcVenta(detalle, pagoReal, montoFinalCalc, saldoAplicado, productos);
    const nuevaVenta = {
      id: Date.now(),
      clienteId: c.id,
      cliente: c.nombre,
      dia: diaActual,
      fechaKey: fechaActual,
      fecha: new Date().toLocaleString("es-AR"),
      hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
      detalle,
      pago: pagoReal,
      obs: (obs || "") + obsExtra,
      saldoAplicado: saldoAplicado || 0,
      envPrest: envPrestFinal,
      envDev: (envDev || []).filter(e => e.prod && e.cant),
      ...calc,
      montoTrans: esMixto ? tr : montoTrans2 || 0,
      montoEfec: esMixto ? ef : 0,
      transConfirmada: !!transConfirmadaInicial,
      _upd: Date.now(),
      ...(opcionSaldo === "cambio_envase" ? {
        _esCambio: true,
        neto: 0,
        bruto: 0,
        costo: 0,
        ganancia: 0
      } : {})
    };

    // UNA sola venta — sin duplicar
    saveVentas(prev => window.flcAplicarCobro && !nuevaVenta._esCambio && (Number(nuevaVenta.saldoDelta) || 0) > 0 ? window.flcAplicarCobro(prev, nuevaVenta, Number(nuevaVenta.saldoDelta) || 0, Number(c.saldo) || 0) : [...prev, nuevaVenta]);
    saveClientes(prev => aplicarMovimientoEnvases(prev, ventas, c.id, nuevaVenta.envPrest, nuevaVenta.envDev).map(c2 => c2.id === c.id ? {
      ...c2,
      ...fijosAutoAjuste,
      saldo: (Number(c2.saldo) || 0) + calc.saldoDelta
    } : c2));
    // Si el cliente tenía recordatorios pendientes en Agenda, se resuelven
    // solos al registrarle una venta — no hace falta ir a Agenda a tocar "✓".
    saveRecordatorios(prev => (prev || []).map(r => r.clienteId === c.id && !r.confirmado ? {
      ...r,
      confirmado: true,
      _upd: Date.now()
    } : r));
  };
  const renumerarTrasEliminar = (lista, clienteEliminado) => {
    const {
      dia,
      orden
    } = clienteEliminado;
    if (!orden) return lista;
    return lista.map(c => c.dia === dia && (c.orden || 0) > orden ? {
      ...c,
      orden: c.orden - 1
    } : c);
  };
  const eliminarCliente = clienteId => {
    // Guard anti doble-toque: ignora un segundo borrado del MISMO cliente
    // dentro de 3s (dos confirmaciones seguidas pueden hacer que el dedo
    // vuelva a tocar por las dudas).
    const ahoraDel = Date.now();
    if (ultimoClienteBorradoRef.current.id === clienteId && ahoraDel - ultimoClienteBorradoRef.current.ts < 3000) {
      console.warn("⚠️ Borrado de cliente duplicado bloqueado (doble toque):", clienteId);
      return;
    }
    ultimoClienteBorradoRef.current = {
      id: clienteId,
      ts: ahoraDel
    };
    const eliminado = clientes.find(c => c.id === clienteId);
    if (eliminado) {
      // Incluye lo FIJO + lo PRESTADO de cada producto (antes solo se
      // contaba el fijo — un cliente con envases prestados de más los
      // perdía sin dejar rastro al eliminarlo).
      const env = {
        sifon: (Number(eliminado.sifon) || 0) + (Number(eliminado.prestado?.sifon) || 0),
        bidon10: (Number(eliminado.bidon10) || 0) + (Number(eliminado.prestado?.bidon10) || 0),
        bidon20: (Number(eliminado.bidon20) || 0) + (Number(eliminado.prestado?.bidon20) || 0),
        dispenser: (Number(eliminado.dispenser) || 0) + (Number(eliminado.prestado?.dispenser) || 0)
      };
      const totalEnv = env.sifon + env.bidon10 + env.bidon20 + env.dispenser;
      if (totalEnv > 0) {
        const det = [env.sifon && `${env.sifon} Sifón 1.5L`, env.bidon10 && `${env.bidon10} Bidón 10L`, env.bidon20 && `${env.bidon20} Bidón 20L`, env.dispenser && `${env.dispenser} Dispenser`].filter(Boolean).join(" · ");
        const devolvio = window.confirm(`Borrando a "${eliminado.nombre}"...\n\nTenía estos envases:\n${det}\n\n¿Los devolvió?\n\n• Aceptar = SÍ, sumarlos al stock (Depósito)\n• Cancelar = NO, se dan por perdidos\n\n(Cualquiera de las dos opciones borra al cliente igual)`);
        if (devolvio) {
          setStock(prev => {
            const s = JSON.parse(JSON.stringify(prev));
            if (!s.casa) s.casa = {
              sifon: 0,
              bidon10: 0,
              bidon20: 0,
              dispenser: 0
            };
            s.casa.sifon = (s.casa.sifon || 0) + env.sifon;
            s.casa.bidon10 = (s.casa.bidon10 || 0) + env.bidon10;
            s.casa.bidon20 = (s.casa.bidon20 || 0) + env.bidon20;
            s.casa.dispenser = (s.casa.dispenser || 0) + env.dispenser;
            syncData({
              stock: s
            });
            return s;
          });
        } else {
          registrarPerdida(env, "Cliente eliminado sin recuperar envases", eliminado.nombre);
        }
      }
    }
    saveClientes(prev => {
      let nc = prev.filter(c => c.id !== clienteId);
      if (eliminado) nc = renumerarTrasEliminar(nc, eliminado);
      return nc;
    });
    saveVentas(prev => prev.filter(v => v.clienteId !== clienteId));
    irA("clientes");
  };

  // ── Retirar cliente (dar de baja sin borrar historial) ──────────────────
  // A diferencia de eliminarCliente, esto NO borra al cliente ni su
  // historial de ventas: solo le limpia la asignación de envases y lo marca
  // _retirado para que deje de aparecer en las listas del día. Pensado para
  // clientes que dejaron de comprar (4+ visitas seguidas sin compra) y hay
  // que recuperarles los envases, sin perder el registro de lo que compraron.
  const retirarCliente = clienteId => {
    const cli = clientes.find(c => c.id === clienteId);
    if (!cli) return;
    const totalEnvases = {
      sifon: (Number(cli.sifon) || 0) + (Number(cli.prestado?.sifon) || 0),
      bidon10: (Number(cli.bidon10) || 0) + (Number(cli.prestado?.bidon10) || 0),
      bidon20: (Number(cli.bidon20) || 0) + (Number(cli.prestado?.bidon20) || 0),
      dispenser: (Number(cli.dispenser) || 0) + (Number(cli.prestado?.dispenser) || 0)
    };
    const totalEnv = totalEnvases.sifon + totalEnvases.bidon10 + totalEnvases.bidon20 + totalEnvases.dispenser;
    let devolvio = true;
    if (totalEnv > 0) {
      const det = [totalEnvases.sifon && `${totalEnvases.sifon} Sifón 1.5L`, totalEnvases.bidon10 && `${totalEnvases.bidon10} Bidón 10L`, totalEnvases.bidon20 && `${totalEnvases.bidon20} Bidón 20L`, totalEnvases.dispenser && `${totalEnvases.dispenser} Dispenser`].filter(Boolean).join(" · ");
      devolvio = window.confirm(`Vas a retirar a "${cli.nombre}" (${det}) y darlo de baja del reparto.\n\n¿Los devolvió?\n\n• Aceptar = SÍ, sumarlos al stock (Depósito)\n• Cancelar = NO, se dan por perdidos\n\n(Cualquiera de las dos opciones lo retira igual)`);
    } else {
      if (!window.confirm(`Vas a retirar a ${cli.nombre} (ningún envase asignado) y darlo de baja del reparto. ¿Confirmás?`)) return;
    }
    if (totalEnv > 0 && devolvio) {
      setStock(prev => {
        const s = JSON.parse(JSON.stringify(prev || {}));
        if (!s.casa) s.casa = {
          sifon: 0,
          bidon10: 0,
          bidon20: 0,
          dispenser: 0
        };
        ["sifon", "bidon10", "bidon20", "dispenser"].forEach(k => {
          s.casa[k] = (s.casa[k] || 0) + (totalEnvases[k] || 0);
        });
        syncData({
          stock: s
        });
        return s;
      });
      if (window._rmRegistrarMovimientoStock) {
        const det = {};
        ["sifon", "bidon10", "bidon20", "dispenser"].forEach(k => {
          if (totalEnvases[k]) det[k] = totalEnvases[k];
        });
        if (Object.keys(det).length) window._rmRegistrarMovimientoStock("retiro", det, `Cliente retirado: ${cli.nombre}`);
      }
    } else if (totalEnv > 0 && !devolvio) {
      registrarPerdida(totalEnvases, "Cliente retirado sin recuperar envases (se fugó/desapareció)", cli.nombre);
    }
    saveClientes(prev => (prev || []).map(c => c.id === clienteId ? {
      ...c,
      sifon: 0,
      bidon10: 0,
      bidon20: 0,
      dispenser: 0,
      prestado: {},
      _retirado: true,
      _upd: Date.now()
    } : c));
  };

  // ── Registrar un envase roto/perdido EN CASA DE UN CLIENTE (sin borrarlo) ──
  // Usado por el panel de "romper/perder" en la ficha del cliente. A
  // diferencia de un editar cliente común, acá el envase NO volvió al
  // depósito — se rompió o se perdió estando afuera. Por eso reduce el
  // fijo/prestado del cliente directamente (sin acreditar nada a Casa) y
  // lo deja anotado en el historial de pérdidas para poder revisarlo.
  const registrarPerdidaCliente = (clienteId, producto, cantidad) => {
    let cant = Math.round(Number(cantidad) || 0);
    if (cant <= 0) return;
    const cli = clientes.find(c => c.id === clienteId);
    if (!cli) return;
    // Descuenta primero de lo PRESTADO (el envase roto puede ser uno
    // prestado, no necesariamente uno de los fijos) y, si sobra cantidad,
    // recién ahí del fijo — mismo criterio que aplicarMovimientoEnvases.
    const prestadoActual = prestadoClienteDe(cli, producto, ventas);
    const deLoPrestado = Math.min(prestadoActual, cant);
    const nuevoPrestado = prestadoActual - deLoPrestado;
    cant -= deLoPrestado;
    const nuevoValor = Math.max(0, (Number(cli[producto]) || 0) - cant);
    saveClientes(prev => prev.map(c => c.id === clienteId ? {
      ...c,
      [producto]: nuevoValor,
      prestado: {
        ...(c.prestado || {}),
        [producto]: nuevoPrestado
      }
    } : c));
    registrarPerdida({ [producto]: Math.round(Number(cantidad) || 0) }, "Roto/perdido en lo del cliente", cli.nombre);
  };

  const eliminarVenta = ventaId => {
    // Guard anti doble-tap: ignora un segundo borrado del MISMO id dentro
    // de 2s (el cartel de confirmación puede tardar en cerrarse).
    const ahoraDel = Date.now();
    if (ultimoBorradoRef.current.id === ventaId && ahoraDel - ultimoBorradoRef.current.ts < 2000) {
      console.warn("⚠️ Borrado duplicado bloqueado (doble tap):", ventaId);
      return;
    }
    ultimoBorradoRef.current = {
      id: ventaId,
      ts: ahoraDel
    };
    const v = ventas.find(x => x.id === ventaId);
    if (!v) return;
    const eraMixta = (Number(v.montoTrans) || 0) > 0;
    // Calculamos qué se borra y el ajuste de saldo AHORA MISMO, de forma
    // sincrónica — no depende de cuándo React decida correr el actualizador
    // de saveVentas.
    let ajusteSaldoExtra = 0;
    const idsABorrar = new Set([ventaId]);
    ventas.forEach(x => {
      const ligada = x._esMixtoTrans && (x._mixtoDe === ventaId || x._mixtoDe === undefined && eraMixta && x.clienteId === v.clienteId && x.fechaKey === v.fechaKey);
      if (ligada) {
        idsABorrar.add(x.id);
        if ((Number(x.saldoDelta) || 0) !== 0) ajusteSaldoExtra += Number(x.saldoDelta);
      }
    });
    // Guardar lo borrado para poder "Deshacer" — antes de tocar nada
    const ventasBorradas = ventas.filter(x => idsABorrar.has(x.id));
    // Cobro que ya fue a Emma Control por su cuenta: sacarlo de allá también.
    if (window.srECC) ventasBorradas.forEach(x => {
      if (window.srECC.esAparte(x)) window.srECC.enviarCobro(x, true);
    });
    // Dejar constancia en Auditoría (Config → Respaldo) de qué se borró —
    // una vez que sale de `ventas` no queda rastro en el historial del
    // cliente, así que si no se registra acá se pierde del todo.
    ventasBorradas.filter(x => !x._esMixtoTrans).forEach(x => {
      const det = (Array.isArray(x.detalle) ? x.detalle : Object.values(x.detalle || {})).map(d => `${d.cantidad}× ${d.nombre}`).join(", ");
      registrarAuditoria("eliminada", {
        clienteId: x.clienteId,
        cliente: x.cliente || "",
        fechaVenta: x.fecha || "",
        detalleTxt: det || "(sin productos)",
        pago: x.pago || "",
        monto: x.neto || 0
      });
    });
    const ajusteTotal = v.saldoDelta + ajusteSaldoExtra;
    if (deshacerTimerRef.current) clearTimeout(deshacerTimerRef.current);
    setDeshacerVenta({
      ventasBorradas,
      clienteId: v.clienteId,
      ajusteTotal,
      ts: Date.now()
    });
    deshacerTimerRef.current = setTimeout(() => setDeshacerVenta(null), 8000);
    saveVentas(prev => {
      let nv = prev.filter(x => !idsABorrar.has(x.id));
      // Si se borra un cobro, las ventas fiado que había saldado vuelven a quedar debiendo.
      if (window.flcRevertirCobro) ventasBorradas.forEach(b => {
        if (b._montosAplicados) nv = window.flcRevertirCobro(nv, b._montosAplicados);
      });
      nv = nv.filter(x => !(x._esMixtoTrans && x._mixtoDe !== undefined && !nv.some(y => y.id === x._mixtoDe)));
      return nv;
    });
    saveClientes(prev => aplicarMovimientoEnvases(prev, ventas, v.clienteId, v.envDev, v.envPrest).map(x => x.id === v.clienteId ? {
      ...x,
      saldo: (Number(x.saldo) || 0) - v.saldoDelta - ajusteSaldoExtra
    } : x));
  };
  const deshacerUltimaVenta = () => {
    if (!deshacerVenta) return;
    if (deshacerTimerRef.current) clearTimeout(deshacerTimerRef.current);
    const {
      ventasBorradas,
      clienteId,
      ajusteTotal
    } = deshacerVenta;
    saveVentas(prev => window.flcReaplicarBorradas ? window.flcReaplicarBorradas([...prev, ...ventasBorradas], ventasBorradas) : [...prev, ...ventasBorradas]);
    saveClientes(prev => {
      let out = prev;
      ventasBorradas.forEach(vb => {
        out = aplicarMovimientoEnvases(out, ventas, vb.clienteId, vb.envPrest, vb.envDev);
      });
      return out.map(x => x.id === clienteId ? {
        ...x,
        saldo: (Number(x.saldo) || 0) + ajusteTotal
      } : x);
    });
    setDeshacerVenta(null);
  };
  const editarVenta = (ventaId, detalle, pago, montoPagado, saldoAplicado, obs, montoTrans2, transConfirmadaNueva) => {
    // Guard anti doble-tap: ignora una segunda edición IDÉNTICA de la
    // MISMA venta dentro de 2s.
    const firmaEdit = JSON.stringify({
      ventaId,
      detalle,
      pago,
      montoPagado,
      saldoAplicado,
      montoTrans2,
      transConfirmadaNueva
    });
    const ahoraEdit = Date.now();
    if (ultimoEditadoRef.current.firma === firmaEdit && ahoraEdit - ultimoEditadoRef.current.ts < 2000) {
      console.warn("⚠️ Edición duplicada bloqueada (doble tap):", ventaId);
      return;
    }
    ultimoEditadoRef.current = {
      firma: firmaEdit,
      ts: ahoraEdit
    };
    const vV = ventas.find(v => v.id === ventaId);
    if (!vV) return;
    const esMixto = pago === "mixto";
    const ef = esMixto ? Number(montoPagado) || 0 : 0;
    const tr = esMixto ? Number(montoTrans2) || 0 : 0;
    // MIXTO (diseño Multi): UNA venta con pago "mixto" + montoEfec/montoTrans; cálculo con el total
    const calc = calcVenta(detalle, esMixto ? "contado" : pago, esMixto ? String(ef + tr) : montoPagado, saldoAplicado, productos);
    const obsLimpia = (obs || "").replace(/\s*\[Mixto:[^\]]*\]/g, "");
    const obsFinal = esMixto ? obsLimpia + ` [Mixto: ef $${ef} + tr $${tr}]` : obsLimpia;
    // netDeltaCambio: cuánto CAMBIA el saldo por esta edición — es un delta
    // puro, no depende del saldo actual del cliente (seguro de aplicar
    // después sobre el saldo más reciente, en vez del que había al abrir).
    // Un fiado que ya se cobró (todo o en parte) y ahora se pasa a otra forma de
    // pago: esa plata ya entró con el cobro, no se cuenta de nuevo.
    const montoYaCobradoFlc = window.flcMontoYaCobrado ? window.flcMontoYaCobrado(vV, esMixto ? "mixto" : pago) : 0;
    const netDeltaCambio = calc.saldoDelta - vV.saldoDelta - montoYaCobradoFlc;
    // Dejar constancia en Auditoría del antes/después — al editar se pisa
    // el valor viejo de la venta sin dejar rastro en el historial normal.
    if (vV.pago !== (esMixto ? "mixto" : pago) || (Number(vV.neto) || 0) !== (Number(calc.neto) || 0)) {
      const detAntes = (Array.isArray(vV.detalle) ? vV.detalle : Object.values(vV.detalle || {})).map(d => `${d.cantidad}× ${d.nombre}`).join(", ");
      const detDespues = detalle.map(d => `${d.cantidad}× ${d.nombre}`).join(", ");
      registrarAuditoria("editada", {
        clienteId: vV.clienteId,
        cliente: vV.cliente || "",
        fechaVenta: vV.fecha || "",
        pagoAntes: vV.pago || "",
        pagoDespues: esMixto ? "mixto" : pago,
        montoAntes: vV.neto || 0,
        montoDespues: calc.neto || 0,
        detalleAntes: detAntes || "(sin productos)",
        detalleDespues: detDespues || "(sin productos)"
      });
    }
    saveVentas(prev => {
      let nev = prev.filter(v => !(v._esMixtoTrans && v._mixtoDe === ventaId)); // limpiar restos de versiones viejas
      nev = nev.map(v => v.id === ventaId ? {
        ...vV,
        detalle,
        pago: esMixto ? "mixto" : pago,
        obs: obsFinal,
        saldoAplicado: saldoAplicado || 0,
        ...calc,
        montoEfec: esMixto ? ef : 0,
        montoTrans: esMixto ? tr : 0,
        transConfirmada: (esMixto ? tr > 0 : pago === "transferencia") ? !!transConfirmadaNueva : false,
        ...(montoYaCobradoFlc > 0 ? {
          _pagada: false,
          _montoPagadoAcum: 0
        } : {}),
        _upd: Date.now()
      } : v);
      return nev;
    });
    saveClientes(prev => prev.map(x => x.id === vV.clienteId ? {
      ...x,
      saldo: (Number(x.saldo) || 0) + netDeltaCambio
    } : x));
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative"
    }
  }, operandoReparto ? /*#__PURE__*/React.createElement(AppRepartidor, {
    uid: uid,
    perfil: {
      nombre: operandoReparto.repartidorNombre,
      codigo: operandoReparto.codigo,
      sectores: [],
      rol: "repartidor",
      negocioId
    },
    onSalir: () => setOperandoReparto(null)
  }) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    style: {
      position: "fixed",
      top: 10,
      right: 14,
      zIndex: 9999,
      display: "flex",
      gap: 6
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setScaleIdx(i => (i + 1) % 4),
    style: {
      padding: "6px 10px",
      borderRadius: 8,
      border: "none",
      background: "var(--color-background-tertiary)",
      color: "var(--color-text-secondary)",
      fontSize: 13,
      fontWeight: 600,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    },
    title: "Tamaño de texto"
  }, SCALE_LABELS[scaleIdx])), /*#__PURE__*/React.createElement("div", {
    style: {
      ...s.app,
      zoom: SCALES[scaleIdx]
    }
  }, /*#__PURE__*/React.createElement(SyncBar, {
    status: syncStatus,
    isOnline: isOnline
  }), pantalla === "portada" && /*#__PURE__*/React.createElement(Portada, {
    onIngresar: () => irA("menu")
  }), pantalla === "menu" && /*#__PURE__*/React.createElement(MenuRepartos, {
    negocioId: negocioId,
    repartos: repartos,
    clientes: clientes,
    ventas: ventas,
    recordatorios: recordatorios,
    onSeleccionar: rep => {
      setRepartoActual(rep);
      irA("diasReparto");
    },
    onConfig: tab => {
      setTabConfig(tab || "stock");
      irA("config");
    },
    onResumen: () => irA("resumen"),
    onStock: () => irA("stock"),
    onAgenda: () => irA("agenda"),
    onVolver: () => window.history.back(),
    saveRepartos: saveRepartos,
    onOperarReparto: rep => setOperandoReparto(rep),
    onTodosClientes: () => irA("gestionClientes"),
    onImportarClientes: () => irA("importarClientes"),
    onMapaClientes: () => irA("mapaClientes"),
    tabInicial: tabMenu,
    onTabChange: setTabMenu,
    scaleIdx: scaleIdx,
    onToggleScale: () => setScaleIdx(i => (i + 1) % 4),
    scaleLabel: SCALE_LABELS[scaleIdx],
    prospectos: prospectos,
    onGuardarProspecto: p => saveProspectos(prev => [...(prev || []), p]),
    onEliminarProspecto: id => saveProspectos(prev => (prev || []).filter(p => p.id !== id)),
    onConvertirProspecto: p => {
      setProspectoAConvertir(p);
      irA("nuevoCliente");
    }
  }), pantalla === "diasReparto" && !repartoActual && (() => {
    setTimeout(() => irA("menu"), 0);
    return null;
  })(), pantalla === "diasReparto" && repartoActual && /*#__PURE__*/React.createElement(MenuDias, {
    dias: DIAS,
    reparto: repartoActual,
    onDia: d => {
      setDiaActual(d);
      irA("diaPrincipal");
    },
    onResumen: () => irA("resumen"),
    onConfig: () => irA("config"),
    onGestionClientes: () => irA("gestionClientes"),
    onStock: () => irA("stock"),
    onAgenda: () => irA("agenda"),
    onVerDeudor: (c, d) => {
      // RAÍZ DEL BUG (ver La Catalina, mismo arreglo 2026-10-17): diaActual
      // es una sola variable global compartida por toda la app. Mirar un
      // deudor es una acción de todos los días — antes pisaba diaActual con
      // el día del cliente aunque ya hubiera una ruta real en curso.
      if (!diaActual) setDiaActual(d);
      setClienteId(c.id);
      setOrigenDetalle("diasReparto");
      irA("detalleCliente");
    },
    onVolver: () => window.history.back(),
    scaleIdx: scaleIdx,
    onToggleScale: () => setScaleIdx(i => (i + 1) % 4),
    scaleLabel: SCALE_LABELS[scaleIdx],
    clientes: clientes.filter(c => c.repartoId === repartoActual.id),
    ventas: ventas.filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return cl?.repartoId === repartoActual.id;
    }),
    stock: stockNorm,
    recordatoriosActivos: recordatoriosActivos,
    onConfirmarRecordatorio: id => saveRecordatorios(prev => (prev || []).map(r => r.id === id ? {
      ...r,
      confirmado: true
    } : r)),
    onVerConfirmaciones: dia => {
      // Portado de La Catalina: si ya había una ruta activa en OTRO día,
      // tocar "X transfer. sin confirmar" de otro día no cambiaba diaActual
      // y la pantalla de Transferencias quedaba mostrando el día viejo (0
      // pendientes) en vez del que se tocó. El día tocado tiene que ganar
      // siempre.
      if (dia) setDiaActual(dia);
      irA("confirmacionesDia");
    },
    transferenciasPendientes: DIAS.map(dia => {
      const clientesRep = clientes.filter(c => c.repartoId === repartoActual.id);
      const vts = ventas.filter(v => v.dia === dia && (v.pago === "transferencia" || v.pago === "mixto" && (Number(v.montoTrans) || 0) > 0) && !v.transConfirmada && clientesRep.some(c => c.id === v.clienteId));
      if (!vts.length) return null;
      const fechas = [...new Set(vts.map(v => v.fechaKey))].sort().reverse();
      return {
        dia,
        fecha: fechas[0] || "",
        count: vts.length,
        monto: vts.reduce((a, v) => a + (v.pago === "mixto" ? Number(v.montoTrans) || 0 : (v.pagadoNum != null ? v.pagadoNum : v.neto) || 0), 0),
        ventas: vts
      };
    }).filter(Boolean),
    zonasReparto: zonasReparto,
    onSetZona: (dia, zona) => {
      const nz = {
        ...zonasReparto,
        [dia]: zona
      };
      setZonasReparto(nz);
      syncData({
        zonasReparto: nz
      });
    },
    onDiaHoy: (dia, fechaKey) => {
      setDiaActual(dia);
      setFechaActual(fechaKey);
      setFechaObj(new Date(fechaKey + "T12:00:00"));
      const yaIniciado = planillas[claveDiaReparto(dia, fechaKey, repartoActual?.id)]?.iniciado;
      setOrigenClientes(yaIniciado ? "menu" : null);
      irA(yaIniciado ? "clientes" : "inicioReparto");
    },
    onDiaResumen: (dia, fechaKey) => {
      setDiaActual(dia);
      setFechaActual(fechaKey);
      setFechaObj(new Date(fechaKey + "T12:00:00"));
      setInitCierre(!planillas[claveDiaReparto(dia, fechaKey, repartoActual?.id)]?._diaCerrado);
      setOrigenFecha("menu");
      irA("planilla");
    },
    noVisitas: (noVisitas || []).filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return cl?.repartoId === repartoActual.id;
    }),
    onFiados: () => irA("fiadosPendientes"),
    onPlanillaAtajo: () => irA("atajoPlanillaSemana"),
    planillas: planillas,
    // Reemplazan a "diaPrincipal" (pantalla intermedia sin datos que solo
    // preguntaba Planilla-o-Clientes): ahora esa elección se hace en el
    // propio menú de días, tocando el día, y estos dos props van directo al
    // mismo destino al que iba diaPrincipal — mismo criterio de "saltar
    // Inicio del reparto si el camión ya salió hoy" que ya usaba onIrClientes.
    onIrPlanillaDia: d => {
      setDiaActual(d);
      irA("selectorFechaPlanilla");
    },
    onIrClientesDia: d => {
      setDiaActual(d);
      // Portado de La Catalina (bug 2026-12-10): si el día pedido es el día
      // real de HOY, se usa la fecha de hoy aunque haya quedado guardada una
      // fecha vieja -- si no, las ventas nuevas podían quedar en esa fecha.
      const NOMBRES_DIA_ICD = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
      const hoyKeyICD = new Date().toLocaleDateString("en-CA");
      const esHoyICD = NOMBRES_DIA_ICD[new Date().getDay()] === d;
      const fechaParaUsar = esHoyICD && fechaActual !== hoyKeyICD ? hoyKeyICD : fechaActual;
      if (fechaParaUsar !== fechaActual) setFechaActual(fechaParaUsar);
      const yaIniciado = fechaParaUsar && planillas[claveDiaReparto(d, fechaParaUsar, repartoActual?.id)]?.iniciado;
      setOrigenClientes(yaIniciado ? "menu" : null);
      irA(yaIniciado ? "clientes" : "selectorFechaClientes");
    }
  }), pantalla === "atajoPlanillaSemana" && repartoActual && /*#__PURE__*/React.createElement(AtajoPlanillaSemana, {
    planillas: planillas,
    ventas: ventas.filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return cl?.repartoId === repartoActual.id;
    }),
    clientes: clientes.filter(c => c.repartoId === repartoActual.id),
    repartoId: repartoActual.id,
    noVisitas: noVisitas,
    onSeleccionar: (fk, dia) => {
      setDiaActual(dia);
      setFechaActual(fk);
      setOrigenFecha("atajo");
      irA("planilla");
    },
    onVolver: () => window.history.back()
  }), pantalla === "confirmacionesDia" && /*#__PURE__*/React.createElement(ConfirmacionesDia, {
    dia: diaActual,
    ventas: ventas.filter(v => (v.pago === "transferencia" || v.pago === "mixto") && !v.transConfirmada),
    clientes: clientes,
    onConfirmar: ventaId => {
      saveVentas(prev => prev.map(v => v.id === ventaId ? {
        ...v,
        transConfirmada: !v.transConfirmada,
        _upd: Date.now()
      } : v));
    },
    onVolver: () => window.history.back()
  }), pantalla === "diaPrincipal" && /*#__PURE__*/React.createElement(DiaPrincipal, {
    dia: diaActual,
    onIrClientes: () => {
      const yaIniciado = fechaActual && planillas[claveDiaReparto(diaActual, fechaActual, repartoActual?.id)]?.iniciado;
      irA(yaIniciado ? "clientes" : "selectorFechaClientes");
    },
    onIrPlanilla: () => irA("selectorFechaPlanilla"),
    onVolver: () => window.history.back(),
    onVerConfirmaciones: () => irA("confirmacionesDia"),
    ventasPendientesTransfer: ventas.filter(v => v.dia === diaActual && (v.pago === "transferencia" || v.pago === "mixto" && (Number(v.montoTrans) || 0) > 0) && !v.transConfirmada).length
  }), pantalla === "selectorFechaPlanilla" && /*#__PURE__*/React.createElement(SelectorFecha, {
    dia: diaActual,
    onIrGeneral: (fk, fo) => {
      setFechaActual(fk);
      setFechaObj(fo);
      irA("planillaGeneral");
    },
    repartoId: repartoActual?.id,
    planillas: planillas,
    ventas: ventas.filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return !repartoActual || cl?.repartoId === repartoActual.id;
    }),
    noVisitas: (noVisitas || []).filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return !repartoActual || cl?.repartoId === repartoActual.id;
    }),
    onSeleccionar: (fk, fo) => {
      setFechaActual(fk);
      setFechaObj(fo);
      setOrigenFecha("planilla");
      irA("planilla");
    },
    onVolver: () => window.history.back()
  }), pantalla === "planilla" && /*#__PURE__*/React.createElement(PlanillaDelDia, {
    dia: diaActual,
    fecha: fechaActual,
    repartoId: repartoActual?.id,
    ventas: ventas.filter(v => v.dia === diaActual && v.fechaKey === fechaActual && (!repartoActual || clientes.find(c => c.id === v.clienteId)?.repartoId === repartoActual.id)),
    todasLasVentas: ventas,
    dispMovs: dispMovs.filter(m => m.fechaKey === fechaActual && (!repartoActual || clientes.find(c => c.id === m.clienteId)?.repartoId === repartoActual.id)),
    clientes: clientes.filter(c => !repartoActual || c.repartoId === repartoActual.id),
    planilla: planillas[claveDiaReparto(diaActual, fechaActual, repartoActual?.id)] || planillaDiaVacia(),
    productos: productos,
    stock: stockNorm,
    setStock: setStock,
    syncData: syncData,
    onGuardar: d => {
      savePlanilla(claveDiaReparto(diaActual, fechaActual, repartoActual?.id), d);
      irA("planilla");
    },
    // Deshace el mismo camino que se usó para entrar (atajo semanal, atajo
    // directo del menú, o selectorFechaPlanilla normal) — mismo criterio
    // que origenClientes para la pantalla "clientes".
    onVolver: () => window.history.back(),
    onCerrarDia: img => cerrarDia(fechaActual, diaActual, img),
    initCierre: initCierre,
    noVisitas: (noVisitas || []).filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return !repartoActual || cl?.repartoId === repartoActual.id;
    }),
    cargasDia: cargasDiaDe(repartoActual?.id),
    setCargasDia: v => saveCargasDiaDe(repartoActual?.id, v),
    // Editar/eliminar venta y registrar envases prestados/devueltos directo
    // desde la Planilla del día (antes solo se podía desde el perfil del
    // cliente) — mismas funciones ya usadas en el resto de la app. Portado
    // de La Catalina.
    onEditarVenta: editarVenta,
    onEliminarVenta: eliminarVenta,
    onEditarCliente: (id, cambios) => {
      const antes = clientes.find(c => c.id === id);
      saveClientes(prev => prev.map(c => c.id === id ? {
        ...c,
        ...cambios
      } : c));
      if (antes) ajustarStockFijoCliente(antes, { ...antes, ...cambios });
    },
    onPerdidaCliente: registrarPerdidaCliente,
    onConfirmarTransfer: (clienteId, ventaId) => {
      saveVentas(prev => prev.map(v => v.id === ventaId ? {
        ...v,
        transConfirmada: !v.transConfirmada,
        _upd: Date.now()
      } : v));
    },
    // Volver a "Inicio del reparto" para corregir la cantidad de envases con
    // la que se salió, incluso si el día ya estaba iniciado.
    onEditarCarga: () => irA("inicioReparto")
  }), pantalla === "selectorFechaClientes" && /*#__PURE__*/React.createElement(SelectorFecha, {
    dia: diaActual,
    onIrGeneral: (fk, fo) => {
      setFechaActual(fk);
      setFechaObj(fo);
      irA("planillaGeneral");
    },
    repartoId: repartoActual?.id,
    planillas: planillas,
    ventas: ventas.filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return !repartoActual || cl?.repartoId === repartoActual.id;
    }),
    noVisitas: (noVisitas || []).filter(v => {
      const cl = clientes.find(c => c.id === v.clienteId);
      return !repartoActual || cl?.repartoId === repartoActual.id;
    }),
    onSeleccionar: (fk, fo) => {
      setFechaActual(fk);
      setFechaObj(fo);
      // Se pasó por selectorFechaClientes (camino normal, no el atajo desde
      // el menú): "Volver" desde clientes debe seguir el camino normal.
      setOrigenClientes(null);
      const yaIniciado = planillas[claveDiaReparto(diaActual, fk, repartoActual?.id)]?.iniciado;
      irA(yaIniciado ? "clientes" : "inicioReparto");
    },
    onVolver: () => window.history.back()
  }), pantalla === "inicioReparto" && /*#__PURE__*/React.createElement(InicioReparto, {
    dia: diaActual,
    fecha: fechaActual,
    planilla: planillas[claveDiaReparto(diaActual, fechaActual, repartoActual?.id)] || planillaDiaVacia(),
    productos: productos,
    cargasDia: cargasDiaDe(repartoActual?.id),
    stock: stockNorm,
    onGuardar: (p, descontar) => {
      const planillaKeyIR = claveDiaReparto(diaActual, fechaActual, repartoActual?.id);
      const prevPlanillaIR = planillas[planillaKeyIR] || planillaDiaVacia();
      savePlanilla(planillaKeyIR, p);
      if (descontar && repartoActual) {
        const soda = Number(p.productos?.soda?.llenos || 0);
        const b10 = Number(p.productos?.b10?.llenos || 0);
        const b20 = Number(p.productos?.b20?.llenos || 0);
        // Si el día YA estaba iniciado (se está corrigiendo una cantidad, no
        // cargando por primera vez), sólo hay que mover la DIFERENCIA. Restar
        // el total cada vez que se toca "Actualizar y continuar" —incluso sin
        // cambiar nada— vaciaba sodería de más en cada visita repetida a esta
        // pantalla, una causa real de que sodería terminara mal.
        const yaEstabaIniciadoIR = !!prevPlanillaIR.iniciado;
        const sodaPrev = yaEstabaIniciadoIR ? Number(prevPlanillaIR.productos?.soda?.llenos || 0) : 0;
        const b10Prev = yaEstabaIniciadoIR ? Number(prevPlanillaIR.productos?.b10?.llenos || 0) : 0;
        const b20Prev = yaEstabaIniciadoIR ? Number(prevPlanillaIR.productos?.b20?.llenos || 0) : 0;
        const dSoda = soda - sodaPrev,
          dB10 = b10 - b10Prev,
          dB20 = b20 - b20Prev;
        const s = JSON.parse(JSON.stringify(normStock(stockNorm)));
        if (!s.camiones[repartoActual.id]) s.camiones[repartoActual.id] = stockCamionVacio();
        s.soderia.sifon = Math.max(0, (s.soderia.sifon || 0) - dSoda);
        s.soderia.bidon10 = Math.max(0, (s.soderia.bidon10 || 0) - dB10);
        s.soderia.bidon20 = Math.max(0, (s.soderia.bidon20 || 0) - dB20);
        s.camiones[repartoActual.id].sifon = Math.max(0, (s.camiones[repartoActual.id].sifon || 0) + dSoda);
        s.camiones[repartoActual.id].bidon10 = Math.max(0, (s.camiones[repartoActual.id].bidon10 || 0) + dB10);
        s.camiones[repartoActual.id].bidon20 = Math.max(0, (s.camiones[repartoActual.id].bidon20 || 0) + dB20);
        setStock(normStock(s));
        syncData({
          stock: normStock(s)
        });
        // La carga real de hoy queda como sugerencia para la próxima vez que
        // este reparto salga este mismo día — no depende de un número fijo.
        saveCargasDiaDe(repartoActual.id, prev => ({
          ...prev,
          [diaActual]: {
            soda,
            b10,
            b20
          }
        }));
      }
      irA("clientes");
    },
    onVolver: () => window.history.back()
  }), pantalla === "clientes" && /*#__PURE__*/React.createElement(ListaClientes, {
    clientes: clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)),
    dia: diaActual,
    fecha: fechaActual,
    // Portado de La Catalina (2026-12-09): un cliente de este día atendido
    // hoy en un reparto combinado con otro día ya no queda como pendiente
    // (se filtra por fecha y reparto, no por el día en que se cargó).
    ventas: ventas.filter(v => v.fechaKey === fechaActual && (!repartoActual || clientes.find(c => c.id === v.clienteId)?.repartoId === repartoActual.id)),
    todasVentas: ventas,
    noVisitas: (noVisitas || []).filter(v => v.fecha === fechaActual && (!repartoActual || clientes.find(c => c.id === v.clienteId)?.repartoId === repartoActual.id)),
    productos: productos,
    onGuardarVenta: (clienteIdVenta, ...args) => registrarVenta(clienteIdVenta, ...args),
    onCambiarDispenserCliente: (id, delta) => {
      const cd = clientes.find(cl => cl.id === id);
      if (cd) updateCliente(id, {
        dispenser: Math.max(0, (Number(cd.dispenser) || 0) + delta)
      });
      registrarDispMov(id, cd?.nombre, delta);
    },
    onEditarCliente: (id, cambios) => updateCliente(id, cambios),
    onSeleccionar: c => {
      setClienteId(c.id);
      setOrigenDetalle("clientes");
      irA("detalleCliente");
    },
    onEntregar: c => {
      setClienteId(c.id);
      setVolverVentaA("clientes");
      setRutaDiariaVenta(true);
      irA("venta");
    },
    onNuevoCliente: () => irA("nuevoCliente"),
    // Si se entró por atajo directo del menú (camión ya iniciado), "Volver"
    // vuelve directo al menú en vez de forzar el camino largo
    // (selectorFechaClientes → inicioReparto/diaPrincipal → menú) que ni
    // siquiera se pisó para entrar acá.
    onVolver: () => window.history.back(),
    onReordenar: lista => {
      saveClientes(prev => [...prev.filter(c => c.dia !== diaActual), ...lista]);
    },
    onRegistrarNoVisita: (clienteId, motivo) => {
      saveNoVisitas(prev => [...(prev || []).filter(v => !(v.clienteId === clienteId && v.dia === diaActual && v.fecha === fechaActual)), {
        clienteId,
        dia: diaActual,
        fecha: fechaActual,
        motivo,
        _upd: Date.now()
      }]);
    },
    onQuitarNoVisita: clienteId => {
      saveNoVisitas(prev => (prev || []).filter(v => !(v.clienteId === clienteId && v.dia === diaActual && v.fecha === fechaActual)));
    },
    onNoQuiereConEnvases: registrarNoQuiereConEnvases,
    onConfirmarTransfer: (clienteId, ventaId) => {
      saveVentas(prev => prev.map(v => v.id === ventaId ? {
        ...v,
        transConfirmada: !v.transConfirmada,
        _upd: Date.now()
      } : v));
    },
    recordatorios: recordatorios,
    onIrPlanilla: () => {
      setInitCierre(!planillas[claveDiaReparto(diaActual, fechaActual, repartoActual?.id)]?._diaCerrado);
      irA("planilla");
    },
    onIrMenu: () => irA("menu"),
    onAbrirMapa: () => irA("mapaClientes")
  }), pantalla === "detalleCliente" && cliente && /*#__PURE__*/React.createElement(DetalleCliente, {
    // Antes esta pantalla estaba duplicada (una copia para cuando entrabas
    // desde Clientes del día, otra —"detalleDesdeGestion"— para Gestión,
    // Agenda, Mapa y Dormidos) con ~90 líneas casi idénticas. Se unificó acá;
    // origenDetalle (seteado por cada punto de entrada antes de navegar)
    // decide a dónde vuelve "Volver"/"Eliminar cliente" y si corresponde el
    // recorrido diario (auto-avance al siguiente cliente pendiente). Portado
    // de La Catalina.
    cliente: cliente,
    ventas: ventas.filter(v => v.clienteId === cliente.id),
    noVisitas: (noVisitas || []).filter(v => v.clienteId === cliente.id),
    dia: diaActual || cliente.dia,
    fecha: fechaActual,
    productos: productos,
    onVenta: () => {
      setVolverVentaA("detalleCliente");
      const esRutaDiaria = origenDetalle === "clientes";
      setRutaDiariaVenta(esRutaDiaria);
      const hoyKey = new Date().toLocaleDateString("en-CA");
      if (esRutaDiaria) {
        if (fechaActual !== hoyKey) setFechaActual(hoyKey);
      } else {
        if (!diaActual) setDiaActual(cliente.dia);
        if (!fechaActual) setFechaActual(hoyKey);
      }
      irA("venta");
    },
    onVolver: () => window.history.back(),
    onEditar: cambios => updateCliente(cliente.id, cambios),
    onPerdida: registrarPerdida,
    onPerdidaCliente: registrarPerdidaCliente,
    onEliminarVenta: eliminarVenta,
    onEditarVenta: editarVenta,
    onEliminarCliente: () => {
      eliminarCliente(cliente.id);
      irA(pantallaOrigenDetalle());
    },
    onEliminarNoVisita: (nvDia, nvFecha) => {
      saveNoVisitas(prev => (prev || []).filter(v => !(v.clienteId === cliente.id && v.dia === nvDia && v.fecha === nvFecha)));
    },
    onRetirarCliente: () => {
      retirarCliente(cliente.id);
      irA(pantallaOrigenDetalle());
    },
    onNoEstaCliente: () => {
      const diaN = diaActual || cliente.dia;
      const fechaN = fechaActual || new Date().toLocaleDateString("en-CA");
      const nv = [...(noVisitas || []).filter(v => !(v.clienteId === cliente.id && v.dia === diaN && v.fecha === fechaN)), {
        clienteId: cliente.id,
        dia: diaN,
        fecha: fechaN,
        motivo: "noesta",
        _upd: Date.now()
      }];
      saveNoVisitas(nv);
      // El auto-avance al siguiente cliente pendiente solo tiene sentido
      // dentro del recorrido diario real — para una visita puntual, guardamos
      // y volvemos a donde estábamos.
      if (origenDetalle !== "clientes") {
        irA(pantallaOrigenDetalle());
        return;
      }
      const clientesDia = clientes.filter(c => c.dia === diaN && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)).sort((a, b) => (a.orden || 9999) - (b.orden || 9999));
      const ventasIds = new Set(ventas.filter(v => v.fechaKey === fechaN && v.dia === diaN && !v._esCobro && !v._esAjuste).map(v => v.clienteId));
      const noVMap = {};
      nv.filter(v => v.dia === diaN && v.fecha === fechaN).forEach(v => {
        noVMap[v.clienteId] = v.motivo;
      });
      const terminados = new Set(clientesDia.filter(c => ventasIds.has(c.id) || noVMap[c.id] === "noquiso" || noVMap[c.id] === "noesta2").map(c => c.id));
      const normalPend = clientesDia.filter(c => !terminados.has(c.id) && noVMap[c.id] !== "noesta" && c.id !== cliente.id);
      const noestaPend = clientesDia.filter(c => noVMap[c.id] === "noesta" && !terminados.has(c.id) && c.id !== cliente.id);
      const sig = normalPend[0] || noestaPend[0];
      if (sig) {
        setClienteId(sig.id);
        irA("detalleCliente");
      } else irA("clientes");
    },
    onNoQuiereCliente: () => {
      const diaN = diaActual || cliente.dia;
      const fechaN = fechaActual || new Date().toLocaleDateString("en-CA");
      const nv = [...(noVisitas || []).filter(v => !(v.clienteId === cliente.id && v.dia === diaN && v.fecha === fechaN)), {
        clienteId: cliente.id,
        dia: diaN,
        fecha: fechaN,
        motivo: "noquiso",
        _upd: Date.now()
      }];
      saveNoVisitas(nv);
      if (origenDetalle !== "clientes") {
        irA(pantallaOrigenDetalle());
        return;
      }
      const clientesDia = clientes.filter(c => c.dia === diaN && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)).sort((a, b) => (a.orden || 9999) - (b.orden || 9999));
      const ventasIds = new Set(ventas.filter(v => v.fechaKey === fechaN && v.dia === diaN && !v._esCobro && !v._esAjuste).map(v => v.clienteId));
      const noVMap = {};
      nv.filter(v => v.dia === diaN && v.fecha === fechaN).forEach(v => {
        noVMap[v.clienteId] = v.motivo;
      });
      const terminados = new Set(clientesDia.filter(c => ventasIds.has(c.id) || noVMap[c.id] === "noquiso" || noVMap[c.id] === "noesta2").map(c => c.id));
      const normalPend = clientesDia.filter(c => !terminados.has(c.id) && noVMap[c.id] !== "noesta" && c.id !== cliente.id);
      const noestaPend = clientesDia.filter(c => noVMap[c.id] === "noesta" && !terminados.has(c.id) && c.id !== cliente.id);
      const sig = normalPend[0] || noestaPend[0];
      if (sig) {
        setClienteId(sig.id);
        irA("detalleCliente");
      } else irA("clientes");
    },
    recordatorios: recordatorios,
    onGuardarRecordatorio: r => saveRecordatorios(prev => [...(prev || []), r]),
    onConfirmarRecordatorio: id => saveRecordatorios(prev => (prev || []).map(r => r.id === id ? {
      ...r,
      confirmado: true
    } : r)),
    onCobrarSaldo: (monto, pago) => {
      const c = cliente;
      const det = [{
        nombre: "Cobro de deuda",
        cantidad: 1,
        precio: 0,
        total: 0
      }];
      // Un cobro de deuda va con el día real del cliente y la fecha de hoy —
      // no con diaActual/fechaActual, que pueden ser de otra ruta o estar
      // vacíos si se entró por Gestión/Agenda/Mapa/Dormidos.
      const vt = {
        id: Date.now(),
        clienteId: c.id,
        cliente: c.nombre,
        dia: c.dia,
        fechaKey: new Date().toLocaleDateString("en-CA"),
        fecha: new Date().toLocaleString("es-AR"),
      hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
        detalle: det,
        pago,
        obs: `Cobro de deuda $${monto.toLocaleString("es-AR")} (${pago})`,
        saldoAplicado: 0,
        neto: 0,
        bruto: 0,
        desc: 0,
        costo: 0,
        ganancia: 0,
        pagadoNum: monto,
        saldoDelta: monto,
        envPrest: [],
        envDev: [],
        _esCobro: true,
        _upd: Date.now()
      };
      saveVentas(prev => window.flcAplicarCobro ? window.flcAplicarCobro(prev, vt, monto, vt.saldoAntes) : [...prev, vt]);
      saveClientes(prev => prev.map(x => x.id === c.id ? {
        ...x,
        saldo: (Number(x.saldo) || 0) + monto
      } : x));
      // Un cobro también resuelve recordatorios pendientes de este cliente.
      saveRecordatorios(prev => (prev || []).map(r => r.clienteId === c.id && !r.confirmado ? {
        ...r,
        confirmado: true,
        _upd: Date.now()
      } : r));
    },
    onGuardarCambio: vt => {
      saveVentas(prev => [...prev, vt]);
    }
  }), pantalla === "venta" && cliente && /*#__PURE__*/React.createElement(NuevaVenta, {
    key: clienteId,
    cliente: cliente,
    productos: productos,
    fecha: fechaActual,
    ventasCliente: ventas.filter(v => v.clienteId === cliente.id),
    progressData: (() => {
      const clientesDia = clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id));
      const ventasHoy = ventas.filter(v => v.fechaKey === fechaActual && v.dia === diaActual && !v._esCobro && !v._esAjuste);
      const noVHoy = (noVisitas || []).filter(v => v.dia === diaActual && v.fecha === fechaActual);
      const visitadosIds = new Set([...ventasHoy.map(v => v.clienteId), ...noVHoy.map(v => v.clienteId)]);
      const montoHoy = ventasHoy.reduce((a, v) => a + (v.neto || 0), 0);
      const sifs = ventasHoy.reduce((a, v) => a + (v.detalle || []).filter(d => d.nombre === "Sifón 1.5L").reduce((b, d) => b + d.cantidad, 0), 0);
      const b10 = ventasHoy.reduce((a, v) => a + (v.detalle || []).filter(d => d.nombre === "Bidón 10L").reduce((b, d) => b + d.cantidad, 0), 0);
      const b20 = ventasHoy.reduce((a, v) => a + (v.detalle || []).filter(d => d.nombre === "Bidón 20L").reduce((b, d) => b + d.cantidad, 0), 0);
      const planillaHoy = planillas[claveDiaReparto(diaActual, fechaActual, repartoActual?.id)] || {};
      return {
        visitados: visitadosIds.size,
        total: clientesDia.length,
        montoHoy,
        stock: {
          "Sif": Math.max(0, (Number(planillaHoy.productos?.soda?.llenos) || 0) - sifs),
          "10L": Math.max(0, (Number(planillaHoy.productos?.b10?.llenos) || 0) - b10),
          "20L": Math.max(0, (Number(planillaHoy.productos?.b20?.llenos) || 0) - b20)
        }
      };
    })(),
    onNoEsta: () => {
      const base = noVisitas || [];
      const anterior = base.find(v => v.clienteId === clienteId && v.dia === diaActual && v.fecha === fechaActual);
      const motivo = anterior?.motivo === "noesta" ? "noesta2" : "noesta";
      const nv = [...base.filter(v => !(v.clienteId === clienteId && v.dia === diaActual && v.fecha === fechaActual)), {
        clienteId,
        dia: diaActual,
        fecha: fechaActual,
        motivo,
        _upd: Date.now()
      }];
      saveNoVisitas(nv);
      // El auto-avance al siguiente cliente pendiente solo aplica al
      // recorrido diario real — una visita puntual (Gestión/Agenda/Mapa/
      // Dormidos) guarda y vuelve a donde estaba, sin "hacer todo el camino"
      // del reparto. Portado de La Catalina.
      if (!rutaDiariaVenta) {
        irA(volverVentaA || "detalleCliente");
        return;
      }
      const clientesDia = clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)).sort((a, b) => (a.orden || 9999) - (b.orden || 9999));
      const visitadosIds = new Set([...ventas.filter(v => v.fechaKey === fechaActual && v.dia === diaActual && !v._esCobro && !v._esAjuste).map(v => v.clienteId), ...nv.filter(v => v.dia === diaActual && v.fecha === fechaActual && (v.motivo === "noquiso" || v.motivo === "noesta2" || v.motivo === "noesta")).map(v => v.clienteId)]);
      visitadosIds.add(clienteId);
      const siguiente = clientesDia.find(c => !visitadosIds.has(c.id) && c.id !== clienteId);
      if (siguiente) {
        setClienteId(siguiente.id);
        irA("venta");
      } else irA("clientes");
    },
    onNoQuiere: (envPrest, envDev) => {
      const nv = [...(noVisitas || []).filter(v => !(v.clienteId === clienteId && v.dia === diaActual && v.fecha === fechaActual)), {
        clienteId,
        dia: diaActual,
        fecha: fechaActual,
        motivo: "noquiso",
        _upd: Date.now()
      }];
      saveNoVisitas(nv);
      const _ep = (envPrest || []).filter(e => e.prod && Number(e.cant) > 0);
      const _ed = (envDev || []).filter(e => e.prod && Number(e.cant) > 0);
      if (_ep.length || _ed.length) {
        saveClientes(prev => aplicarMovimientoEnvases(prev, ventas, clienteId, _ep, _ed));
        const fk = new Date().toLocaleDateString("en-CA");
        saveVentas(prev => [...prev, {
          id: Date.now(),
          clienteId,
          cliente: cliente ? cliente.nombre : "",
          dia: diaActual,
          fechaKey: fk,
          fecha: new Date().toLocaleString("es-AR"),
      hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
          detalle: [{
            nombre: "Movimiento de envases (No quiere)",
            cantidad: 1,
            precio: 0,
            total: 0
          }],
          pago: "-",
          obs: "Envases marcados al no comprar",
          neto: 0,
          bruto: 0,
          desc: 0,
          costo: 0,
          ganancia: 0,
          pagadoNum: 0,
          saldoDelta: 0,
          envPrest: _ep,
          envDev: _ed,
          _esAjuste: true
        }]);
      }
      if (!rutaDiariaVenta) {
        irA(volverVentaA || "detalleCliente");
        return;
      }
      const clientesDia = clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)).sort((a, b) => (a.orden || 9999) - (b.orden || 9999));
      const visitadosIds = new Set([...ventas.filter(v => v.fechaKey === fechaActual && v.dia === diaActual && !v._esCobro && !v._esAjuste).map(v => v.clienteId), ...nv.filter(v => v.dia === diaActual && v.fecha === fechaActual && (v.motivo === "noquiso" || v.motivo === "noesta2" || v.motivo === "noesta")).map(v => v.clienteId)]);
      visitadosIds.add(clienteId);
      const siguiente = clientesDia.find(c => !visitadosIds.has(c.id) && c.id !== clienteId);
      if (siguiente) {
        setClienteId(siguiente.id);
        irA("venta");
      } else irA("clientes");
    },
    onGuardar: (d, p, m, sa, ep, ed, obs, op, mt2, sd, tc) => {
      registrarVenta(clienteId, d, p, m, sa, ep, ed, obs, op, mt2, sd, tc);
      // El auto-avance al siguiente cliente pendiente del recorrido solo
      // aplica cuando esto ES el recorrido diario real — una visita puntual
      // (entrada desde Gestión/Agenda/Mapa/Dormidos) simplemente guarda y
      // vuelve a donde estaba.
      if (!rutaDiariaVenta) {
        irA(volverVentaA || "detalleCliente");
        return;
      }
      const clientesDia = clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)).sort((a, b) => (a.orden || 9999) - (b.orden || 9999));
      const visitadosIds = new Set([...ventas.filter(v => v.fechaKey === fechaActual && v.dia === diaActual && !v._esCobro && !v._esAjuste).map(v => v.clienteId), ...(noVisitas || []).filter(v => v.dia === diaActual && v.fecha === fechaActual && (v.motivo === "noquiso" || v.motivo === "noesta2" || v.motivo === "noesta" || v.motivo === "salteado")).map(v => v.clienteId)]);
      visitadosIds.add(clienteId);
      const siguiente = clientesDia.find(c => !visitadosIds.has(c.id) && c.id !== clienteId);
      if (siguiente) {
        setClienteId(siguiente.id);
        irA("venta");
      } else irA("clientes");
    },
    onSaltar: () => {
      const nv = [...(noVisitas || []).filter(v => !(v.clienteId === clienteId && v.dia === diaActual && v.fecha === fechaActual)), {
        clienteId,
        dia: diaActual,
        fecha: fechaActual,
        motivo: "salteado",
        _upd: Date.now()
      }];
      saveNoVisitas(nv);
      if (!rutaDiariaVenta) {
        irA(volverVentaA || "detalleCliente");
        return;
      }
      const clientesDia = clientes.filter(c => c.dia === diaActual && !c._retirado && (!repartoActual || c.repartoId === repartoActual.id)).sort((a, b) => (a.orden || 9999) - (b.orden || 9999));
      const nvMap = {};
      nv.filter(v => v.dia === diaActual && v.fecha === fechaActual).forEach(v => {
        nvMap[v.clienteId] = v.motivo;
      });
      const terminados = new Set([...ventas.filter(v => v.fechaKey === fechaActual && v.dia === diaActual && !v._esCobro && !v._esAjuste).map(v => v.clienteId), ...nv.filter(v => v.dia === diaActual && v.fecha === fechaActual && (v.motivo === "noquiso" || v.motivo === "noesta2")).map(v => v.clienteId)]);
      const normalPend = clientesDia.filter(c => !terminados.has(c.id) && nvMap[c.id] !== "noesta" && nvMap[c.id] !== "salteado" && c.id !== clienteId);
      const noestaPend = clientesDia.filter(c => nvMap[c.id] === "noesta" && !terminados.has(c.id) && c.id !== clienteId);
      const saltadosPend = clientesDia.filter(c => nvMap[c.id] === "salteado" && c.id !== clienteId);
      const sig = normalPend[0] || noestaPend[0] || saltadosPend[0];
      if (sig) {
        setClienteId(sig.id);
        irA("venta");
      } else irA("clientes");
    },
    onVolver: () => window.history.back()
  }), pantalla === "nuevoCliente" && /*#__PURE__*/React.createElement(NuevoCliente, {
    diaActual: diaActual,
    repartoActual: repartoActual,
    repartos: repartos,
    productos: productos,
    prefill: prospectoAConvertir ? {
      nombre: prospectoAConvertir.nombre,
      telefono: prospectoAConvertir.telefono,
      calle: prospectoAConvertir.calle,
      nro: prospectoAConvertir.nro,
      barrio: prospectoAConvertir.barrio,
      sector: prospectoAConvertir.sector,
      manzana: prospectoAConvertir.manzana,
      lote: prospectoAConvertir.lote,
      aclaracion: prospectoAConvertir.aclaracion,
      maps: prospectoAConvertir.maps,
      notas: prospectoAConvertir.notas
    } : null,
    onGuardar: datos => {
      const orden = datos.orden;
      saveClientes(prevC => {
        let base = prevC;
        if (orden && prevC.some(c => c.dia === datos.dia && (c.orden || 0) === Number(orden))) {
          base = prevC.map(c => c.dia === datos.dia && (c.orden || 0) >= Number(orden) ? {
            ...c,
            orden: (c.orden || 0) + 1
          } : c);
        }
        return [...base, {
          ...datos,
          id: Date.now(),
          // FormCliente ya calcula el saldo inicial (a favor/debe/directo)
          // — antes acá se pisaba siempre con 0 y se perdía lo cargado.
          saldo: datos.saldo || 0,
          dispenser: datos.dispenser || 0,
          repartoId: datos.repartoId != null ? datos.repartoId : (repartoActual?.id || null)
        }].sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || (a.orden || 9999) - (b.orden || 9999));
      });
      ajustarStockFijoCliente(null, datos);
      if (prospectoAConvertir) {
        const pid = prospectoAConvertir.id;
        saveProspectos(prev => prev.map(p => p.id === pid ? { ...p, estado: "convertido" } : p));
        setProspectoAConvertir(null);
        setTabMenu("promociones");
        irA("menu");
      } else {
        irA("clientes");
      }
    },
    onVolver: () => {
      if (prospectoAConvertir) setTabMenu("promociones");
      setProspectoAConvertir(null);
      window.history.back();
    }
  }), null, pantalla === "gestionClientes" && /*#__PURE__*/React.createElement(GestionClientes, {
    clientes: clientes,
    repartos: repartos,
    repartoActual: repartoActual,
    onIrTab: irA,
    onReordenarTodo: lista => saveClientes(lista),
    onEditar: (id, cambios) => {
      const antes = clientes.find(c => c.id === id);
      saveClientes(prev => prev.map(c => c.id === id ? {
        ...c,
        ...cambios
      } : c));
      if (antes) ajustarStockFijoCliente(antes, { ...antes, ...cambios });
    },
    onPerdida: registrarPerdida,
    onPerdidaCliente: registrarPerdidaCliente,
    onEliminar: id => {
      // Antes esto borraba directo sin pasar por eliminarCliente — se
      // saltaba TODA la pregunta de "¿devolvió los envases?" y el registro
      // de pérdida, así que un cliente con envases fijos o prestados los
      // perdía sin dejar rastro en el stock. Ahora usa el mismo flujo que
      // borrar desde la ficha del cliente.
      if (window.confirm("¿Eliminar cliente? Se quitará de todas las listas.")) {
        eliminarCliente(id);
      }
    },
    onNuevo: datos => {
      const orden = datos.orden;
      saveClientes(prevC => {
        let nuevos;
        if (orden && prevC.some(c => c.dia === datos.dia && c.orden === orden)) {
          // Shift all clients with same day and order >= new order
          nuevos = prevC.map(c => c.dia === datos.dia && (c.orden || 0) >= orden ? {
            ...c,
            orden: (c.orden || 0) + 1
          } : c);
        } else {
          nuevos = [...prevC];
        }
        return [...nuevos, {
          ...datos,
          id: Date.now(),
          saldo: 0,
          dispenser: datos.dispenser || 0
        }].sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || (a.orden || 9999) - (b.orden || 9999));
      });
      ajustarStockFijoCliente(null, datos);
    },
    onVolver: () => window.history.back(),
    onRegistrarVenta: c => {
      setClienteId(c.id);
      // Asegurar que fechaActual esté seteado a hoy
      const hoyKey = new Date().toLocaleDateString("en-CA");
      if (!fechaActual) setFechaActual(hoyKey);
      // Si no hay diaActual, usar el día del cliente como fallback
      if (!diaActual) setDiaActual(c.dia);
      // Visita puntual desde Gestión (no forma parte del recorrido diario):
      // al guardar, vuelve directo acá — no auto-avanza por la ruta.
      setVolverVentaA("gestionClientes");
      setRutaDiariaVenta(false);
      irA("venta");
    },
    onVerDetalle: c => {
      setClienteId(c.id);
      setOrigenDetalle("gestion");
      irA("detalleCliente");
    },
    ventas: ventas,
    productos: productos,
    onGuardarCambio: vt => {
      saveVentas(prev => [...prev, vt]);
    }
  }), pantalla === "clientesDormidos" && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ClientesTabs, {
    activo: "dormidos",
    onIr: irA
  }), /*#__PURE__*/React.createElement(ClientesDormidos, {
    clientes: clientes,
    ventas: ventas,
    repartos: repartos,
    onVolver: () => window.history.back(),
    onSeleccionar: c => {
      setClienteId(c.id);
      setOrigenDetalle("dormidos");
      irA("detalleCliente");
    },
    onEditarCliente: (id, cambios) => {
      const antes = clientes.find(c => c.id === id);
      saveClientes(prev => prev.map(c => c.id === id ? {
        ...c,
        ...cambios
      } : c));
      if (antes) ajustarStockFijoCliente(antes, { ...antes, ...cambios });
    },
    onEliminar: eliminarCliente,
    onPerdida: registrarPerdida,
    onPerdidaCliente: registrarPerdidaCliente
  })), pantalla === "importarClientes" && /*#__PURE__*/React.createElement(ImportarClientesExcel, {
    repartos: repartos,
    clientes: clientes,
    repartoPreseleccionado: repartoActual,
    onGuardar: nuevos => {
      saveClientes(prev => [...prev, ...nuevos]);
      irA("menu");
    },
    onVolver: () => window.history.back()
  }), pantalla === "mapaClientes" && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ClientesTabs, {
    activo: "mapa",
    onIr: irA
  }), /*#__PURE__*/React.createElement(MapaClientes, {
    clientes: clientes,
    dia: diaActual,
    fecha: fechaActual,
    ventas: ventas,
    noVisitas: noVisitas,
    onSeleccionar: c => {
      setClienteId(c.id);
      setOrigenDetalle("mapa");
      irA("detalleCliente");
    },
    onActualizar: nuevosClientes => saveClientes(nuevosClientes),
    onVolver: () => window.history.back()
  })), pantalla === "agenda" && /*#__PURE__*/React.createElement(AgendaScreen, {
    recordatorios: recordatorios || [],
    clientes: clientes,
    repartidores: repartidoresUnicos,
    onReordenar: nuevaLista => saveRecordatorios(nuevaLista),
    onConfirmar: id => saveRecordatorios(prev => (prev || []).map(r => r.id === id ? {
      ...r,
      confirmado: true
    } : r)),
    onEliminar: id => saveRecordatorios(prev => (prev || []).filter(r => r.id !== id)),
    onNuevo: datos => {
      const c = clientes.find(x => x.id === datos.clienteId);
      if (!c) {
        alert("Seleccioná un cliente");
        return;
      }
      saveRecordatorios(prev => [...(prev || []), {
        ...datos,
        id: Date.now(),
        clienteId: c.id,
        clienteNombre: c.nombre,
        dia: c.dia,
        confirmado: false,
        paraRepartidor: datos.paraRepartidor || null
      }]);
    },
    onIrCliente: cId => {
      const c = clientes.find(x => x.id === cId);
      if (c) {
        setClienteId(cId);
        if (!diaActual) setDiaActual(c.dia);
        setOrigenDetalle("agenda");
        irA("detalleCliente");
      }
    },
    onVolver: () => window.history.back()
  }), pantalla === "stock" && /*#__PURE__*/React.createElement(StockGeneral, {
    stock: stockNorm,
    setStock: ns => {
      setStock(ns);
      syncData({
        stock: ns
      });
    },
    clientes: clientes,
    setClientes: saveClientes,
    ventas: ventas,
    productos: productos,
    setProductos: saveProductos,
    cargasDia: cargasDiaDe(repartoActual?.id),
    setCargasDia: v => saveCargasDiaDe(repartoActual?.id, v),
    planillas: planillas,
    repartos: repartos,
    perdidas: perdidas,
    registrarPerdida: registrarPerdida,
    movStock: movStock,
    onVolver: () => window.history.back(),
    onResumen: () => irA("resumen")
  }), pantalla === "fiadosPendientes" && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ClientesTabs, {
    activo: "fiados",
    onIr: irA
  }), /*#__PURE__*/React.createElement(FiadosPendientes, {
    clientes: clientes,
    ventas: ventas,
    onEditarCliente: (id, cambios) => updateCliente(id, cambios),
    onPerdida: registrarPerdida,
    onPerdidaCliente: registrarPerdidaCliente,
    onCobrar: (cId, monto, pago) => {
      const cl = clientes.find(c => c.id === cId);
      if (!cl) return;
      const vt = {
        id: Date.now(),
        clienteId: cl.id,
        cliente: cl.nombre,
        dia: cl.dia,
        fechaKey: new Date().toLocaleDateString("en-CA"),
        fecha: new Date().toLocaleString("es-AR"),
      hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
        detalle: [{
          nombre: "Cobro de deuda",
          cantidad: 1,
          precio: 0,
          total: 0
        }],
        pago,
        obs: `Cobro de deuda ${fmt(monto)} (${pago})`,
        neto: 0,
        bruto: 0,
        desc: 0,
        costo: 0,
        ganancia: 0,
        pagadoNum: monto,
        saldoDelta: monto,
        envPrest: [],
        envDev: [],
        saldoAntes: cl.saldo || 0,
        saldoDespues: (cl.saldo || 0) + monto,
        _esCobro: true,
        _upd: Date.now()
      };
      saveVentas(prev => window.flcAplicarCobro ? window.flcAplicarCobro(prev, vt, monto, vt.saldoAntes) : [...prev, vt]);
      saveClientes(prev => prev.map(c => c.id === cId ? {
        ...c,
        saldo: (Number(c.saldo) || 0) + monto
      } : c));
    },
    onVolver: () => window.history.back()
  })), pantalla === "dispensersFrioCalor" && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ClientesTabs, {
    activo: "dispenser",
    onIr: irA
  }), /*#__PURE__*/React.createElement(DispensersFrioCalor, {
    clientes: clientes,
    ventas: ventas,
    productos: productos,
    onVolver: () => window.history.back(),
    onCobrarFaltante: (c, faltante, monto, precio, consumido, mesSel, nombreMes) => {
      const vt = {
        id: Date.now(),
        clienteId: c.id,
        cliente: c.nombre,
        dia: c.dia,
        fechaKey: new Date().toLocaleDateString("en-CA"),
        fecha: new Date().toLocaleString("es-AR"),
      hora: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
        detalle: [{
          nombre: c.dispenserProducto,
          cantidad: faltante,
          precio,
          total: monto
        }],
        pago: "manual",
        obs: `Dispenser frío/calor — mes ${nombreMes}: consumió ${consumido}/${c.dispenserMinimoMensual}, faltan ${faltante} (a ${fmt(precio)} c/u)`,
        neto: 0,
        bruto: 0,
        desc: 0,
        costo: 0,
        ganancia: 0,
        pagadoNum: 0,
        saldoDelta: -monto,
        envPrest: [],
        envDev: [],
        saldoAntes: c.saldo || 0,
        saldoDespues: (Number(c.saldo) || 0) - monto,
        _esAjuste: true,
        _esAjusteDispenser: true,
        _mesDispenser: mesSel,
        _upd: Date.now()
      };
      saveVentas(prev => [...prev, vt]);
      saveClientes(prev => prev.map(cl => cl.id === c.id ? {
        ...cl,
        saldo: (Number(cl.saldo) || 0) - monto
      } : cl));
    }
  })), pantalla === "resumen" && /*#__PURE__*/React.createElement(Resumen, {
    ventas: ventas,
    clientes: clientes,
    productos: productos,
    planillas: planillas,
    noVisitas: noVisitas || [],
    repartos: repartos,
    onSeleccionarCliente: c => {
      if (!diaActual) setDiaActual(c.dia);
      setClienteId(c.id);
      setOrigenDetalle("resumen");
      irA("detalleCliente");
    },
    onVolver: () => window.history.back()
  }), pantalla === "diagnostico" && window.FlcDiagnostico && /*#__PURE__*/React.createElement(window.FlcDiagnostico, {
    onVolver: () => window.history.back()
  }), pantalla === "gananciaNeta" && window.FlcGananciaNeta && /*#__PURE__*/React.createElement(window.FlcGananciaNeta, {
    ventas: ventas,
    clientes: clientes,
    zonasReparto: zonasReparto,
    syncData: syncData,
    onVolver: () => window.history.back()
  }), pantalla === "planillaGeneral" && window.FlcPlanillaGeneral && /*#__PURE__*/React.createElement(window.FlcPlanillaGeneral, {
    fecha: fechaActual,
    planillas: planillas,
    ventas: ventas,
    clientes: clientes,
    multi: true,
    repartoId: repartoActual?.id,
    onVerPlanilla: d => {
      setDiaActual(d);
      setOrigenFecha("planilla");
      irA("planilla");
    },
    onVolver: () => window.history.back()
  }), pantalla === "config" && /*#__PURE__*/React.createElement(Config, {
    productos: productos,
    setProductos: saveProductos,
    clientes: clientes,
    setClientes: saveClientes,
    ventas: ventas,
    setVentas: saveVentas,
    auditoria: auditoria,
    planillas: planillas,
    setPlanillas: savePlanillasCloud,
    stock: stockNorm,
    setStock: s => {
      const ns = normStock(s);
      setStockRaw(ns);
      syncData({
        stock: ns
      });
    },
    cargasDia: cargasDiaDe(repartoActual?.id),
    setCargasDia: v => saveCargasDiaDe(repartoActual?.id, v),
    syncData: syncData,
    onVolver: () => window.history.back(),
    negocioId: negocioId,
    tabInicial: tabConfig,
    repartos: repartos,
    repartoActual: repartoActual
  }))), modalResumenDia && (() => {
    const {
      dia,
      fechaKey
    } = modalResumenDia;
    const vDia = ventas.filter(v => v.fechaKey === fechaKey && v.dia === dia && !v._esCobro && !v._esAjuste);
    const ef = vDia.filter(v => v.pago === "contado").reduce((a, v) => a + ((v.pagadoNum != null ? v.pagadoNum : v.neto) || 0), 0);
    const tr = vDia.filter(v => v.pago === "transferencia").reduce((a, v) => a + ((v.pagadoNum != null ? v.pagadoNum : v.neto) || 0), 0);
    const trP = tr - vDia.filter(v => v.pago === "transferencia" && v.transConfirmada).reduce((a, v) => a + ((v.pagadoNum != null ? v.pagadoNum : v.neto) || 0), 0);
    const fi = vDia.filter(v => v.pago === "fiado").reduce((a, v) => a + (v.neto || 0), 0);
    return /*#__PURE__*/React.createElement("div", {
      style: {
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0,0,0,0.75)",
        zIndex: 2000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        background: "var(--color-background-primary)",
        borderRadius: 16,
        padding: 24,
        width: "100%",
        maxWidth: 360,
        display: "flex",
        flexDirection: "column",
        gap: 14
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        textAlign: "center"
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 36
      }
    }, "✅"), /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 17,
        fontWeight: 600,
        color: "var(--color-text-primary)"
      }
    }, "Día completado"), /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--color-text-tertiary)",
        textTransform: "capitalize"
      }
    }, dia, " · ", new Date(fechaKey + "T12:00:00").toLocaleDateString("es-AR", {
      day: "numeric",
      month: "long"
    }))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 8
      }
    }, [["💵 Efectivo", ef, "success"], ["💳 Transferencias", tr, "info"], ...(trP > 0 ? [["  🔴 Pendientes", trP, "warning"]] : []), ["📋 Fiado nuevo", fi, "warning"]].map(([l, v, cl]) => /*#__PURE__*/React.createElement("div", {
      key: l,
      style: {
        display: "flex",
        justifyContent: "space-between",
        padding: "8px 12px",
        borderRadius: 8,
        background: "var(--color-background-secondary)"
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 13,
        color: "var(--color-text-secondary)"
      }
    }, l), /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 14,
        fontWeight: 500,
        color: `var(--color-text-${cl})`
      }
    }, fmt(v)))), /*#__PURE__*/React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        padding: "10px 12px",
        borderRadius: 8,
        background: "var(--color-background-tertiary)"
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 14,
        fontWeight: 600,
        color: "var(--color-text-primary)"
      }
    }, "Total del día"), /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 17,
        fontWeight: 700,
        color: "var(--color-text-success)"
      }
    }, fmt(ef + tr + fi)))), /*#__PURE__*/React.createElement("button", {
      style: {
        ...s.btnPrimary
      },
      onClick: () => {
        setModalResumenDia(null);
        irA("planilla");
      }
    }, "Ver planilla completa →"), /*#__PURE__*/React.createElement("button", {
      style: {
        ...s.btn,
        textAlign: "center"
      },
      onClick: () => setModalResumenDia(null)
    }, "Cerrar")));
  })(), deshacerVenta && /*#__PURE__*/React.createElement("div", {
    style: {
      position: "fixed",
      left: 14,
      right: 14,
      bottom: 18,
      zIndex: 999,
      background: "var(--color-background-tertiary)",
      border: "1px solid var(--color-border-secondary)",
      borderRadius: 12,
      padding: "12px 14px",
      display: "flex",
      alignItems: "center",
      gap: 10,
      boxShadow: "0 4px 16px rgba(0,0,0,0.35)"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--color-text-primary)",
      flex: 1
    }
  }, "🗑️ Venta eliminada"), /*#__PURE__*/React.createElement("button", {
    style: {
      background: "#185FA5",
      color: "#e2eaf4",
      border: "none",
      borderRadius: 8,
      padding: "8px 16px",
      fontSize: 13,
      fontWeight: 600,
      cursor: "pointer"
    },
    onClick: deshacerUltimaVenta
  }, "↩️ Deshacer")));
}
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      error: null
    };
  }
  static getDerivedStateFromError(e) {
    return {
      error: e
    };
  }
  componentDidCatch(e, info) {
    console.error("App error:", e, info);
    try {
      if (window.logError) window.logError("pantalla", e);
    } catch (_) {}
  }
  render() {
    if (this.state.error) return /*#__PURE__*/React.createElement("div", {
      style: {
        padding: 40,
        textAlign: "center",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#0f1923"
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 40,
        marginBottom: 16
      }
    }, "⚠️"), /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 18,
        fontWeight: 500,
        color: "#f07070",
        marginBottom: 8
      }
    }, "Algo salió mal"), /*#__PURE__*/React.createElement("div", {
      style: {
        fontSize: 13,
        color: "#7a9ab8",
        marginBottom: 20,
        maxWidth: 300
      }
    }, String(this.state.error.message || "Error desconocido")), /*#__PURE__*/React.createElement("button", {
      style: {
        background: "#185FA5",
        color: "#fff",
        border: "none",
        borderRadius: 8,
        padding: "10px 24px",
        fontSize: 14,
        cursor: "pointer"
      },
      onClick: () => {
        this.setState({
          error: null
        });
        window.location.hash = "portada";
      }
    }, "Reiniciar app"));
    return this.props.children;
  }
}

// ── CONSTANTES DE SEGURIDAD ──────────────────────────────────────────────────

// ── Render raíz ──────────────────────────────────────────────
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(/*#__PURE__*/React.createElement(ErrorBoundary, null, /*#__PURE__*/React.createElement(App, null)));