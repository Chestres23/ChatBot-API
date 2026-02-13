import { chunkText } from "../utils/chunking.js";
import { readKB, writeKB } from "../utils/kbStore.js";

function toBool(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  const v = String(value).toLowerCase();
  if (["true", "1", "yes", "y", "on"].includes(v)) return true;
  if (["false", "0", "no", "n", "off"].includes(v)) return false;
  return fallback;
}

function formatYMD(d) {
  return d.toISOString().slice(0, 10);
}

function getReportRange() {
  const days = Number(process.env.SYNC_REPORT_DAYS || 7);
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - Math.max(days - 1, 0));
  return { start: formatYMD(start), end: formatYMD(end) };
}

async function fetchJson(url, { method = "GET", headers, body } = {}) {
  const controller = new AbortController();
  const timeoutMs = Number(process.env.SYNC_TIMEOUT_MS || 15000);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", ...(headers || {}) },
      body,
      signal: controller.signal
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`${resp.status} ${text || resp.statusText}`.trim());
    }

    return await resp.json();
  } finally {
    clearTimeout(timeout);
  }
}

function buildListText(title, rows, renderRow, totalCount) {
  const lines = rows.map(renderRow).filter(Boolean);
  const count = typeof totalCount === "number" ? totalCount : rows.length;
  return `${title} (${count} total, mostrando ${rows.length}):\n${lines.join("\n")}`.trim();
}

function normalizeArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function randomId() {
  return "kb_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

export async function runSync() {
  const results = {
    ok: true,
    added: 0,
    removed: 0,
    sources: {},
    errors: []
  };

  const sourceLimit = Number(process.env.SYNC_SOURCE_LIMIT || 50);
  const nowIso = new Date().toISOString();

  const entries = [];
  const recordError = (source, err) => {
    results.errors.push({ source, error: String(err?.message || err) });
  };

  const personalBase = process.env.PERSONAL_API_URL || "http://personal-api:3001";
  const turnosBase = process.env.TURNOS_API_URL || "http://turnos-api:3007";
  const recesosBase = process.env.RECESOS_API_URL || "http://recesos-api:3006";
  const pausasVisitasBase = process.env.PAUSAS_VISITAS_API_URL || "http://pausas-visitas-api:5173";
  const pausasActivasBase = process.env.PAUSAS_ACTIVAS_API_URL || "http://pausas-activas-api:5174";
  const firmaBase = process.env.FIRMA_API_URL || "http://firma-api:3002";

  try {
    const data = await fetchJson(`${personalBase}/api/empleados`);
    const rows = normalizeArray(data);
    const limited = rows.slice(0, sourceLimit);
    const text = buildListText(
      "Empleados registrados",
      limited,
      (e, idx) => {
        const name = [e?.nombres, e?.apellidos].filter(Boolean).join(" ");
        const ci = e?.ci ? `CI ${e.ci}` : "CI desconocido";
        const extra = [
          e?.correo ? `correo: ${e.correo}` : null,
          e?.telefonos ? `tel: ${e.telefonos}` : null,
          e?.id_t ? `turno: ${e.id_t}` : null,
          e?.id_b ? `break: ${e.id_b}` : null,
          e?.id_ba ? `almuerzo: ${e.id_ba}` : null,
          e?.id_a ? `area: ${e.id_a}` : null
        ]
          .filter(Boolean)
          .join(", ");
        return `${idx + 1}. ${name || "Empleado"} (${ci})${extra ? ` - ${extra}` : ""}`;
      },
      rows.length
    );

    entries.push({
      source: "sync:personal",
      title: "Empleados",
      text,
      metadata: { module: "personal", count: rows.length, generatedAt: nowIso }
    });

    results.sources.personal = { count: rows.length };
  } catch (err) {
    recordError("personal", err);
  }

  try {
    const data = await fetchJson(`${turnosBase}/api/turnos`);
    const rows = normalizeArray(data);
    const limited = rows.slice(0, sourceLimit);
    const text = buildListText(
      "Turnos disponibles",
      limited,
      (t, idx) => {
        const name = t?.NOMBRE_T || t?.nombre || "Turno";
        const tipo = t?.TIPO_T || t?.tipo;
        const desc = t?.DESCRIPCION_T || t?.descripcion;
        const hi = t?.HORA_INICIO_T || t?.hora_inicio_t;
        const hf = t?.HORA_FIN_T || t?.hora_fin_t;
        return `${idx + 1}. ${name}${tipo ? ` (${tipo})` : ""} ${hi || ""}-${hf || ""}${desc ? ` - ${desc}` : ""}`.trim();
      },
      rows.length
    );

    entries.push({
      source: "sync:turnos",
      title: "Turnos",
      text,
      metadata: { module: "turnos", count: rows.length, generatedAt: nowIso }
    });

    results.sources.turnos = { count: rows.length };
  } catch (err) {
    recordError("turnos", err);
  }

  try {
    const data = await fetchJson(`${recesosBase}/api/breaks`);
    const rows = normalizeArray(data);
    const limited = rows.slice(0, sourceLimit);
    const text = buildListText(
      "Recesos y breaks",
      limited,
      (b, idx) => {
        const name = b?.NOMBRE_B || b?.nombre || "Break";
        const tipo = b?.TIPO_B || b?.tipo;
        const desc = b?.DESCRIPCION_B || b?.descripcion;
        const hi = b?.HORA_INICIO_B || b?.hora_inicio_b;
        const dur = b?.TIEMPO_RECESO_B || b?.tiempo_receso_b;
        const turno = b?.ID_T || b?.id_t;
        return `${idx + 1}. ${name}${tipo ? ` (${tipo})` : ""} inicio ${hi || ""}, duracion ${dur || ""}${turno ? `, turno ${turno}` : ""}${desc ? ` - ${desc}` : ""}`.trim();
      },
      rows.length
    );

    entries.push({
      source: "sync:recesos",
      title: "Recesos",
      text,
      metadata: { module: "recesos", count: rows.length, generatedAt: nowIso }
    });

    results.sources.recesos = { count: rows.length };
  } catch (err) {
    recordError("recesos", err);
  }

  try {
    const { start, end } = getReportRange();
    const data = await fetchJson(
      `${pausasVisitasBase}/api/reportes/pausas?fechaInicio=${start}&fechaFin=${end}`
    );
    const rows = normalizeArray(data);
    const limited = rows.slice(0, sourceLimit);
    const text = buildListText(
      `Pausas y visitas (${start} a ${end})`,
      limited,
      (p, idx) => {
        const name = [p?.nombres, p?.apellidos].filter(Boolean).join(" ");
        const tipo = p?.tipo ? `${p.tipo}${p.sub_tipo ? `/${p.sub_tipo}` : ""}` : "";
        const ci = p?.ci ? `CI ${p.ci}` : "";
        const hora = p?.hora_ini ? `${p.hora_ini}-${p.hora_fin || ""}` : "";
        const obs = p?.observacion ? `obs: ${p.observacion}` : "";
        return `${idx + 1}. ${name} ${ci} ${tipo} ${p?.fecha || ""} ${hora} ${obs}`.replace(/\s+/g, " ").trim();
      },
      rows.length
    );

    entries.push({
      source: "sync:pausas-visitas",
      title: "Pausas y visitas",
      text,
      metadata: { module: "pausas", count: rows.length, range: { start, end }, generatedAt: nowIso }
    });

    results.sources.pausasVisitas = { count: rows.length, range: { start, end } };
  } catch (err) {
    recordError("pausas-visitas", err);
  }

  try {
    const { start, end } = getReportRange();
    const data = await fetchJson(
      `${firmaBase}/api/reportes/jornada?fechaInicio=${start}&fechaFin=${end}`
    );
    const rows = normalizeArray(data);
    const limited = rows.slice(0, sourceLimit);
    const text = buildListText(
      `Reporte de jornada (${start} a ${end})`,
      limited,
      (r, idx) => {
        const name = [r?.nombres, r?.apellidos].filter(Boolean).join(" ");
        const ci = r?.ci ? `CI ${r.ci}` : "";
        const ingreso = r?.ingreso ? `ingreso ${r.ingreso}` : "";
        const salida = r?.salida ? `salida ${r.salida}` : "";
        const alm = r?.almuerzo ? `almuerzo ${r.almuerzo}` : "";
        const obs = r?.observacion ? `obs: ${r.observacion}` : "";
        return `${idx + 1}. ${name} ${ci} ${r?.fecha || ""} ${ingreso} ${salida} ${alm} ${obs}`.replace(/\s+/g, " ").trim();
      },
      rows.length
    );

    entries.push({
      source: "sync:firma",
      title: "Jornada por empleado",
      text,
      metadata: { module: "firma", count: rows.length, range: { start, end }, generatedAt: nowIso }
    });

    results.sources.firma = { count: rows.length, range: { start, end } };
  } catch (err) {
    recordError("firma", err);
  }

  entries.push({
    source: "sync:pausas-activas",
    title: "Registrar pausas activas",
    text:
      "Para registrar pausas activas grupales usa el endpoint POST /api/pausas/activas en la API de pausas activas. Campos requeridos: listaCedulas (array de CI), tipo, fecha, hora_inicio. Campos opcionales: sub_tipo, observacion, hora_fin.",
    metadata: { module: "pausas", generatedAt: nowIso, api: pausasActivasBase }
  });

  const kb = await readKB();
  const kept = kb.items.filter((it) => !String(it.source || "").startsWith("sync:"));
  const removed = kb.items.length - kept.length;

  const newItems = [];
  for (const entry of entries) {
    if (!entry?.text) continue;
    const chunks = chunkText(entry.text);
    for (const chunk of chunks) {
      newItems.push({
        id: randomId(),
        source: entry.source,
        title: entry.title || null,
        chunk,
        metadata: entry.metadata || {},
        createdAt: nowIso
      });
    }
  }

  kb.items = [...kept, ...newItems];
  await writeKB(kb);

  results.added = newItems.length;
  results.removed = removed;
  results.ok = results.errors.length === 0;

  return results;
}

export async function syncNow(_req, res) {
  try {
    const result = await runSync();
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}

export function startSyncScheduler() {
  const onStart = toBool(process.env.SYNC_ON_START, false);
  const intervalMinutes = Number(process.env.SYNC_INTERVAL_MINUTES || 0);

  if (onStart) {
    runSync().catch((err) => {
      console.error("sync on start failed:", err);
    });
  }

  if (intervalMinutes > 0) {
    const ms = intervalMinutes * 60 * 1000;
    setInterval(() => {
      runSync().catch((err) => {
        console.error("scheduled sync failed:", err);
      });
    }, ms);
  }
}
