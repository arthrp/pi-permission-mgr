# pi-permission-mgr

A [pi](https://pi.dev/) extension that gates built-in **`bash`**, **`read`**, **`write`**, and **`edit`** tool calls using regex rules in **`permissions.json`** (whitelist + blacklist).

There are no runtime npm dependencies. Run **`npm install`** only if you want TypeScript tooling and typings for `@earendil-works/pi-coding-agent`.

## Install

1. Clone or copy this repo anywhere on your machine.
2. From the repo root, run:

   ```bash
   ./install.sh
   ```

   This copies the extension into **`~/.pi/agent/extensions/pi-permission-mgr/`** (including **`permissions.json`**).
3. Start a new pi session (or restart pi). You should see a startup notification listing loaded rules.

To reset rules to the repo defaults, edit **`src/permissions.json`** here and run **`./install.sh`** again.

## How rules work

For each guarded tool:

1. If any **whitelist** pattern matches → allow (skip blacklist).
2. Else if any **blacklist** pattern matches → tool call is **blocked**; the LLM sees a clear reason string.
3. Else → allow (default permissive).

Use the whitelist for narrow exemptions (e.g. allow `git status` even if you blacklist most `git` mutations).

After install, config lives at **`~/.pi/agent/extensions/pi-permission-mgr/permissions.json`**. It must be **strict JSON** (no comments, no trailing commas).

## Editing rules

Edit the installed **`permissions.json`** (or **`src/permissions.json`** in this repo before re-running **`./install.sh`**). In interactive mode, run **`/perm-reload`** to apply changes without restarting pi.

Patterns are ECMAScript regex strings; matching uses the `u` flag. Entries may be a plain string regex or `{ "pattern": "...", "reason": "..." }`.

## Uninstall

Remove the installed extension:

```bash
rm -rf ~/.pi/agent/extensions/pi-permission-mgr
```

Pi auto-discovers extensions from that directory, so no settings changes are required. Optionally delete this repo folder as well.

## Limitations

This is a **guardrail**, not a sandbox. Regex on the literal command/path cannot catch every obfuscation (`bash -c`, variables, wrappers, aliases). Prefer running pi in a VM or container for untrusted codegen.
