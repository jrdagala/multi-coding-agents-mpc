# GEMINI.md — multi-coding-agents-mcp

## Session startup — non-negotiable

The **FIRST** thing you do in every session, before reading any file or writing any code:

```
init_session({ project_id: "<your-project-id>", agent: "Antigravity" })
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

## Hard rules

- NEVER write to stdout — use `console.error()` only
- NEVER add new dependencies without human approval
- ALWAYS rebuild (`pnpm build`) after any `src/` change
- ALWAYS use Drizzle ORM — no raw SQL in tool handlers
- When adding a tool: create both `sqlite.ts` and `pg.ts` in the appropriate `src/handlers/<group>/` directory and register both in `src/handlers/index.ts`
