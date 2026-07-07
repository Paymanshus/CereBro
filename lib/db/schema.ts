import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  Claim,
  FieldDef,
  RubricSummary,
  RunStatus,
  SourceRef,
} from "@/lib/types";

/**
 * CereBro persistence — relational rows for things we query (compare/coverage),
 * JSONB for the flexible per-run shapes. Mirrors the data model in PLAN/SPEC.
 * Flattened `claims` + `field_scores` rows exist alongside the full `runs.result`
 * JSONB so cross-run comparison stays a cheap SQL query.
 */

export const categories = pgTable("categories", {
  id: text("id").primaryKey(), // "gpu", "model", …
  name: text("name").notNull(),
  canonicalFields: jsonb("canonical_fields").$type<FieldDef[]>().notNull(),
});

export const targets = pgTable("targets", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const sources = pgTable("sources", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  adapterType: text("adapter_type").notNull(), // web | hn | reddit
  groups: jsonb("groups").$type<string[]>().notNull(),
  isDefault: boolean("is_default").default(false),
});

export const biasProfiles = pgTable("bias_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  sourceIds: jsonb("source_ids").$type<string[]>().notNull(),
  ownerId: text("owner_id"), // null = shared/default; set when auth lands
});

export const favSites = pgTable("fav_sites", {
  id: uuid("id").primaryKey().defaultRandom(),
  url: text("url").notNull(),
  label: text("label"),
  ownerId: text("owner_id"),
});

export const runs = pgTable("runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  targetId: uuid("target_id")
    .notNull()
    .references(() => targets.id),
  status: text("status").$type<RunStatus>().notNull().default("queued"),
  biasSnapshot: jsonb("bias_snapshot").$type<{
    profile?: string;
    sourceIds: string[];
  }>(),
  fieldsRequested: jsonb("fields_requested").$type<FieldDef[]>(),
  result: jsonb("result").$type<unknown>(), // full-fidelity RunResult
  parentRunIds: jsonb("parent_run_ids").$type<string[]>(), // for merges
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const claims = pgTable("claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id, { onDelete: "cascade" }),
  field: text("field").notNull(),
  polarity: text("polarity").$type<Claim["polarity"]>().notNull(),
  canonicalText: text("canonical_text").notNull(),
  sourceCount: integer("source_count").notNull(),
  sourceRefs: jsonb("source_refs").$type<SourceRef[]>().notNull(),
  weightOverride: doublePrecision("weight_override"),
  excluded: boolean("excluded").default(false),
});

export const fieldScores = pgTable("field_scores", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: uuid("run_id")
    .notNull()
    .references(() => runs.id, { onDelete: "cascade" }),
  field: text("field").notNull(),
  label: text("label").notNull(),
  score: doublePrecision("score").notNull(),
  net: doublePrecision("net").notNull(),
  proWeight: doublePrecision("pro_weight").notNull(),
  conWeight: doublePrecision("con_weight").notNull(),
  sourceCount: integer("source_count").notNull(),
  confidence: doublePrecision("confidence").notNull(),
  canonical: boolean("canonical").notNull().default(false),
});

// Optional: persist the synthesized rubric distinctly so it's never confused
// with the counted scores (mirrors the UI's hard separation).
export const summaries = pgTable("summaries", {
  runId: uuid("run_id")
    .primaryKey()
    .references(() => runs.id, { onDelete: "cascade" }),
  payload: jsonb("payload").$type<RubricSummary>().notNull(),
});
