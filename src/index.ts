import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";

import {
  CONFIG_PATH,
  evaluate,
  loadPermissions,
  type Permissions,
} from "./permissions";

export default function (pi: ExtensionAPI): void {
  let perms: Permissions = loadPermissions();

  pi.on("session_start", (_e, ctx) => {
    const totalDenied =
      perms.bash.blacklist.length +
      perms.read.blacklist.length +
      perms.write.blacklist.length +
      perms.edit.blacklist.length;
    const totalAllowed =
      perms.bash.whitelist.length +
      perms.read.whitelist.length +
      perms.write.whitelist.length +
      perms.edit.whitelist.length;
    ctx.ui.notify(`pi-permission-mgr: loaded ${CONFIG_PATH}, ${totalDenied} blacklist rules, ${totalAllowed} whitelist rules`, "info");
  });

  pi.on("tool_call", async (event) => {
    let verdict;
    if (isToolCallEventType("bash", event)) {
      verdict = evaluate(perms.bash, event.input.command ?? "");
    } else if (isToolCallEventType("read", event)) {
      verdict = evaluate(perms.read, event.input.path ?? "");
    } else if (isToolCallEventType("write", event)) {
      verdict = evaluate(perms.write, event.input.path ?? "");
    } else if (isToolCallEventType("edit", event)) {
      verdict = evaluate(perms.edit, event.input.path ?? "");
    } else {
      return;
    }

    if (verdict.action === "block") {
      return { block: true, reason: verdict.reason };
    }
  });

  pi.registerCommand("perm-reload", {
    description: "Reload permissions.json without restarting pi",
    handler: async (_args, ctx) => {
      try {
        perms = loadPermissions();
        ctx.ui.notify("permissions reloaded", "info");
      } catch (err) {
        ctx.ui.notify(`reload failed: ${(err as Error).message}`, "error");
      }
    },
  });
}
