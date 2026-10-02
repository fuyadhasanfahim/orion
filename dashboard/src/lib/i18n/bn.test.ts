import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { bn } from "./bn.ts";
import { translate } from "./translate.ts";

const SRC = join(import.meta.dirname, "..", "..");

/** Every literal passed to t("…") or msg("…") anywhere in the app. */
function usedStrings(): Set<string> {
  const found = new Set<string>();
  for (const file of readdirSync(SRC, { recursive: true }) as string[]) {
    // The i18n folder only mentions t("…") in comments.
    if (!/\.tsx?$/.test(file) || file.endsWith(".test.ts") || file.startsWith(join("lib", "i18n"))) continue;
    const source = readFileSync(join(SRC, file), "utf8");
    for (const m of source.matchAll(/\b(?:t|msg)\("((?:[^"\\]|\\.)*)"/g)) found.add(JSON.parse(`"${m[1]}"`));
  }
  return found;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("every translatable string has Bangla", () => {
  const missing = [...usedStrings()].filter((s) => !(s in bn));
  assert.deepEqual(missing, [], `Add these to src/lib/i18n/bn.ts:\n${missing.join("\n")}`);
});

test("translations keep the same {placeholders} as the English", () => {
  const broken = Object.entries(bn).filter(([en, b]) => placeholders(en).join() !== placeholders(b).join());
  assert.deepEqual(broken, []);
});

test("translate fills placeholders and falls back to English", () => {
  assert.equal(translate("bn", "of {count} rooms", { count: 10 }), "10টি রুমের মধ্যে");
  assert.equal(translate("en", "of {count} rooms", { count: 10 }), "of 10 rooms");
  assert.equal(translate("bn", "Not translated yet"), "Not translated yet");
  assert.equal(translate("bn", "{a} and {b}", { a: 1 }), "1 and {b}", "a missing var stays visible");
});
