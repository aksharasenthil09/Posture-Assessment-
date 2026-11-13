import { readFile } from "node:fs/promises";
import { ESLint } from "eslint";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import { expect, test } from "vitest";

const hookLint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: {
    files: ["**/*.tsx"],
    linterOptions: { reportUnusedDisableDirectives: false },
    languageOptions: { parser: tseslint.parser },
    plugins: { "react-hooks": reactHooks },
    rules: { "react-hooks/rules-of-hooks": "error" },
  },
});

test.each(["__root.tsx", "landmark-review.$view.tsx"])(
  "%s keeps hooks unconditional across route states",
  async (name) => {
    const source = await readFile(new URL(`../routes/${name}`, import.meta.url), "utf8");
    const results = await hookLint.lintText(source, { filePath: name });
    expect(results.flatMap((result) => result.messages)).toEqual([]);
  },
);
