import { generateAnswer } from "../utils/openai.js";
import { retrieveContextKeywords } from "../utils/rag_keywords.js";

// Detectar intent predefinidos (saludos, ayuda, etc)
function detectIntent(message) {
  const msg = message.toLowerCase().trim();
  
  // Saludos
  if (/^(hola|hi|hey|buenos|buenas|saludos|ey|oye)\b/.test(msg)) {
    return { intent: "greeting", confidence: 0.9 };
  }
  
  // Pedidos de ayuda genéricos (muy cortos)
  if (/^(ayuda|help|necesito|ayudame|me|dame|me\s+ayuda)$/.test(msg)) {
    return { intent: "help_request", confidence: 0.8 };
  }
  
  return { intent: "query", confidence: 0 };
}

// Respuestas predefinidas SOLO para intents genéricos (hola, ayuda)
function getIntentResponse(intent) {
  const responses = {
  greeting: `¡Hola! 👋

Estoy listo para ayudarte. Escribe tu pregunta y buscare en la base de conocimiento.

Ejemplo: "como registro una firma"`,

  help_request: `Temas disponibles:

• Personal
• Turnos
• Recesos
• Tiempos fuera
• Reportes

Escribe tu pregunta.`
  };
  
  return responses[intent] || null;
}

function formatKBAnswer(chunk) {
  if (!chunk) return "";
  
  // Formatea mejor el texto del KB
  return chunk
    .split("\n")
    .join("\n")
    .trim();
}

function kbOnlyAnswer(top) {
  if (!Array.isArray(top) || top.length === 0) return "";
  const best = top[0];
  return (best?.chunk || "").trim();
}

export async function chat(req, res) {
  try {
    const debug = String(process.env.DEBUG_CHAT ?? "").toLowerCase() === "true";
    const llmEnabled = String(process.env.USE_LLM ?? "true").toLowerCase() !== "false";

    const { message } = req.body;
    if (!message) {
      return res.status(400).json({ error: "message requerido" });
    }

    const topK = Number(process.env.RAG_TOPK || 6);
    const top = await retrieveContextKeywords(message, topK);

    const minScore = Number(process.env.RAG_MIN_SCORE || 0.15);
    const hasGoodContext = top.length > 0 && top[0].score >= minScore;

    const contextText = top
      .map(
        (c, i) =>
          `[${i + 1}] (${c.source}) score=${Number(c.score).toFixed(4)}\n${c.chunk}`
      )
      .join("\n\n");

    // 1. Si hay BUEN CONTEXTO en KB → usar LLM para respuesta mas natural
    let answer = "";
    let usedKB = false;
    let usedLLM = false;
    
    if (hasGoodContext) {
      usedKB = true;
      if (llmEnabled) {
        const system =
          "Eres un asistente de soporte. Usa el contexto proporcionado para responder. " +
          "Responde en espanol, claro y breve. Si el contexto no alcanza, indicalo.";

        const user = `Contexto:\n${contextText}\n\nPregunta: ${message}`;

        answer = await generateAnswer({ system, user });
        usedLLM = Boolean(answer);
      }

      if (!answer) {
        answer = kbOnlyAnswer(top);
      }
    } else {
      // 2. Si NO hay contexto en KB → usar intent predefinido
      const intentData = detectIntent(message);
      const intentResponse = getIntentResponse(intentData.intent);
      
      if (intentResponse) {
        answer = intentResponse;
      } else if (llmEnabled) {
        // 3. Si NO hay intent ni KB → usar LLM
        const system =
          "Eres un asistente de soporte. Responde en espanol y de forma breve. " +
          "Si no sabes la respuesta, indica que no tienes informacion suficiente.";

        const user = contextText
          ? `Contexto:\n${contextText}\n\nPregunta: ${message}`
          : `Pregunta: ${message}`;

        answer = await generateAnswer({ system, user });
        usedLLM = Boolean(answer);
      }

      if (!answer) {
        // 4. Fallback si el LLM no responde
        answer = "No encontre informacion exacta. Intenta con una pregunta mas especifica.";
      }
    }

    const payload = {
      answer: answer || "No puedo ayudarte con eso. ¿Tienes otra pregunta?",
      canEscalate: !hasGoodContext,
      usedKB: usedKB,
      usedLLM: usedLLM,
      topMatches: top.map((t) => ({
        source: t.source,
        title: t.title || null,
        score: t.score,
        id: t.id
      }))
    };

    if (debug) {
      payload.debug = {
        hasGoodContext,
        usedKB,
        topScore: top.length > 0 ? top[0].score : 0
      };
    }

    res.json(payload);
  } catch (e) {
    const debug = String(process.env.DEBUG_CHAT ?? "").toLowerCase() === "true";
    if (debug) {
      console.error("chat.controller error:", e);
    }
    res.status(500).json({
      error: "chat failed",
      detail: String(e.message)
    });
  }
}
