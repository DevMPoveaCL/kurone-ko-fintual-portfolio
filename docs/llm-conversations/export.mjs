// Usage: node export.mjs <session.jsonl> <out.md>
// Renders the human-visible conversation: user prompts, assistant replies,
// the user's answers to structured questions, and one line per tool call.
// Omits system prompt, harness notices, hidden reasoning and memory-tool payloads
// (they contain unrelated personal data from other projects).
import fs from "node:fs";
const [, , input, output] = process.argv;
const entries = fs.readFileSync(input, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const redact = (s) =>
  s
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email redacted]")
    .replace(/[A-Z]:[\\/]Users[\\/][^\\/\s]+/gi, "~");
const clip = (s, n) => (s.length > n ? s.slice(0, n) + " …" : s);
const out = ["# LLM conversation: Fintual portfolio challenge", "",
  "Exported from the coding-agent session (el Gentleman harness on Pi, model Claude Opus 5.5).",
  "Shown: user prompts, assistant replies, the user's answers to the agent's questions, and every tool call in one line.",
  "Omitted: the system prompt, harness notices, hidden reasoning, and memory-tool payloads, because they hold unrelated personal data. Full file contents are in the repository itself.", ""];
const text = (content) => (typeof content === "string" ? content : content.filter((c) => c.type === "text").map((c) => c.text).join("\n"));
const summarize = (name, a = {}) => {
  if (name.startsWith("mem_")) return `${name} (memory bookkeeping, payload omitted)`;
  const key = a.command ?? a.path ?? a.query ?? a.action ?? (a.questions ? "structured questions" : "");
  return `${name}: ${clip(String(key).replace(/\s+/g, " "), 220)}`;
};
for (const e of entries) {
  const m = e.message;
  if (e.type !== "message" || !m) continue;
  if (m.role === "user") out.push("## User", "", redact(text(m.content).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim()), "");
  if (m.role === "assistant") {
    const said = text(m.content).trim();
    const calls = m.content.filter((c) => c.type === "toolCall");
    if (!said && !calls.length) continue;
    out.push("## Assistant", "");
    if (said) out.push(redact(said), "");
    for (const c of calls) {
      out.push(`- \`${redact(summarize(c.name, c.arguments))}\``);
      for (const q of c.arguments?.questions ?? []) {
        out.push(`  - **${q.question}**`);
        for (const o of q.options) out.push(`    - ${o.label}: ${o.description}`);
      }
    }
    if (calls.length) out.push("");
  }
  if (m.role === "toolResult" && /ask_user/.test(m.toolName)) out.push("## User (answers)", "", redact(text(m.content)), "");
}
fs.mkdirSync(output.replace(/[\/][^\/]+$/, ""), { recursive: true });
fs.writeFileSync(output, out.join("\n"));
console.log(`wrote ${out.length} lines`);
