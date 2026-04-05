# AGENTS.md — multi-coding-agents-mcp

## Session startup — non-negotiable

The **FIRST** thing you do in every session, before reading any file or writing any code:

```
init_session({ project_id: "<your-project-id>", agent: "<your-agent-name>" })
```

Do not skip this. Do not read files first. Call `init_session()` first.

---

## Conflict resolution protocol

When calling `set_context()`:

- Always pass the `version` number you received from the `get_context()` response
- If you receive a `"version_conflict"` error:
  1. Call `get_context()` again to get the latest value and version
  2. Merge your intended changes with the current value if appropriate
  3. Retry `set_context()` with the new version number
- **Never retry `set_context()` with the same version after a conflict error**

---

## Handoff protocol

- Call `save_state()` when your context window reaches ~70% capacity
- Call `save_state()` when finishing any implementation phase
- Call `append_decision()` for any architectural choice made during the session
- Include `git_sha` in `save_state()` — run `git rev-parse HEAD` to get it

---

## Hard rules

- NEVER write to stdout — use `console.error()` only
- NEVER modify the database schema without updating `PROJECT_CONTEXT.md`
- NEVER drop or rename a table or column
- ALWAYS rebuild (`pnpm build`) after any `src/` change before testing
- ALWAYS use Drizzle ORM — no raw SQL in tool handlers
- ALWAYS archive old values in `context_history` before overwriting
- When adding a new tool: create `src/handlers/<group>/sqlite.ts` AND `src/handlers/<group>/pg.ts`, then register both in `src/handlers/index.ts`
