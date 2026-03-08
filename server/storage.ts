import { db } from "./db";
import {
  applications,
  deployments,
  metrics,
  type Application,
  type InsertApplication,
  type Deployment,
  type InsertDeployment,
  type Metric,
} from "@shared/schema";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  getApplications(): Promise<Application[]>;
  getApplication(id: number): Promise<Application | undefined>;
  createApplication(app: InsertApplication): Promise<Application>;
  updateApplication(id: number, updates: Partial<Application>): Promise<Application>;
  deleteApplication(id: number): Promise<void>;
  
  getDeployments(appId: number): Promise<Deployment[]>;
  getDeployment(id: number): Promise<Deployment | undefined>;
  createDeployment(deployment: InsertDeployment): Promise<Deployment>;
  updateDeployment(id: number, updates: Partial<Deployment>): Promise<Deployment>;
  
  getMetrics(appId: number): Promise<Metric[]>;
  createMetric(appId: number, cpuUsage: number, memoryUsage: number): Promise<Metric>;
}

export class DatabaseStorage implements IStorage {
  async getApplications(): Promise<Application[]> {
    return await db.select().from(applications);
  }

  async getApplication(id: number): Promise<Application | undefined> {
    const [app] = await db.select().from(applications).where(eq(applications.id, id));
    return app;
  }

  async createApplication(app: InsertApplication): Promise<Application> {
    const [newApp] = await db.insert(applications).values({
      ...app,
      envVars: Array.isArray(app.envVars)
        ? app.envVars as Array<{ key: string; value: string }>
        : [],
    }).returning();
    return newApp;
  }

  async updateApplication(id: number, updates: Partial<Application>): Promise<Application> {
    const [updated] = await db.update(applications)
      .set(updates)
      .where(eq(applications.id, id))
      .returning();
    return updated;
  }

  async deleteApplication(id: number): Promise<void> {
    await db.delete(metrics).where(eq(metrics.applicationId, id));
    await db.delete(deployments).where(eq(deployments.applicationId, id));
    await db.delete(applications).where(eq(applications.id, id));
  }

  async getDeployments(appId: number): Promise<Deployment[]> {
    return await db.select().from(deployments)
      .where(eq(deployments.applicationId, appId))
      .orderBy(desc(deployments.createdAt));
  }

  async getDeployment(id: number): Promise<Deployment | undefined> {
    const [deployment] = await db.select().from(deployments).where(eq(deployments.id, id));
    return deployment;
  }

  async createDeployment(deployment: InsertDeployment): Promise<Deployment> {
    const [newDep] = await db.insert(deployments).values({
      ...deployment,
      logs: [{ timestamp: new Date().toISOString(), level: 'info', message: 'Deployment initialized' }]
    }).returning();
    return newDep;
  }

  async updateDeployment(id: number, updates: Partial<Deployment>): Promise<Deployment> {
    const [updated] = await db.update(deployments)
      .set(updates)
      .where(eq(deployments.id, id))
      .returning();
    return updated;
  }

  async getMetrics(appId: number): Promise<Metric[]> {
    return await db.select().from(metrics)
      .where(eq(metrics.applicationId, appId))
      .orderBy(desc(metrics.timestamp))
      .limit(20);
  }

  async createMetric(appId: number, cpuUsage: number, memoryUsage: number): Promise<Metric> {
    const [metric] = await db.insert(metrics).values({ applicationId: appId, cpuUsage, memoryUsage }).returning();
    return metric;
  }
}

export const storage = new DatabaseStorage();
