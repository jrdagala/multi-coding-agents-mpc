import { pgTable, varchar, integer, timestamp, jsonb, serial } from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  project_id:  varchar("project_id").primaryKey(),
  name:        varchar("name").notNull(),
  description: varchar("description"),
  repo_path:   varchar("repo_path"),
  created_at:  timestamp("created_at").defaultNow(),
});

export const projectContext = pgTable("project_context", {
  project_id: varchar("project_id").notNull(),
  key:        varchar("key").notNull(),
  value:      varchar("value").notNull(),
  updated_by: varchar("updated_by"),
  updated_at: timestamp("updated_at").defaultNow(),
  version:    integer("version").default(1),
});

export const contextHistory = pgTable("context_history", {
  id:         serial("id").primaryKey(),
  project_id: varchar("project_id").notNull(),
  key:        varchar("key"),
  old_value:  varchar("old_value"),
  updated_by: varchar("updated_by"),
  changed_at: timestamp("changed_at").defaultNow(),
});

export const handoffs = pgTable("handoffs", {
  task_id:    varchar("task_id").notNull(),
  project_id: varchar("project_id").notNull(),
  agent:      varchar("agent"),
  phase:      varchar("phase"),
  // PostgreSQL: use jsonb for native JSON array storage
  completed:  jsonb("completed").$type<string[]>().default([]),
  pending:    jsonb("pending").$type<string[]>().default([]),
  decisions:  jsonb("decisions").$type<string[]>().default([]),
  files:      jsonb("files").$type<string[]>().default([]),
  blockers:   varchar("blockers"),
  next_steps: varchar("next_steps"),
  git_sha:    varchar("git_sha"),
  updated_at: timestamp("updated_at").defaultNow(),
});
