import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";

import {
  CONFIG_PATH,
  evaluate,
  loadPermissions,
  type Section,
} from "./permissions";

function writeConfig(dir: string, data: unknown): string {
  const path = join(dir, "permissions.json");
  writeFileSync(path, JSON.stringify(data));
  return path;
}

describe("loadPermissions", () => {
  let tempDir: string;

  afterEach(() => {
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it("parses string rules with reason defaulting to pattern", () => {
    tempDir = mkdtempSync(join(tmpdir(), "perm-mgr-"));
    const path = writeConfig(tempDir, {
      bash: { whitelist: ["^git status$"], blacklist: [] },
    });

    const perms = loadPermissions(path);

    expect(perms.bash.whitelist).toHaveLength(1);
    expect(perms.bash.whitelist[0].pattern).toEqual(/^git status$/u);
    expect(perms.bash.whitelist[0].reason).toBe("^git status$");
  });

  it("parses object rules and preserves reason", () => {
    tempDir = mkdtempSync(join(tmpdir(), "perm-mgr-"));
    const path = writeConfig(tempDir, {
      bash: {
        blacklist: [{ pattern: "\\bsudo\\b", reason: "sudo" }],
      },
    });

    const perms = loadPermissions(path);

    expect(perms.bash.blacklist).toHaveLength(1);
    expect(perms.bash.blacklist[0].pattern).toEqual(/\bsudo\b/u);
    expect(perms.bash.blacklist[0].reason).toBe("sudo");
  });

  it("skips invalid entries in rule arrays", () => {
    tempDir = mkdtempSync(join(tmpdir(), "perm-mgr-"));
    const path = writeConfig(tempDir, {
      bash: {
        whitelist: ["^ok$", 42, null, { reason: "missing pattern" }],
        blacklist: [{ pattern: "\\bbad\\b", reason: "bad" }],
      },
    });

    const perms = loadPermissions(path);

    expect(perms.bash.whitelist).toHaveLength(1);
    expect(perms.bash.whitelist[0].reason).toBe("^ok$");
    expect(perms.bash.blacklist).toHaveLength(1);
  });

  it("returns empty sections when keys are missing", () => {
    tempDir = mkdtempSync(join(tmpdir(), "perm-mgr-"));
    const path = writeConfig(tempDir, {});

    const perms = loadPermissions(path);

    for (const section of [perms.bash, perms.read, perms.write, perms.edit]) {
      expect(section.whitelist).toEqual([]);
      expect(section.blacklist).toEqual([]);
    }
  });

  it("throws on invalid JSON", () => {
    tempDir = mkdtempSync(join(tmpdir(), "perm-mgr-"));
    const path = join(tempDir, "permissions.json");
    writeFileSync(path, "{ not json");

    expect(() => loadPermissions(path)).toThrow(/Invalid JSON at .+: /);
  });

  it("loads the real permissions.json without error", () => {
    const perms = loadPermissions(CONFIG_PATH);

    expect(perms.bash.blacklist.length).toBeGreaterThan(0);
    expect(perms.read.blacklist.length).toBeGreaterThan(0);
    expect(perms.write.blacklist.length).toBeGreaterThan(0);
    expect(perms.edit.blacklist.length).toBeGreaterThan(0);
  });
});

describe("evaluate", () => {
  const section = (whitelist: Section["whitelist"], blacklist: Section["blacklist"]): Section => ({
    whitelist,
    blacklist,
  });

  it("allows when whitelist matches even if blacklist would match", () => {
    const s = section(
      [{ pattern: /^git status$/u, reason: "git status" }],
      [{ pattern: /\bgit\b/u, reason: "git" }],
    );

    expect(evaluate(s, "git status")).toEqual({ action: "allow" });
  });

  it("blocks when blacklist matches and whitelist does not", () => {
    const s = section(
      [{ pattern: /^git status$/u, reason: "git status" }],
      [{ pattern: /\bsudo\b/u, reason: "sudo" }],
    );

    expect(evaluate(s, "sudo apt update")).toEqual({
      action: "block",
      reason: "Blocked: sudo",
    });
  });

  it("allows when nothing matches", () => {
    const s = section(
      [{ pattern: /^git status$/u, reason: "git status" }],
      [{ pattern: /\bsudo\b/u, reason: "sudo" }],
    );

    expect(evaluate(s, "echo hello")).toEqual({ action: "allow" });
  });

  it("mirrors realistic bash rules from permissions.json", () => {
    const perms = loadPermissions(CONFIG_PATH);

    expect(evaluate(perms.bash, "git status")).toEqual({ action: "allow" });
    expect(evaluate(perms.bash, "chmod 777 file.txt")).toEqual({
      action: "block",
      reason: "Blocked: chmod/chown 777",
    });
    expect(evaluate(perms.bash, "echo hello")).toEqual({ action: "allow" });
  });

  it("mirrors realistic write and edit path rules from permissions.json", () => {
    const perms = loadPermissions(CONFIG_PATH);

    expect(evaluate(perms.write, "/app/.env")).toEqual({
      action: "block",
      reason: "Blocked: .env file",
    });
    expect(evaluate(perms.write, "/app/.env.example")).toEqual({ action: "allow" });
    expect(evaluate(perms.edit, "/app/package-lock.json")).toEqual({
      action: "block",
      reason: "Blocked: lockfile",
    });
  });

  it("mirrors realistic read path rules from permissions.json", () => {
    const perms = loadPermissions(CONFIG_PATH);

    expect(evaluate(perms.read, "/app/.env")).toEqual({
      action: "block",
      reason: "Blocked: .env file",
    });
    expect(evaluate(perms.read, "/home/me/.ssh/id_rsa")).toEqual({
      action: "block",
      reason: "Blocked: .ssh directory",
    });
    expect(evaluate(perms.read, "/app/.env.example")).toEqual({ action: "allow" });
    expect(evaluate(perms.read, "/app/src/index.ts")).toEqual({ action: "allow" });
  });
});
