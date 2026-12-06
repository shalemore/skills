// Reports runtime import cycles using TypeScript's module resolver. Only value imports and value
// re-exports count: type-only imports and inline `type` specifiers are erased at runtime.
//
// Usage: bun scripts/cycles.ts [tsconfig-glob ...]

import { glob } from "node:fs/promises";
import path from "node:path";
import { Project, type SourceFile } from "ts-morph";

const ROOT = process.cwd();

const DEFAULT_CONFIGS = [
  "tsconfig.json",
  "apps/*/tsconfig*.json",
  "packages/*/tsconfig.json",
  "plugins/*/tsconfig.json",
];

const IGNORED = [
  /\/dist\//u,
  /\/node_modules\//u,
  /\/styled-system\//u,
  /\/paraglide\//u,
  /\/e2e\//u,
  /\.gen\.ts$/u,
  /\.d\.ts$/u,
];

function isIgnored(filePath: string): boolean {
  const normalized = filePath.replaceAll("\\", "/");
  return IGNORED.some((pattern) => pattern.test(normalized));
}

async function listConfigs(patterns: readonly string[]): Promise<string[]> {
  const matches = await Promise.all(patterns.map((pattern) => Array.fromAsync(glob(pattern))));
  return [...new Set(matches.flat().map((file) => file.replaceAll("\\", "/")))]
    .filter((file) => !isIgnored(file))
    .toSorted();
}

function valueImportsOf(source: SourceFile): string[] {
  const targets: string[] = [];

  for (const declaration of source.getImportDeclarations()) {
    if (declaration.isTypeOnly()) continue;
    const target = declaration.getModuleSpecifierSourceFile();
    if (target === undefined) continue;
    const hasValue =
      declaration.getDefaultImport() !== undefined ||
      declaration.getNamespaceImport() !== undefined ||
      declaration.getNamedImports().some((named) => !named.isTypeOnly());
    if (hasValue) targets.push(target.getFilePath());
  }

  for (const declaration of source.getExportDeclarations()) {
    if (declaration.isTypeOnly()) continue;
    const target = declaration.getModuleSpecifierSourceFile();
    if (target === undefined) continue;
    const hasValue =
      declaration.getNamespaceExport() !== undefined ||
      declaration.getNamedExports().some((named) => !named.isTypeOnly());
    if (hasValue) targets.push(target.getFilePath());
  }

  return targets;
}

const cliPatterns = process.argv.slice(2);
const configPatterns = cliPatterns.length > 0 ? cliPatterns : DEFAULT_CONFIGS;
const configs = await listConfigs(configPatterns);

const sources = new Map<string, SourceFile>();
for (const config of configs) {
  const project = new Project({ tsConfigFilePath: config, skipAddingFilesFromTsConfig: false });
  for (const source of project.getSourceFiles()) {
    const filePath = source.getFilePath();
    if (!isIgnored(filePath)) sources.set(filePath, source);
  }
}

const graph = new Map<string, string[]>();
for (const [filePath, source] of sources) {
  graph.set(
    filePath,
    valueImportsOf(source).filter((target) => sources.has(target)),
  );
}

const visiting = new Set<string>();
const visited = new Set<string>();
const stack: string[] = [];
const cycles: string[][] = [];
const reported = new Set<string>();

function visit(file: string): void {
  if (visited.has(file)) return;
  if (visiting.has(file)) {
    const start = stack.indexOf(file);
    const cycle = [...stack.slice(start), file].map((entry) => path.relative(ROOT, entry));
    const key = cycle.toSorted((left, right) => left.localeCompare(right)).join("\n");
    if (!reported.has(key)) {
      reported.add(key);
      cycles.push(cycle);
    }
    return;
  }

  visiting.add(file);
  stack.push(file);
  for (const target of graph.get(file) ?? []) visit(target);
  stack.pop();
  visiting.delete(file);
  visited.add(file);
}

for (const file of graph.keys()) visit(file);

if (cycles.length === 0) {
  console.log(`No runtime import cycles across ${sources.size} module(s).`);
  process.exit(0);
}

for (const cycle of cycles) console.log(cycle.join("\n  -> "));
console.log(`\n${cycles.length} cycle(s) across ${sources.size} module(s).`);
process.exit(1);
