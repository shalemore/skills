// Generates the root README.md list from each skill's SKILL.md heading and frontmatter
// description.
//
// Usage: bun run generate:readme

import { glob, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

interface SkillEntry {
  readonly title: string;
  readonly description: string;
  readonly relativePath: string;
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseSkillMetadata(
  content: string,
  fallbackName: string,
): { readonly title: string; readonly description: string } {
  const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/u);
  const body = frontmatterMatch === null ? content : content.slice(frontmatterMatch[0].length);
  const headingMatch = body.match(/^#\s+(.+)$/mu);

  let name = fallbackName;
  let description = "";

  if (frontmatterMatch !== null) {
    const block = frontmatterMatch[1] ?? "";
    for (const line of block.split(/\r?\n/u)) {
      const colonIndex = line.indexOf(":");
      if (colonIndex === -1) continue;
      const key = line.slice(0, colonIndex).trim();
      const value = unquoteYamlScalar(line.slice(colonIndex + 1));
      if (key === "name" && value.length > 0) name = value;
      if (key === "description" && value.length > 0) description = value;
    }
  }

  const title = headingMatch?.[1]?.trim() ?? name;
  return { title, description: description.replaceAll(/\s+/gu, " ").trim() };
}

const skillFiles = (await Array.fromAsync(glob("skills/*/SKILL.md")))
  .map((file) => file.replaceAll("\\", "/"))
  .toSorted((left, right) => left.localeCompare(right));

const entries: SkillEntry[] = await Promise.all(
  skillFiles.map(async (relativePath) => {
    const content = await readFile(relativePath, "utf8");
    const folderName = path.posix.basename(path.posix.dirname(relativePath));
    const { title, description } = parseSkillMetadata(content, folderName);
    return { title, description, relativePath };
  }),
);

const sortedEntries = entries.toSorted((left, right) => left.title.localeCompare(right.title));

const items = sortedEntries.map(
  (entry) => `- [${entry.title}](./${entry.relativePath}): ${entry.description}`,
);

const readme = [
  "# Skills",
  "",
  "Agent skills for coding agents.",
  "",
  "## Install",
  "",
  "```sh",
  "npx skills add shalemore/skills",
  "```",
  "",
  "## Skills",
  "",
  ...items,
  "",
  "## License",
  "",
  "[MIT](LICENSE)",
  "",
].join("\n");

await writeFile("README.md", readme, "utf8");
console.log(`Generated README.md with ${sortedEntries.length} skill(s).`);
