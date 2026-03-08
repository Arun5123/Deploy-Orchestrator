import { pgTable, text, serial, timestamp, jsonb, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const applications = pgTable("applications", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  repositoryUrl: text("repository_url"),
  status: text("status").notNull().default("idle"), 
  autoDeploy: boolean("auto_deploy").default(true),
  primaryBranch: text("primary_branch").default("main"),
  envVars: jsonb("env_vars").$type<Array<{ key: string, value: string }>>().default([]),
  lastRecoveryAt: timestamp("last_recovery_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const deployments = pgTable("deployments", {
  id: serial("id").primaryKey(),
  applicationId: integer("application_id").references(() => applications.id).notNull(),
  instructions: text("instructions").notNull(),
  status: text("status").notNull().default("queued"), // queued, parsing, building, deploying, success, failed
  techStack: text("tech_stack"),
  dockerfile: text("dockerfile"),
  pipelineConfig: text("pipeline_config"),
  targetEnvironment: text("target_environment"),
  logs: jsonb("logs").$type<Array<{ timestamp: string, level: string, message: string }>>().default([]),
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const metrics = pgTable("metrics", {
  id: serial("id").primaryKey(),
  applicationId: integer("application_id").references(() => applications.id).notNull(),
  cpuUsage: integer("cpu_usage").notNull(), 
  memoryUsage: integer("memory_usage").notNull(), 
  timestamp: timestamp("timestamp").defaultNow(),
});

export const insertApplicationSchema = createInsertSchema(applications).omit({ 
  id: true, 
  status: true, 
  createdAt: true 
});
export const insertDeploymentSchema = createInsertSchema(deployments).omit({ 
  id: true, 
  status: true,
  techStack: true,
  dockerfile: true,
  pipelineConfig: true,
  targetEnvironment: true,
  logs: true,
  createdAt: true, 
  completedAt: true 
});

export type Application = typeof applications.$inferSelect;
export type InsertApplication = z.infer<typeof insertApplicationSchema>;
export type Deployment = typeof deployments.$inferSelect;
export type InsertDeployment = z.infer<typeof insertDeploymentSchema>;
export type Metric = typeof metrics.$inferSelect;

export type CreateApplicationRequest = InsertApplication;
export type CreateDeploymentRequest = InsertDeployment;
export type UpdateDeploymentRequest = Partial<Deployment>;
export type DeploymentResponse = Deployment;
export type ApplicationResponse = Application;
export type MetricResponse = Metric;