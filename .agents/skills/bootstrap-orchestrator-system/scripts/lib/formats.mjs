// Client-specific file formats: role files (native agents and subagents) and permission settings.
// Profiles in registry/clients.json name the format; every format the profiles use is implemented here.
import { InstallError, tomlMultiline, tomlString, yamlFrontmatter } from "./util.mjs";

const has = (role, op) => role.operations.includes(op);
const cleanRoot = (root) => root.replace(/^\.\//, "").replace(/\/+$/, "");

// Whether this client's role files keep a role out of the knowledge folder (contracts/knowledge-catalog.md, guard):
// OpenCode through the agent's permission, Claude Code through the knowledge-guard hook of the agent file or of the
// role skill. An OpenCode role started as a skill has no agent file, so only its delegates carry the guard.
export const deniesKnowledgeEdits = (env) => ["opencode", "claude"].includes(env.profile.agents.format);
export const guardsRoleSkills = (env) => env.profile.agents.format === "claude";

// OpenCode expresses tool access as permissions; every key a role does not need is denied.
function opencodePermission(role, runtimeCommand, delegates, runtimeTokens, knowledgeRoot) {
  const allow = (cond) => (cond ? "allow" : "deny");
  const permission = {
    read: allow(has(role, "read")),
    grep: allow(has(role, "search")),
    glob: allow(has(role, "search")),
    list: allow(has(role, "search")),
    // Agent rules take precedence over the global config and the last matching rule wins, so the deny goes here, last.
    edit: has(role, "write") ? { "*": "allow", [`${cleanRoot(knowledgeRoot)}/**`]: "deny" } : "deny",
    bash: has(role, "terminal") ? "allow" : has(role, "runtime") ? { "*": "deny", ...Object.fromEntries(runtimeTokens.map((token) => [`${runtimeCommand} ${token} *`, "allow"])) } : "deny",
    question: allow(has(role, "question")),
    task: delegates.length ? { "*": "deny", ...Object.fromEntries(delegates.map((d) => [d, "allow"])) } : "deny",
  };
  return permission;
}

// The agent's own hooks, so they bind the role and never the client's default agent: a runtime-only role's shell is
// limited to its runtime commands, and a role that writes files is kept out of the knowledge folder.
export function claudeRoleHooks(role, runtimeRoot, { shell = true } = {}) {
  const entries = [];
  const entry = (matcher, command) => entries.push(`    - matcher: ${JSON.stringify(matcher)}`, "      hooks:", "        - type: command", `          command: ${JSON.stringify(command)}`);
  if (shell && isRuntimeOnly(role)) entry("Bash", `node "$CLAUDE_PROJECT_DIR/${runtimeRoot}/bin/role-guard.mjs" ${role.name}`);
  if (has(role, "write")) entry("Edit|Write|NotebookEdit", `node "$CLAUDE_PROJECT_DIR/${runtimeRoot}/bin/knowledge-guard.mjs"`);
  return entries.length ? ["hooks:", "  PreToolUse:", ...entries].join("\n") : null;
}

export const isRuntimeOnly = (role) => has(role, "runtime") && !has(role, "terminal");

export function agentFile(env, spec) {
  const { role, name, description, body, tools, delegates, isDelegate, runtimeCommand, runtimeRoot, runtimeTokens, knowledgeRoot } = spec;
  const dir = env.profile.agents.dir;
  switch (env.profile.agents.format) {
    case "claude":
      return { path: `${dir}/${name}.md`, content: withHook(yamlFrontmatter({ name, description, tools: tools.length ? tools.join(", ") : undefined }), claudeRoleHooks(role, runtimeRoot)) + body };
    case "copilot":
      return {
        path: `${dir}/${name}.agent.md`,
        content:
          yamlFrontmatter({
            name,
            description,
            tools,
            "user-invocable": isDelegate ? false : undefined,
            // No `agents` allowlist: it would also shut out the default subagent the general-purpose delegate uses.
          }) + body,
      };
    case "opencode":
      return {
        path: `${dir}/${name}.md`,
        content:
          yamlFrontmatter({
            description,
            mode: isDelegate ? "subagent" : "primary",
            hidden: isDelegate ? true : undefined,
            permission: opencodePermission(role, runtimeCommand, delegates, runtimeTokens, knowledgeRoot),
          }) + body,
      };
    case "cursor": {
      const readonly = !has(role, "write") && !has(role, "terminal") && !has(role, "runtime");
      return { path: `${dir}/${name}.md`, content: yamlFrontmatter({ name, description, readonly: readonly || undefined }) + body };
    }
    case "codex": {
      const lines = [`name = ${tomlString(name)}`, `description = ${tomlString(description)}`, `developer_instructions = ${tomlMultiline(body)}`];
      if (!has(role, "terminal") && !has(role, "runtime")) lines.push("", "[features]", "shell_tool = false");
      return { path: `${dir}/${name}.toml`, content: `${lines.join("\n")}\n` };
    }
    default:
      throw new InstallError(`client format '${env.profile.agents.format}' is not implemented`);
  }
}

export const withHook = (frontmatter, hook) => (hook ? frontmatter.replace(/---\n$/, `${hook}\n---\n`) : frontmatter);

// Whether the format can restrict a role's tools at runtime; otherwise the role's limits are instruction-only.
export const enforcesTools = (env) => ["claude", "copilot", "opencode"].includes(env.profile.agents.format);

// The settings that let the roles run the runtime command and reach locations outside the repository.
// Returns null when the client has no project permission file (approve on first use; recorded by Bootstrap).
// `knowledgeGuard` "repository" also denies knowledge edits project-wide, which limits the client's default agent too;
// "roles" (the default) leaves that to the role files.
export function permissionOutput(env, runtimeCommand, outsidePaths, knowledgeRoot, knowledgeGuard = "roles") {
  const repositoryDeny = knowledgeGuard === "repository";
  const { format, file } = env.profile.permissions;
  const prune = (object) => JSON.parse(JSON.stringify(object));
  switch (format) {
    case "claude-settings":
      return {
        mode: "json-merge",
        path: file,
        add: prune({ permissions: { allow: [`Bash(${runtimeCommand} *)`], deny: repositoryDeny ? [`Edit(/${cleanRoot(knowledgeRoot)}/**)`] : undefined, additionalDirectories: outsidePaths.length ? outsidePaths : undefined } }),
      };
    case "vscode-settings":
      return { mode: "json-merge", path: file, add: { "chat.tools.terminal.autoApprove": { [runtimeCommand]: true } } };
    case "opencode-json":
      return {
        mode: "json-merge",
        path: file,
        add: prune({
          permission: {
            bash: { [`${runtimeCommand} *`]: "allow" },
            edit: repositoryDeny ? { [`${cleanRoot(knowledgeRoot)}/**`]: "deny" } : undefined,
            external_directory: outsidePaths.length ? Object.fromEntries(outsidePaths.map((p) => [`${p}/**`, "allow"])) : undefined,
          },
        }),
      };
    case "codex-toml":
      if (!outsidePaths.length) return null;
      return {
        mode: "block",
        syntax: "hash",
        path: file,
        content: `[sandbox_workspace_write]\nwritable_roots = [${outsidePaths.map(tomlString).join(", ")}]\n`,
        // A second [sandbox_workspace_write] table outside the managed block would make the file invalid.
        conflictsWith: /^\[sandbox_workspace_write\]/m,
      };
    case null:
    case undefined:
      return null;
    default:
      throw new InstallError(`permission format '${format}' is not implemented`);
  }
}
