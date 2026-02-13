import fs from "fs/promises";
import path from "path";

const KB_PATH = path.join(process.cwd(), "data", "kb.json");

export async function readKB() {
  const raw = await fs.readFile(KB_PATH, "utf8");
  return JSON.parse(raw);
}

export async function writeKB(kb) {
  await fs.writeFile(KB_PATH, JSON.stringify(kb, null, 2), "utf8");
}
