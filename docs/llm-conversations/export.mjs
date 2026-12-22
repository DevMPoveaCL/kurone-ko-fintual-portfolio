// Exporta la sesión del agente (JSONL de Pi) a un Markdown legible y agrega métricas.
//
// Uso:
//   node docs/llm-conversations/export.mjs <sesion.jsonl> <salida.md> [--readme README.md]
//
// Qué muestra: tus prompts, las respuestas del asistente, tus respuestas a las
// preguntas del agente y una línea por cada herramienta usada.
// Qué omite: el prompt de sistema, los avisos del harness, el razonamiento oculto
// y el contenido de la memoria (trae datos personales de otros proyectos).
// Además oculta emails y rutas con el nombre de usuario.
//
// Con --readme reemplaza el bloque entre los marcadores
// <!-- session-metrics:start --> y <!-- session-metrics:end --> del README,
// para que README y transcript muestren siempre los mismos números.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [, , input, output, flag, readmePath] = process.argv;
if (!input || !output || (flag !== undefined && (flag !== "--readme" || !readmePath))) {
  console.error("Uso: node export.mjs <sesion.jsonl> <salida.md> [--readme README.md]");
  process.exit(1);
}

const entries = fs
  .readFileSync(input, "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));

// ---------- Utilidades ----------

// Términos privados extra (usuario, nombres) llegan por variable de entorno,
// separados por coma, para no dejarlos escritos en este script público:
//   EXPORT_REDACT="termino1,termino2" node export.mjs ...
const privateTerms = (process.env.EXPORT_REDACT ?? "")
  .split(",")
  .map((t) => t.trim())
  .filter(Boolean);
const escapeRegExp = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const redact = (s) => {
  let clean = s
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email oculto]")
    .replace(/[A-Z]:[\\/]Users[\\/][^\\/\s]+/gi, "~");
  for (const term of privateTerms) {
    clean = clean.replace(new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi"), "[oculto]");
  }
  return clean;
};
const clip = (s, n) => (s.length > n ? `${s.slice(0, n)} …` : s);
const text = (content) =>
  typeof content === "string"
    ? content
    : content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
// Formato chileno en todo el reporte: punto de miles y coma decimal.
const num = (n, decimals) =>
  n.toLocaleString("es-CL", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const int = (n) => num(Math.round(n), 0);
const usd = (n) => `US$${num(n, 4)}`;
const minutes = (ms) => {
  const totalSeconds = Math.round(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m > 0 ? `${m} min ${s} s` : `${s} s`;
};
const summarize = (name, a = {}) => {
  if (name.startsWith("mem_")) return `${name} (memoria del agente, contenido omitido)`;
  const key = a.command ?? a.path ?? a.query ?? a.action ?? (a.questions ? "preguntas estructuradas" : "");
  return `${name}: ${clip(String(key).replace(/\s+/g, " "), 220)}`;
};

// ---------- Transcript ----------

const messages = entries.filter((e) => e.type === "message" && e.message);
const out = [
  "# Conversación con el LLM: desafío de portafolio de Fintual",
  "",
  "Exportada desde la sesión del agente de código (harness el Gentleman sobre Pi). Las métricas están al final.",
  "",
  "- **Se muestra:** los prompts del usuario, las respuestas del asistente, las respuestas del usuario a las preguntas del agente y una línea por cada herramienta usada.",
  "- **Se omite:** el prompt de sistema, los avisos del harness, el razonamiento oculto y el contenido de la memoria, que trae datos personales de otros proyectos. El contenido completo de los archivos está en el repositorio.",
  "",
];

for (const { message: m } of messages) {
  if (m.role === "user") {
    const said = text(m.content).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();
    out.push("## Usuario", "", redact(said), "");
  }
  if (m.role === "assistant") {
    const said = text(m.content).trim();
    const calls = m.content.filter((c) => c.type === "toolCall");
    if (!said && calls.length === 0) continue;
    out.push("## Asistente", "");
    if (said) out.push(redact(said), "");
    for (const c of calls) {
      out.push(`- \`${redact(summarize(c.name, c.arguments))}\``);
      for (const q of c.arguments?.questions ?? []) {
        out.push(`  - **${q.question}**`);
        for (const o of q.options) out.push(`    - ${o.label}: ${o.description}`);
      }
    }
    if (calls.length > 0) out.push("");
  }
  if (m.role === "toolResult" && /ask_user/.test(m.toolName)) {
    out.push("## Usuario (respuestas)", "", redact(text(m.content)), "");
  }
}

// ---------- Métricas ----------

const assistant = messages.filter((e) => e.message.role === "assistant");
const userPrompts = messages.filter((e) => e.message.role === "user");
const totals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, modelMs: 0 };
const costParts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const toolCounts = {};
const models = new Set();
for (const { message: m } of assistant) {
  const u = m.usage ?? {};
  totals.input += u.input ?? 0;
  totals.output += u.output ?? 0;
  totals.cacheRead += u.cacheRead ?? 0;
  totals.cacheWrite += u.cacheWrite ?? 0;
  totals.cost += u.cost?.total ?? 0;
  for (const k of Object.keys(costParts)) costParts[k] += u.cost?.[k] ?? 0;
  totals.modelMs += m.durationMs ?? 0;
  if (m.model) models.add(m.model);
  for (const c of m.content.filter((c) => c.type === "toolCall")) {
    toolCounts[c.name] = (toolCounts[c.name] ?? 0) + 1;
  }
}
const toolCalls = Object.values(toolCounts).reduce((a, b) => a + b, 0);
const promptTokens = totals.input + totals.cacheRead + totals.cacheWrite;
const cacheHit = promptTokens > 0 ? (totals.cacheRead / promptTokens) * 100 : 0;
const first = Date.parse(entries[0].timestamp);
const last = Date.parse(entries.at(-1).timestamp);
const outputPerSecond = totals.modelMs > 0 ? totals.output / (totals.modelMs / 1000) : 0;

// Métricas por prompt del usuario: todo lo que pasó hasta el siguiente prompt.
const turns = [];
for (const e of messages) {
  if (e.message.role === "user") turns.push({ start: Date.parse(e.timestamp), end: Date.parse(e.timestamp), responses: 0, tools: 0, output: 0, cost: 0, modelMs: 0 });
  const turn = turns.at(-1);
  if (!turn || e.message.role === "user") continue;
  turn.end = Date.parse(e.timestamp);
  if (e.message.role === "assistant") {
    turn.responses += 1;
    turn.tools += e.message.content.filter((c) => c.type === "toolCall").length;
    turn.output += e.message.usage?.output ?? 0;
    turn.cost += e.message.usage?.cost?.total ?? 0;
    turn.modelMs += e.message.durationMs ?? 0;
  }
}

// Línea de tiempo de commits: cuánto tardó cada unidad de trabajo.
let commits = [];
try {
  const repo = path.dirname(path.resolve(output));
  const log = execFileSync("git", ["log", "--reverse", "--format=%h|%cI|%s"], { cwd: repo, encoding: "utf8" });
  commits = log.trim().split("\n").filter(Boolean).map((line) => {
    const [hash, date, ...subject] = line.split("|");
    return { hash, time: Date.parse(date), subject: subject.join("|") };
  });
} catch {
  // Sin git disponible, la tabla de commits se omite.
}

const metrics = [
  "| Métrica | Valor |",
  "| --- | --- |",
  `| Modelo | ${[...models].join(", ")} |`,
  `| Duración total de la sesión | ${minutes(last - first)} (incluye el tiempo humano de lectura y respuesta) |`,
  `| Tiempo activo del modelo | ${minutes(totals.modelMs)} |`,
  `| Prompts del usuario | ${userPrompts.length} |`,
  `| Respuestas del modelo | ${assistant.length} |`,
  `| Llamadas a herramientas | ${toolCalls} |`,
  `| Tokens de entrada (sin caché) | ${int(totals.input)} |`,
  `| Tokens de salida | ${int(totals.output)} |`,
  `| Tokens leídos de caché | ${int(totals.cacheRead)} |`,
  `| Tokens escritos en caché | ${int(totals.cacheWrite)} |`,
  `| Aciertos de caché | ${num(cacheHit, 1)}% de la entrada |`,
  `| Velocidad de salida | ${num(outputPerSecond, 1)} tokens/s |`,
  `| Costo total estimado | **${usd(totals.cost)}** (entrada ${usd(costParts.input)}, salida ${usd(costParts.output)}, lectura de caché ${usd(costParts.cacheRead)}, escritura de caché ${usd(costParts.cacheWrite)}) |`,
];
const turnTable = [
  "| # | Duración | Tiempo del modelo | Respuestas | Herramientas | Tokens de salida | Costo estimado |",
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...turns.map((t, i) => `| ${i + 1} | ${minutes(t.end - t.start)} | ${minutes(t.modelMs)} | ${t.responses} | ${t.tools} | ${int(t.output)} | ${usd(t.cost)} |`),
];
const commitTable = commits.length === 0 ? [] : [
  "| Commit | Hora (UTC) | Desde el commit anterior (incluye tiempo humano) | Unidad de trabajo |",
  "| --- | --- | --- | --- |",
  ...commits.map((c, i) => `| \`${c.hash}\` | ${new Date(c.time).toISOString().slice(11, 16)} | ${i === 0 ? "—" : minutes(c.time - commits[i - 1].time)} | ${c.subject} |`),
];
const toolTable = [
  "| Herramienta | Llamadas |",
  "| --- | --- |",
  ...Object.entries(toolCounts).sort((a, b) => b[1] - a[1]).map(([name, n]) => `| \`${name}\` | ${n} |`),
];
const note =
  "> El costo es un **cálculo de Pi** con los precios publicados del modelo, no la factura del proveedor. La lectura de caché es alta porque cada llamada vuelve a leer el contexto completo, y por eso casi todo el costo viene del caché, que es barato.";

out.push(
  "## Métricas de la sesión", "", ...metrics, "", note, "",
  "### Por prompt del usuario", "", ...turnTable, "",
  ...(commitTable.length ? ["### Tiempo por unidad de trabajo (commits)", "", ...commitTable, ""] : []),
  "### Uso de herramientas", "", ...toolTable, "",
);

fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, out.join("\n"));
console.log(`transcript: ${out.length} líneas -> ${output}`);

if (readmePath) {
  const start = "<!-- session-metrics:start -->";
  const end = "<!-- session-metrics:end -->";
  const readme = fs.readFileSync(readmePath, "utf8");
  const from = readme.indexOf(start);
  const to = readme.indexOf(end);
  if (from === -1 || to === -1 || to < from) {
    console.error(`No encontré los marcadores ${start} / ${end} en ${readmePath}.`);
    process.exit(1);
  }
  const block = [start, "", ...metrics, "", note, "", ...commitTable, "", end].join("\n");
  fs.writeFileSync(readmePath, readme.slice(0, from) + block + readme.slice(to + end.length));
  console.log(`README: métricas actualizadas en ${readmePath}`);
}
