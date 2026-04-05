# PROJECT_CONTEXT.md — multi-coding-agents-mcp
<!-- Single source of truth for all agents working on this MCP server. -->
<!-- Read this before touching any file. -->
<!-- Last updated: 2026-04-05 | Updated by: Antigravity (split-handlers-by-engine) -->

---

## What this project is

**Name:** multi-coding-agents-mcp
**Type:** MCP (Model Context Protocol) server — local stdio transport
**Purpose:** Persistent shared memory for multi-agent coding workflows. Stores project context and session handoff state across Antigravity, Codex, Claude Code, GitHub Copilot, and Gemini CLI so agents can resume each other's work without losing context.
**Status:** Active development
**Repo:** `./multi-coding-agents-mcp/` (lives inside the parent mono-project, or standalone)

---

## Tech stack

| Layer | Choice | Version | Notes |
|---|---|---|---|
| Language | TypeScript | 5.x | Strict mode — no `any` |
| Runtime | Node.js | 20+ | v24 tested and working |
| MCP SDK | `@modelcontextprotocol/sdk` | ^1.0.0 | Core protocol implementation |
| ORM | Drizzle ORM | ^0.30 | Engine-agnostic queries for SQLite + PostgreSQL |
| Database | SQLite or PostgreSQL | — | SQLite via `better-sqlite3` ^12; PostgreSQL via `pg` ^8 |
| Validation | Zod | ^3.x | All tool input schemas |
| Package manager | pnpm | 9.x | Never npm or yarn |
| Transport | stdio | — | JSON-RPC over stdin/stdout |
| Build | tsc | ^5.x | Compiles to `dist/` |

---

## Architecture

```
multi-coding-agents-mcp/
  src/
    index.ts              # Entry point — DB init, createHandlers(), transport. No tool logic here.
    utils.ts              # Shared helpers: safeJsonParse(), serialize()
    db/
      index.ts            # createDb() factory — selects SQLite or PostgreSQL from env
      schema-sqlite.ts    # Drizzle SQLite schema
      schema-pg.ts        # Drizzle PostgreSQL schema (jsonb for array columns)
    handlers/
      index.ts            # createHandlers(server, engine, db) — ONLY place engine is checked
      projects/
        sqlite.ts         # list_projects, register_project (SQLite)
        pg.ts             # list_projects, register_project (PostgreSQL)
      context/
        sqlite.ts         # get_context, set_context, append_decision (SQLite)
        pg.ts             # get_context, set_context, append_decision (PostgreSQL)
      handoffs/
        sqlite.ts         # save_state, load_state, list_tasks (SQLite)
        pg.ts             # save_state, load_state, list_tasks (PostgreSQL)
      session/
        sqlite.ts         # init_session (SQLite)
        pg.ts             # init_session (PostgreSQL)
  dist/               # Compiled JS output — gitignored, rebuilt with pnpm build
  agent-state.db      # SQLite database (if used) — COMMIT THIS, it is the persistent state
  package.json
  tsconfig.json
  AGENTS.md           # Agent startup rules (all agents)
  CLAUDE.md           # Claude-specific rules
  GEMINI.md           # Antigravity-specific rules
  .github/copilot-instructions.md
```

### How it works

The server runs as a child process launched by each agent's MCP client. Agents communicate via JSON-RPC messages over stdin/stdout. The server is stateless between calls — all state lives in the database (`agent-state.db` for SQLite, or a PostgreSQL instance). Multiple agents can connect to the same binary but each spawns its own process; SQLite's WAL mode and PostgreSQL's connection handling manage concurrent writes safely.

```
Agent (Antigravity / Codex / Claude Code / Copilot / Gemini CLI)
  └── MCP client
        └── spawns: node dist/index.js   (stdio transport)
              └── reads/writes: agent-state.db (SQLite) or PostgreSQL
```

### Database schema

**`projects`** — registry of all projects this server tracks
```sql
project_id   TEXT PRIMARY KEY
name         TEXT NOT NULL
description  TEXT
repo_path    TEXT
created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
```

**`project_context`** — key/value store for project knowledge (tech stack, conventions, decisions, ownership)
```sql
project_id   TEXT NOT NULL  -- FK → projects
key          TEXT NOT NULL  -- e.g. "tech_stack", "conventions", "decisions", "ownership"
value        TEXT NOT NULL  -- JSON-serialized
updated_by   TEXT           -- which agent or human last wrote this
updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP
version      INTEGER DEFAULT 1  -- auto-incremented on every write
PRIMARY KEY (project_id, key)
```

**`context_history`** — append-only audit log of every context change
```sql
id           INTEGER PRIMARY KEY AUTOINCREMENT
project_id   TEXT NOT NULL
key          TEXT
old_value    TEXT           -- the value before it was overwritten
updated_by   TEXT
changed_at   DATETIME DEFAULT CURRENT_TIMESTAMP
```

**`handoffs`** — agent session state, written before a session ends, read when resuming
```sql
task_id      TEXT NOT NULL  -- e.g. "auth-refactor-2026-04-05"
project_id   TEXT NOT NULL  -- FK → projects
agent        TEXT           -- which agent wrote this
phase        TEXT           -- e.g. "implementation", "testing", "review"
completed    TEXT           -- JSON array of completed steps
pending      TEXT           -- JSON array of remaining steps
decisions    TEXT           -- JSON array of decisions made this session
files        TEXT           -- JSON array of modified file paths
blockers     TEXT           -- free text: what is blocking
next_steps   TEXT           -- free text: exactly what to do next
git_sha      TEXT           -- output of git rev-parse HEAD at save time
updated_at   DATETIME DEFAULT CURRENT_TIMESTAMP
PRIMARY KEY (task_id, project_id)
```

---

## MCP tools — the public API

These are the tools exposed to agents. Every tool takes typed Zod-validated inputs.

### Session bootstrap

| Tool | Inputs | What it does |
|---|---|---|
| `init_session` | `project_id, agent` | **Call this first every session.** Returns full project context (with versions), last 10 open tasks, and embedded session instructions in one call |

### Project management

| Tool | Inputs | What it does |
|---|---|---|
| `list_projects` | _(none)_ | Returns all registered projects |
| `register_project` | `project_id, name, description?, repo_path?` | Adds or updates a project entry |

### Project context

| Tool | Inputs | What it does |
|---|---|---|
| `get_context` | `project_id, key?` | Returns one key, or all keys if `key` is omitted. Each row includes a `version` field — pass it back to `set_context` |
| `set_context` | `project_id, key, value, agent, expected_version?` | Writes a context key; archives old value to `context_history`. Pass `expected_version` to enable optimistic concurrency — returns `version_conflict` error if stale |
| `append_decision` | `project_id, decision, rationale, agent` | Pushes a new entry onto the `decisions` JSON array (last-write-wins, no version check) |

### Handoff / session state

| Tool | Inputs | What it does |
|---|---|---|
| `save_state` | `project_id, task_id, agent, phase, completed[], pending[], decisions[]?, files[]?, blockers?, next_steps?, git_sha?` | Upserts a handoff record (last-write-wins) |
| `load_state` | `project_id, task_id` | Returns the full handoff record for a task |
| `list_tasks` | `project_id` | Returns all handoff records for a project, newest first |

---

## Commands

```bash
# Install dependencies
pnpm install

# Build TypeScript to dist/
pnpm build

# Build and run (for local testing)
pnpm dev

# Test tools interactively (opens browser UI at localhost:5173)
npx @modelcontextprotocol/inspector node dist/index.js

# Register this server with Claude Code (run once per machine)
claude mcp add multi-coding-agents -- node /absolute/path/to/multi-coding-agents-mcp/dist/index.js

# Seed initial project data (run once after first build)
node seed.js
```

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DB_PATH` | `./agent-state.db` | Path to the SQLite database file (SQLite mode only) |
| `DATABASE_URL` | _(unset)_ | PostgreSQL connection string. If set and starts with `postgres`, activates PG mode. Example: `postgres://user:pass@host:5432/db` |

---

## Code conventions

### TypeScript
- Strict mode — no `any`, no `@ts-ignore`
- Named exports only
- ES modules (`import/export`) — module resolution: Node16
- All tool input schemas defined with Zod `z.object({...})`

### MCP-specific rules
- **NEVER write to stdout** — stdout is exclusively for JSON-RPC protocol messages. Use `console.error()` for all logging and debugging.
- **One tool, one responsibility** — keep tools focused. `save_state` saves, `load_state` loads. No tool does both.
- **Validate all inputs with Zod** — never trust raw agent input. Zod schemas are the contract.
- **Serialize everything to JSON** — store complex values as JSON strings (SQLite) or native `jsonb` (PostgreSQL). Always parse on read.
- **Use Drizzle ORM** for all queries — no raw SQL strings in tool handlers. Use `.onConflictDoUpdate()` for upserts.
- **Always archive before overwriting** — `set_context` must write the old value to `context_history` before replacing it.

### Error handling
- Wrap handler bodies in try/catch
- Return `{ content: [{ type: "text", text: "Error: ..." }] }` on failure — never throw unhandled rejections
- Log errors to stderr: `console.error("tool_name failed:", err)`

### Database
- All DB access goes through `createDb()` in `src/db/index.ts` — never instantiate `better-sqlite3` or `pg.Pool` directly in tool handlers
- SQLite driver is synchronous; `pg` is async — all tool handlers are `async` so both work with `await`
- If using SQLite, `agent-state.db` must be committed to git — it is the persistent state, not a build artifact
- PostgreSQL tables must be created via `drizzle-kit push` or equivalent migration before first use

---

## Hard rules — all agents must follow

```
NEVER write to stdout — use console.error() only
NEVER add new dependencies without human approval
NEVER modify the database schema without updating this document
NEVER drop or rename a table or column — add new ones instead (backward compat)
NEVER run the inspector (port 5173) on a production machine
ALWAYS rebuild (pnpm build) after any src/ change before testing
ALWAYS use Drizzle ORM — no raw SQL strings in tool handlers
ALWAYS archive old values in context_history before overwriting
```

---

## Agent ownership

| Area | Owner | Notes |
|---|---|---|
| `src/handlers/index.ts` — engine factory | Claude Code | Only place `engine` is checked — keep it that way |
| `src/handlers/<group>/sqlite.ts` — SQLite tools | Claude Code | One file per tool group, zero branching |
| `src/handlers/<group>/pg.ts` — PostgreSQL tools | Claude Code | Mirror of sqlite.ts for PG |
| `src/index.ts` — wiring only | Claude Code | DB init + `createHandlers()` call only |
| `src/db/` — schema and factory | Claude Code | Schema changes need human sign-off |
| `src/utils.ts` — shared helpers | Any agent | `safeJsonParse`, `serialize` |
| `agent-state.db` | All agents (read) | Written by server process only, never directly |
| `tsconfig.json`, `package.json` | Human only | Do not modify during tasks |

---

## Adding a new tool — checklist

When any agent is asked to add a new MCP tool:

1. Decide which group it belongs to: `projects`, `context`, `handoffs`, `session`, or create a new group
2. Create `src/handlers/<group>/sqlite.ts` — implement the tool using `SqliteDb` and `sqliteSchema` only
3. Create `src/handlers/<group>/pg.ts` — implement the same tool using `PgDb` and `pgSchema` only
4. Register both in `src/handlers/index.ts` inside the appropriate `if (engine === "postgres")` / `else` branch
5. Handler must: use Zod-validated inputs, use Drizzle ORM (no raw SQL), return `{ content: [{ type: "text", text: ... }] }`
6. If the tool writes data and could conflict, archive the old value first and implement version checking
7. Run `pnpm build` — fix all TypeScript errors before testing
8. Test with the MCP Inspector: `npx @modelcontextprotocol/inspector node dist/index.js`
9. Update the MCP tools table in this document
10. Commit with message: `feat: add [tool_name] tool`

---

## Connecting agents to this server

Add this config block to each agent's MCP settings. Use the absolute path.

**Claude Code** (run once in terminal):
```bash
claude mcp add multi-coding-agents -- node /absolute/path/to/dist/index.js
```

**Antigravity / Gemini CLI** (`~/.gemini/mcp.json`):
```json
{
  "mcpServers": {
    "multi-coding-agents": {
      "command": "node",
      "args": ["/absolute/path/to/multi-coding-agents-mcp/dist/index.js"]
    }
  }
}
```

**GitHub Copilot** (`.vscode/mcp.json` in repo root):
```json
{
  "servers": {
    "multi-coding-agents": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/multi-coding-agents-mcp/dist/index.js"]
    }
  }
}
```

**Codex** (`~/.openai/mcp.json`):
```json
{
  "mcpServers": {
    "multi-coding-agents": {
      "command": "node",
      "args": ["/absolute/path/to/multi-coding-agents-mcp/dist/index.js"]
    }
  }
}
```

After connecting, verify with the MCP Inspector or by asking the agent to call `list_projects()`.

---

## Session startup protocol for agents working on this server

```
1. init_session({ project_id: "multi-coding-agents-mcp", agent: "<your-name>" })
   — loads project context, open tasks, and session rules in one call

2. load_state({ project_id: "multi-coding-agents-mcp", task_id: "<id>" })
   — only if resuming a specific previous task (id from open_tasks in init_session)

3. git log --oneline -5
   — see what was last committed before writing any code
```

---

## Architectural decisions

| Date | Decision | Rationale | Made by |
|---|---|---|---|
| 2026-04-05 | SQLite or PostgreSQL | SQLite offers zero infra/commitable DB file; PostgreSQL supports complex/scaled use cases | Human |
| 2026-04-05 | Drizzle ORM for both engines | Single schema definition, engine-aware queries, no raw SQL forks. Engine selected via `DATABASE_URL` env var | Human + Antigravity |
| 2026-04-05 | `init_session` as forcing function | Bundles context + tasks + instructions into one call; agents receive protocol in response, not just docs | Human |
| 2026-04-05 | Optimistic concurrency on `set_context` only | Replacement ops can silently destroy structural changes; additive ops (`append_decision`, `save_state`) are last-write-wins | Human |
| 2026-04-05 | stdio transport (not HTTP) | Agents spawn the server as a subprocess; simpler, no port management | Human |
| 2026-04-05 | Always archive before overwrite | Full audit trail with zero extra effort; `context_history` is append-only | Human |
| 2026-04-05 | `project_id` as primary discriminator | One server, one DB, many projects — isolation by column not by schema | Human |
| 2026-04-05 | Commit `agent-state.db` to git (SQLite mode) | The DB is persistent state, not a build artifact; must survive machine changes | Human |
| 2026-04-05 | Handlers split into `src/handlers/<group>/` | Extracted tool groups from monolithic `src/index.ts` into focused modules; `index.ts` reduced to wiring only | Human + Antigravity |
| 2026-04-05 | Per-engine handler files (`sqlite.ts` / `pg.ts`) | Eliminates `if/else` branching inside tool handlers; each file uses a single exact db type with no casts | Human + Antigravity |
| 2026-04-05 | `if postgres else sqlite` in factory | PostgreSQL is the explicit check; SQLite is the default fallback — matches the zero-config default behaviour | Human |

---

## Known issues and watch-outs

- **Absolute paths required** — every agent config needs the absolute path to `dist/index.js`. Relative paths fail silently. Use `pwd` to confirm.
- **Rebuild after every `src/` change** — the running binary is `dist/index.js`. Edits to `src/index.ts` have no effect until `pnpm build` is run.
- **stdout is sacred** — any `console.log()` in the server will corrupt the JSON-RPC stream and break all agent connections. Always use `console.error()`.
- **Database concurrency** — if multiple agent processes write simultaneously, SQLite WAL mode handles it, but avoid long-running write transactions. PostgreSQL natively handles concurrent connections.
- **MCP Inspector port 5173** — the inspector starts a local web server. Do not use on shared or production machines.

---
<!-- End of PROJECT_CONTEXT.md — multi-coding-agents-mcp -->
<!-- Agents: use set_context() and append_decision() via MCP to update knowledge. -->
<!-- Do not add free-form notes below this line. -->
