import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CONFIG_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "permissions.json",
);

export type Rule = { pattern: RegExp; reason: string };

export type Section = { whitelist: Rule[]; blacklist: Rule[] };

export type Permissions = { bash: Section; read: Section; write: Section; edit: Section };

export type Verdict =
  | { action: "allow" }
  | { action: "block"; reason: string };

function toRule(entry: unknown): Rule | null {
  if (typeof entry === "string") {
    return { pattern: new RegExp(entry, "u"), reason: entry };
  }
  if (entry && typeof entry === "object") {
    const o = entry as { pattern?: string; reason?: string };
    if (typeof o.pattern === "string") {
      return { pattern: new RegExp(o.pattern, "u"), reason: o.reason ?? o.pattern };
    }
  }
  return null;
}

function toSection(raw: Record<string, unknown> | undefined | null): Section {
  const norm = (xs: unknown): Rule[] =>
    Array.isArray(xs)
      ? xs.map(toRule).filter((r): r is Rule => r !== null)
      : [];
  return {
    whitelist: norm(raw?.whitelist),
    blacklist: norm(raw?.blacklist),
  };
}

export function loadPermissions(path: string = CONFIG_PATH): Permissions {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`Invalid JSON at ${path}: ${(err as Error).message}`);
  }
  return {
    bash: toSection(raw?.bash as Record<string, unknown> | undefined),
    read: toSection(raw?.read as Record<string, unknown> | undefined),
    write: toSection(raw?.write as Record<string, unknown> | undefined),
    edit: toSection(raw?.edit as Record<string, unknown> | undefined),
  };
}

/** Whitelist overrides blacklist; unmatched input is allowed. */
export function evaluate(section: Section, input: string): Verdict {
  for (const r of section.whitelist) {
    if (r.pattern.test(input)) return { action: "allow" };
  }
  for (const r of section.blacklist) {
    if (r.pattern.test(input)) {
      return { action: "block", reason: `Blocked: ${r.reason}` };
    }
  }
  return { action: "allow" };
}
