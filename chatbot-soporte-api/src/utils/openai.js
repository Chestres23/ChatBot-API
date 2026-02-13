import dotenv from "dotenv";
dotenv.config();

export async function generateAnswer({ system, user }) {
  const llmEnabled = String(process.env.USE_LLM ?? "true").toLowerCase() !== "false";
  if (!llmEnabled) return "";

  const model = process.env.LOCAL_LLM_MODEL;
  if (!model) return "";

  const baseURL = (process.env.LMSTUDIO_BASE_URL || "http://localhost:1234").replace(/\/+$/, "");
  const url = `${baseURL}/v1/chat/completions`;

  console.debug(`[LLM] Intentando llamar a ${url} con modelo: ${model}`);

  const controller = new AbortController();
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS || 60000); // Aumentado a 60 segundos
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    console.debug(`[LLM] Enviando request...`);
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ],
        temperature: 0.2
      }),
      signal: controller.signal
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`${resp.status} ${text || resp.statusText}`.trim());
    }

    const data = await resp.json();
    const answer = data?.choices?.[0]?.message?.content ?? "";
    console.debug(`[LLM] Respuesta obtenida: ${answer.substring(0, 100)}...`);
    return answer;
  } finally {
    clearTimeout(timeout);
  }
}
