#!/usr/bin/env node
// A client hook for an agentic-system role that can write files: it blocks a file edit inside the knowledge root,
// because only knowledge-builder changes knowledge, through knowledge-create and knowledge-update. Installed on the
// role's own file, so the client's default agent is never limited by it (contracts/knowledge-catalog.md, guard).
// Input: the hook's JSON on stdin ({ cwd, tool_input: { file_path | notebook_path | path } }).
// Exit 2 blocks the call and shows the reason to the agent.
//
//   node knowledge-guard.mjs
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { createContext } from "../lib/context.mjs";

// The path with symlinks resolved, so a link in either path (macOS /var -> /private/var) cannot hide the knowledge
// root. A file the edit would create does not exist yet: its nearest existing folder is resolved instead.
function real(path) {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(real(parent), basename(path));
}

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path ?? input.tool_input?.path;
if (typeof target === "string" && target) {
  const base = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const inside = relative(real(createContext().knowledgeRoot), real(resolve(base, target)));
  if (inside !== ".." && !inside.startsWith(`..${sep}`) && !isAbsolute(inside)) {
    console.error("Blocked: only knowledge-builder changes knowledge, through knowledge-create and knowledge-update. Report the stale knowledge to the developer instead.");
    process.exit(2);
  }
}
