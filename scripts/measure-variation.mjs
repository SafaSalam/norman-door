// Measures how much the AI model's scores vary when it judges the same capture repeatedly.
// Usage: npm run measure:variation -- <url> [runs]
// Every run is a paid Claude API request.
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const [url, runsText = "5"] = process.argv.slice(2);
const runs = Number(runsText);
if (!url || !Number.isInteger(runs) || runs < 2) {
  console.error("Usage: npm run measure:variation -- <url> [runs, at least 2]");
  process.exit(1);
}

const load = async (path) =>
  (await runnerImport(fileURLToPath(new URL(`../src/lib/${path}`, import.meta.url)))).module;
const { capturePage } = await load("capture/index.ts");
const { judgeFromEnvironment } = await load("judge/index.ts");
const { score } = await load("scoring.ts");
const { JUDGED_PRINCIPLES } = await load("rules.ts");

const judge = judgeFromEnvironment();
if (!judge) {
  console.error("Set ANTHROPIC_API_KEY first, for example in .env.local.");
  process.exit(1);
}

const capture = await capturePage(url, {
  sandbox: process.env.CHROMIUM_SANDBOX !== "off",
  allowAddress: process.env.ALLOW_PRIVATE_ADDRESSES === "true" ? () => true : undefined,
});
const judgements = await Promise.all(Array.from({ length: runs }, () => judge(capture)));
const done = judgements.filter(({ status }) => status === "done");
console.log(`${capture.url}: ${done.length} of ${runs} runs succeeded`);
if (done.length < 2) process.exit(1);

const cards = done.map(({ findings }) => score(JUDGED_PRINCIPLES, findings));
const rows = {};
const summarise = (name, values) => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  rows[name] = {
    scores: values.join(", "),
    mean: Number(mean.toFixed(1)),
    range: Math.max(...values) - Math.min(...values),
    "std dev": Number(Math.sqrt(variance).toFixed(1)),
  };
};
for (const id of JUDGED_PRINCIPLES) {
  summarise(id, cards.map((card) => card.principles.find(({ principle }) => principle === id).score));
}
summarise("average", cards.map(({ overall }) => overall));
console.table(rows);

const counts = new Map();
for (const { findings } of done) {
  for (const { ruleId, evidence } of findings) {
    const key = `${ruleId} at ${evidence.selector}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
}
console.log("Problems, by how many runs reported them:");
for (const [key, count] of [...counts].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${count}/${done.length}  ${key}`);
}
