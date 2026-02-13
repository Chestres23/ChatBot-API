import { chunkText } from "../utils/chunking.js";
import { readKB, writeKB } from "../utils/kbStore.js";

export async function ingest(req, res) {
  try {
    const { source, title, text, metadata } = req.body;

    if (!source || !text) {
      return res.status(400).json({ error: "source y text son obligatorios" });
    }

    const kb = await readKB();
    const chunks = chunkText(text);

    let added = 0;

    for (const chunk of chunks) {
      kb.items.push({
        id: randomId(),
        source,
        title: title || null,
        chunk,
        metadata: metadata || {},
        createdAt: new Date().toISOString()
      });
      added++;
    }

    await writeKB(kb);

    res.json({ ok: true, chunksAdded: added });
  } catch (e) {
    res.status(500).json({ error: "ingest failed", detail: String(e.message) });
  }
}

function randomId() {
  return "kb_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}
