import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".dev.vars"))
  writeFileSync(
    ".dev.vars",
    "FLOW_SETUP_KEY=" + randomBytes(32).toString("hex") + "\n",
    { mode: 0o600, flag: "wx" },
  );
if (process.stdout.isTTY)
  console.log(
    "Local setup key (keep private):",
    readFileSync(".dev.vars", "utf8").match(/^FLOW_SETUP_KEY=(.*)$/m)?.[1],
  );
