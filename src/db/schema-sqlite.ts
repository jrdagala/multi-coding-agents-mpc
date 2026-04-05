import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const projects = sqliteTable("projects", {
  project_id:  text("project_id").primaryKey(),
  name:        text("name").notNull(),
  description: text("description"),
  repo_path:   text("repo_path"),
  created_at:  text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const projectContext = sqliteTable("project_context", {
  project_id: text("project_id").notNull(),
  key:        text("key").notNull(),
  value:      text("value").notNull(),
  updated_by: text("updated_by"),
  updated_at: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
  version:    integer("version").default(1),
});

export const contextHistory = sqliteTable("context_history", {
  id:         integer("id").primaryKey({ autoIncrement: true }),
  project_id: text("project_id").notNull(),
  key:        text("key"),
  old_value:  text("old_value"),
  updated_by: text("updated_by"),
  changed_at: text("changed_at").default(sql`CURRENT_TIMESTAMP`),
});

export const handoffs = sqliteTable("handoffs", {
  task_id:    text("task_id").notNull(),
  project_id: text("project_id").notNull(),
  agent:      text("agent"),
  phase:      text("phase"),
  completed:  text("completed").default("[]"),
  pending:    text("pending").default("[]"),
  decisions:  text("decisions").default("[]"),
  files:      text("files").default("[]"),
  blockers:   text("blockers"),
  next_steps: text("next_steps"),
  git_sha:    text("git_sha"),
  updated_at: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});
