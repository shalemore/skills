# Skills

Agent skills for coding agents.

## Install

### pnpm

```sh
mkdir -p .agents/skills
pnpm add -D github:shalemore/skills
```

pnpm links approved skills into every existing `.<name>/skills` directory at the workspace root as symlinks, including `.agents/skills`. Add this to the consuming project's `pnpm-workspace.yaml` so every install approves the package without prompting:

```yaml
permissions:
  "@shalemore/skills@git+https://github.com/shalemore/skills.git":
    skills: true
```

Commit the lockfile and `.agents/skills/.gitignore` (pnpm writes the link entries there) so fresh clones and CI install the links. Remove any existing copies or links of the same skills from `.agents/skills` first; pnpm keeps entries it did not create and falls back to a prefixed link name. If the package is installed from npm (`pnpm add -D @shalemore/skills`), use `"@shalemore/skills"` as the permissions key instead.

### npx skills

```sh
npx skills add shalemore/skills
```

Installs into the current project by default; pass `-g` for a user-wide install.

## Skills

- [Agentic Localization](./skills/agentic-localization/SKILL.md): Evidence-based workflow and quality standards for AI-driven, unattended multi-language localization at scale (UI strings, i18n dictionaries, and localized docs). Use when adding, editing, or reviewing translations across locales without native reviewers.
- [Issue-driven fixes](./skills/issue-driven-fixes/SKILL.md): Turn a batch of user-reported problems into verified, atomic GitHub issues and fix them one at a time with commits that close them. Use when the user describes several bugs, regressions, or polish requests in plain language and expects them tracked on GitHub, checked before filing, and fixed in order, including when new requests arrive mid-work and when a problem turns out to be different from the report.
- [TypeScript Engineering](./skills/typescript-engineering/SKILL.md): Strict TypeScript coding, Effect-first data modeling, static checking (oxfmt, oxlint, ast-grep, tsgo), and AST-driven refactoring standards. Use when writing, reviewing, auditing, or refactoring TypeScript/TSX codebases.

## License

[MIT](LICENSE)
