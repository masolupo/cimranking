// Legge supabase/data/impostor-words/*.tsv (formato: Parola|indizio|indizio|...),
// controlla e toglie i doppioni, poi (con --sql <file>) scrive le INSERT per Supabase.
//   node scripts/build-impostor-words.mjs            -> solo controlli e statistiche
//   node scripts/build-impostor-words.mjs --sql out.sql
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "supabase/data/impostor-words";
const norm = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const words = new Map();
const problems = [];
let dupes = 0;

for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsv")).sort()) {
  readFileSync(join(dir, file), "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (!line.trim()) return;
      const where = `${file}:${i + 1}`;
      const [word, ...rest] = line.split("|").map((p) => p.trim());
      const hints = [];
      const seen = new Set();
      for (const h of rest) {
        const n = norm(h);
        if (!h || seen.has(n)) continue;
        seen.add(n);
        hints.push(h);
      }
      const key = norm(word);
      if (!word || key.length < 2) return problems.push(`${where} parola vuota`);
      if (word.length > 40) problems.push(`${where} parola troppo lunga: ${word}`);
      // l'indizio non deve contenere la parola (o la sua radice)
      const root = key.replace(/ /g, "").slice(0, Math.max(4, key.replace(/ /g, "").length - 2));
      const good = hints.filter((h) => {
        const hn = norm(h).replace(/ /g, "");
        const leaks = key.length >= 4 && (hn.includes(key.replace(/ /g, "")) || (root.length >= 5 && hn.includes(root)));
        if (leaks) problems.push(`${where} ${word}: l'indizio "${h}" contiene la parola`);
        return !leaks && h.length <= 40;
      });
      if (good.length < 3) return problems.push(`${where} ${word}: servono almeno 3 indizi (ne ha ${good.length})`);
      if (words.has(key)) return void dupes++;
      words.set(key, { word, hints: good.slice(0, 4) });
    });
}

const list = [...words.values()];
const perHints = [3, 4].map((n) => list.filter((w) => w.hints.length === n).length);
console.log(`parole valide: ${list.length}  (doppioni scartati: ${dupes})  con 3 indizi: ${perHints[0]}, con 4: ${perHints[1]}`);
if (problems.length) console.log(`\nProblemi (${problems.length}):\n` + problems.slice(0, 60).join("\n"));

const out = process.argv.indexOf("--sql");
if (out > -1) {
  const q = (s) => `'${s.replace(/'/g, "''")}'`;
  const rows = list.map((w) => `(${q(w.word)}, array[${w.hints.map(q).join(", ")}])`);
  const chunks = [];
  for (let i = 0; i < rows.length; i += 400) {
    chunks.push(
      `insert into public.impostor_words (word, hints) values\n${rows.slice(i, i + 400).join(",\n")}\non conflict (word) do update set hints = excluded.hints;`,
    );
  }
  writeFileSync(process.argv[out + 1], chunks.join("\n\n") + "\n");
  console.log(`scritto ${process.argv[out + 1]} (${rows.length} righe)`);
}
