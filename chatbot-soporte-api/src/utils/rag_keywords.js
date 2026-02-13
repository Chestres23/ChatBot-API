import { readKB } from "./kbStore.js";

const STOPWORDS = new Set([
  "a", "al", "algo", "algunas", "algunos", "ante", "antes", "aqui", "asi",
  "bajo", "bien", "cada", "como", "con", "contra", "cual", "cuando", "de",
  "del", "desde", "donde", "durante", "e", "el", "ella", "ellas", "ellos",
  "en", "entre", "era", "erais", "eran", "eras", "es", "esa", "esas", "ese",
  "eso", "esos", "esta", "estaba", "estaban", "estado", "estais", "estamos",
  "estan", "estar", "estas", "este", "esto", "estos", "estoy", "fue", "fuera",
  "fueron", "ha", "haber", "habia", "han", "hasta", "hay", "la", "las", "le",
  "les", "lo", "los", "mas", "me", "mi", "mis", "mucho", "muy", "no",
  "nos", "nosotros", "o", "os", "otra", "otras", "otro", "otros", "para",
  "pero", "poco", "por", "porque", "que", "quien", "se", "sea", "ser",
  "si", "sin", "sobre", "su", "sus", "tambien", "te", "tengo", "ti", "tu",
  "tus", "un", "una", "uno", "unos", "unas", "y", "ya"
]);

const SYNONYMS = {
  breaks: "receso",
  break: "receso",
  recesos: "receso",
  receso: "receso",
  almuerzos: "almuerzo",
  almuerzo: "almuerzo",
  pausas: "pausa",
  pausa: "pausa",
  visitas: "pausa",
  visita: "pausa",
  agregar: "registrar",
  agrego: "registrar",
  agregas: "registrar",
  agregarlo: "registrar",
  anadir: "registrar",
  crear: "registrar",
  creo: "registrar",
  crearlo: "registrar",
  sacar: "generar",
  saco: "generar",
  generar: "generar",
  hago: "generar",
  reporte: "reporte",
  reportes: "reporte",
  turno: "turno",
  turnos: "turno"
};

function normalizeText(s) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function tokenize(s) {
  return normalizeText(s)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => SYNONYMS[t] || t)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

export async function retrieveContextKeywords(query, topK = 6) {
  const kb = await readKB();
  const qTokens = new Set(tokenize(query));

  // Si no hay tokens válidos en la query, retornar vacío
  if (qTokens.size === 0) {
    return [];
  }

  const scored = kb.items.map((it) => {
    const tTokens = tokenize(`${it.title || ""} ${it.chunk || ""}`);
    let hits = 0;
    for (const t of tTokens) if (qTokens.has(t)) hits++;
    
    // Score mejorado: penalizar si no hay suficientes hits
    if (hits === 0) return { ...it, score: 0 };
    
    // Usar formula que prioriza exactitud: (precision * recall * hits) / queryLen
    // Esto hace que un match perfecto sea mucho mejor
    const precision = hits / Math.max(tTokens.length, 1); // % del documento que coincide
    const recall = hits / qTokens.size; // % de la query que se encuentra
    const score = (precision * recall * hits) / Math.max(qTokens.size, 1);
    
    return { ...it, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
