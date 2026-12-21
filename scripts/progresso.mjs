#!/usr/bin/env node
/**
 * Mostra o percentual de conclusão de cada etapa de docs/roadmap.md e o total.
 * Cada item "- [x]" ou "- [ ]" vale o mesmo. Uso:
 *
 *   npm run progresso            resumo por etapa e total
 *   npm run progresso -- falta   também lista o que falta em cada etapa
 */
import { readFileSync } from "node:fs";

const text = readFileSync(new URL("../docs/roadmap.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const showMissing = process.argv.includes("falta");

const stages = [];
let inGoal = false;
for (const line of text.split("\n")) {
  const heading = /^## (Etapa \d+\..*)$/.exec(line);
  if (heading) {
    stages.push({ title: heading[1], done: 0, total: 0, missing: [], goal: "" });
    continue;
  }
  const current = stages[stages.length - 1];
  if (!current) continue;
  const goal = /^\*\*Conclusão:\*\* (.*)$/.exec(line);
  if (goal) {
    current.goal = goal[1];
    inGoal = true;
    continue;
  }
  // O texto da conclusão quebra em várias linhas, até a linha em branco.
  if (inGoal) {
    if (line.trim() === "") inGoal = false;
    else current.goal += " " + line.trim();
    continue;
  }
  const item = /^- \[( |x)\] (.*)$/.exec(line);
  if (!item) continue;
  current.total += 1;
  if (item[1] === "x") current.done += 1;
  else current.missing.push(item[2]);
}

if (stages.length === 0) {
  console.error("Nenhuma etapa encontrada em docs/roadmap.md");
  process.exit(2);
}

const pct = (d, t) => (t === 0 ? 0 : Math.round((d / t) * 100));
const bar = (p) => "█".repeat(Math.round(p / 5)).padEnd(20, "░");

let done = 0;
let total = 0;
console.log("");
for (const s of stages) {
  done += s.done;
  total += s.total;
  const p = pct(s.done, s.total);
  const status = p === 100 ? "CONCLUÍDA" : `${s.total - s.done} item(ns) falta(m)`;
  console.log(`${s.title}`);
  console.log(`  ${bar(p)} ${String(p).padStart(3)}%  ${s.done}/${s.total}  ${status}`);
  if (showMissing) {
    if (s.goal) console.log(`  Conclusão: ${s.goal}`);
    for (const m of s.missing) console.log(`   [ ] ${m}`);
  }
}
const overall = pct(done, total);
console.log(`\nTOTAL DO SISTEMA  ${bar(overall)} ${overall}%  (${done} de ${total} itens)`);
const completed = stages.filter((s) => s.done === s.total).length;
console.log(`Etapas concluídas: ${completed} de ${stages.length}`);
