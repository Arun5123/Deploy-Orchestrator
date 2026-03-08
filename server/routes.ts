import type { Express, Response } from "express";
import type { Server } from "http";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { mkdir, rm, writeFile } from "fs/promises";
import { createRequire } from "module";
import os from "os";
import path from "path";
import { storage } from "./storage";
import { api } from "@shared/routes";
import type { Deployment } from "@shared/schema";
import { z } from "zod";

const getEnv = (key: string, defaultValue?: string): string => {
  const value = process.env[key];
  if (!value && !defaultValue) {
    console.warn(`[Config] Missing environment variable: ${key}`);
    return defaultValue || "";
  }
  return value || defaultValue || "";
};

const METRICS_GENERATION_INTERVAL = parseInt(getEnv("METRICS_GENERATION_INTERVAL", "5000"), 10);
const SPIKE_CHANCE = parseFloat(getEnv("SPIKE_CHANCE", "0.05"));
const SPIKE_CPU_VALUE = parseInt(getEnv("SPIKE_CPU_VALUE", "100"), 10);
const SPIKE_MEMORY_VALUE = parseInt(getEnv("SPIKE_MEMORY_VALUE", "800"), 10);
const NORMAL_CPU_MIN = parseInt(getEnv("NORMAL_CPU_MIN", "10"), 10);
const NORMAL_CPU_MAX = parseInt(getEnv("NORMAL_CPU_MAX", "40"), 10);
const NORMAL_MEMORY_MIN = parseInt(getEnv("NORMAL_MEMORY_MIN", "200"), 10);
const NORMAL_MEMORY_MAX = parseInt(getEnv("NORMAL_MEMORY_MAX", "700"), 10);
const ALERT_CPU_THRESHOLD = parseInt(getEnv("ALERT_CPU_THRESHOLD", "85"), 10);
const ALERT_MEMORY_THRESHOLD = parseInt(getEnv("ALERT_MEMORY_THRESHOLD", "700"), 10);
const DEPLOYMENT_STEP_DELAY = parseInt(getEnv("DEPLOYMENT_STEP_DELAY", "3000"), 10);
const AUTO_RECOVERY_CPU_THRESHOLD = parseInt(getEnv("AUTO_RECOVERY_CPU_THRESHOLD", "95"), 10);
const AUTO_RECOVERY_MEMORY_THRESHOLD = parseInt(getEnv("AUTO_RECOVERY_MEMORY_THRESHOLD", "750"), 10);
const EMAIL_ALERTS_ENABLED = getEnv("EMAIL_ALERTS_ENABLED", "true") === "true";

const DEPLOYMENT_EXECUTION_MODE = getEnv("DEPLOYMENT_EXECUTION_MODE", "real"); //set mock to revert to simulated behavior. (2s delay)
const DEPLOYMENT_WORKDIR_ROOT = getEnv(
  "DEPLOYMENT_WORKDIR_ROOT",
  path.join(os.tmpdir(), "novaops-deployments"),
);
const CONTAINER_REGISTRY = getEnv("CONTAINER_REGISTRY", "");
const CONTAINER_REGISTRY_REPO_PREFIX = getEnv("CONTAINER_REGISTRY_REPO_PREFIX", "");
const CONTAINER_REGISTRY_USERNAME = getEnv("CONTAINER_REGISTRY_USERNAME", "");
const CONTAINER_REGISTRY_PASSWORD = getEnv("CONTAINER_REGISTRY_PASSWORD", "");
const K8S_NAMESPACE = getEnv("K8S_NAMESPACE", "default");
const K8S_CLUSTER_NAME = getEnv("K8S_CLUSTER_NAME", "cluster");
const K8S_DEPLOYMENT_REPLICAS = parseInt(getEnv("K8S_DEPLOYMENT_REPLICAS", "1"), 10);
const K8S_SERVICE_TYPE = getEnv("K8S_SERVICE_TYPE", "ClusterIP");
const DEPLOYMENT_ROLLOUT_TIMEOUT_SECONDS = parseInt(getEnv("DEPLOYMENT_ROLLOUT_TIMEOUT_SECONDS", "300"), 10);

const deploymentStreams = new Map<number, Set<Response>>();
const deploymentProcesses = new Map<number, ChildProcessWithoutNullStreams>();
const cancelledDeployments = new Set<number>();
const require = createRequire(import.meta.url);

let emailTransporter: any = null;

class DeploymentCancelledError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeploymentCancelledError";
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

function sanitizeK8sName(value: string) {
  const base = slugify(value) || "app";
  return base.replace(/^-+|-+$/g, "").slice(0, 50) || "app";
}

function emitDeploymentEvent(deploymentId: number, event: string, payload: unknown) {
  const clients = deploymentStreams.get(deploymentId);
  if (!clients || clients.size === 0) return;

  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  clients.forEach((client) => client.write(data));
}

function registerDeploymentStream(deploymentId: number, res: Response) {
  if (!deploymentStreams.has(deploymentId)) {
    deploymentStreams.set(deploymentId, new Set());
  }
  deploymentStreams.get(deploymentId)!.add(res);
}

function unregisterDeploymentStream(deploymentId: number, res: Response) {
  const clients = deploymentStreams.get(deploymentId);
  if (!clients) return;

  clients.delete(res);
  if (clients.size === 0) {
    deploymentStreams.delete(deploymentId);
  }
}

function normalizeOutputLines(output: string) {
  return output
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
}

function detectStackFromInstructions(instructions: string) {
  const lowered = instructions.toLowerCase();

  const stackPatterns = [
    {
      regex: /python|flask|django|pip|requirements\.txt/,
      stack: "Python",
      containerPort: 8000,
      dockerfile:
        'FROM python:3.11-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install -r requirements.txt\nCOPY . .\nEXPOSE 8000\nCMD ["python", "app.py"]',
    },
    {
      regex: /go|golang|gin|echo|go\.mod/,
      stack: "Go",
      containerPort: 8080,
      dockerfile:
        'FROM golang:1.21-alpine\nWORKDIR /app\nCOPY go.mod go.sum ./\nRUN go mod download\nCOPY . .\nRUN go build -o main .\nEXPOSE 8080\nCMD ["./main"]',
    },
    {
      regex: /flutter|dart|pubspec\.ya?ml/,
      stack: "Flutter Web",
      containerPort: 80,
      dockerfile:
        'FROM ghcr.io/cirruslabs/flutter:3.24.0 as build\nWORKDIR /app\nCOPY pubspec.* ./\nRUN flutter pub get\nCOPY . .\nRUN flutter config --enable-web\nRUN flutter build web --release\n\nFROM nginx:alpine\nCOPY --from=build /app/build/web /usr/share/nginx/html\nEXPOSE 80\nCMD ["nginx", "-g", "daemon off;"]',
    },
    {
      regex: /static|html|react|vue|vite|next|dist/,
      stack: "Static/Frontend",
      containerPort: 80,
      dockerfile:
        'FROM node:20-alpine as build\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nRUN npm run build\n\nFROM nginx:alpine\nCOPY --from=build /app/dist /usr/share/nginx/html\nEXPOSE 80\nCMD ["nginx", "-g", "daemon off;"]',
    },
    {
      regex: /ruby|rails|bundle|gemfile/,
      stack: "Ruby on Rails",
      containerPort: 3000,
      dockerfile:
        'FROM ruby:3.2\nRUN apt-get update -qq && apt-get install -y nodejs\nWORKDIR /app\nCOPY Gemfile Gemfile.lock ./\nRUN bundle install\nCOPY . .\nEXPOSE 3000\nCMD ["rails", "server", "-b", "0.0.0.0"]',
    },
  ];

  for (const pattern of stackPatterns) {
    if (pattern.regex.test(lowered)) {
      return pattern;
    }
  }

  return {
    stack: "Node.js",
    containerPort: 3000,
    dockerfile:
      'FROM node:20-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install --omit=dev\nCOPY . .\nEXPOSE 3000\nCMD ["npm", "start"]',
  };
}

function generatePipelineConfig(imageTag: string, deploymentName: string) {
  return [
    "stages:",
    "  - build",
    "  - push",
    "  - deploy",
    "",
    "build_image:",
    "  stage: build",
    `  script: docker build -t ${imageTag} .`,
    "",
    "push_image:",
    "  stage: push",
    `  script: docker push ${imageTag}`,
    "",
    "deploy_k8s:",
    "  stage: deploy",
    `  script: kubectl rollout status deployment/${deploymentName} -n ${K8S_NAMESPACE}`,
  ].join("\n");
}

function buildImageTag(appName: string, deploymentId: number) {
  if (!CONTAINER_REGISTRY) {
    throw new Error("CONTAINER_REGISTRY is not configured");
  }

  const normalizedRegistry = CONTAINER_REGISTRY.toLowerCase();
  const appSlug = sanitizeK8sName(appName);
  const suffix = `dep-${deploymentId}-${Date.now()}`;
  const prefix = CONTAINER_REGISTRY_REPO_PREFIX
    ? `${CONTAINER_REGISTRY_REPO_PREFIX.replace(/^\/+|\/+$/g, "").toLowerCase()}/`
    : "";

  return `${normalizedRegistry}/${prefix}${appSlug}:${suffix}`;
}

function renderKubernetesManifest(params: {
  appName: string;
  imageTag: string;
  containerPort: number;
  envVars: Array<{ key: string; value: string }>;
}) {
  const deploymentName = sanitizeK8sName(`${params.appName}-deployment`);
  const serviceName = sanitizeK8sName(`${params.appName}-svc`);

  const envSection = params.envVars
    .filter((entry) => entry.key)
    .map((entry) => `        - name: ${entry.key}\n          value: "${(entry.value || "").replace(/"/g, '\\"')}"`)
    .join("\n");

  return [
    "apiVersion: apps/v1",
    "kind: Deployment",
    "metadata:",
    `  name: ${deploymentName}`,
    `  namespace: ${K8S_NAMESPACE}`,
    "spec:",
    `  replicas: ${K8S_DEPLOYMENT_REPLICAS}`,
    "  selector:",
    "    matchLabels:",
    `      app: ${serviceName}`,
    "  template:",
    "    metadata:",
    "      labels:",
    `        app: ${serviceName}`,
    "    spec:",
    "      containers:",
    "      - name: app",
    `        image: ${params.imageTag}`,
    "        imagePullPolicy: Always",
    "        ports:",
    `        - containerPort: ${params.containerPort}`,
    ...(envSection ? ["        env:", envSection] : []),
    "---",
    "apiVersion: v1",
    "kind: Service",
    "metadata:",
    `  name: ${serviceName}`,
    `  namespace: ${K8S_NAMESPACE}`,
    "spec:",
    `  type: ${K8S_SERVICE_TYPE}`,
    "  selector:",
    `    app: ${serviceName}`,
    "  ports:",
    "  - protocol: TCP",
    "    port: 80",
    `    targetPort: ${params.containerPort}`,
  ].join("\n");
}

async function updateDeploymentAndBroadcast(id: number, updates: Partial<Deployment>) {
  const updated = await storage.updateDeployment(id, updates);
  emitDeploymentEvent(id, "deployment.update", updated);
  return updated;
}

async function appendDeploymentLogs(
  deploymentId: number,
  entries: Array<{ level: string; message: string }>,
  updates?: Partial<Deployment>,
) {
  const deployment = await storage.getDeployment(deploymentId);
  if (!deployment) {
    throw new Error(`Deployment ${deploymentId} not found`);
  }

  const logEntries = entries.map((entry) => ({
    timestamp: new Date().toISOString(),
    level: entry.level,
    message: entry.message,
  }));

  const mergedLogs = [...(deployment.logs || []), ...logEntries] as Deployment["logs"];
  return updateDeploymentAndBroadcast(deploymentId, {
    ...updates,
    logs: mergedLogs,
  });
}

function ensureNotCancelled(deploymentId: number) {
  if (cancelledDeployments.has(deploymentId)) {
    throw new DeploymentCancelledError("Deployment cancelled by user.");
  }
}

function terminateDeploymentProcess(deploymentId: number) {
  const child = deploymentProcesses.get(deploymentId);
  if (!child) return;
  child.kill("SIGTERM");
  deploymentProcesses.delete(deploymentId);
}

async function runCommand(params: {
  deploymentId: number;
  command: string;
  args: string[];
  cwd?: string;
  stdin?: string;
  env?: NodeJS.ProcessEnv;
}) {
  const { deploymentId, command, args, cwd, stdin, env } = params;

  ensureNotCancelled(deploymentId);
  await appendDeploymentLogs(deploymentId, [
    { level: "system", message: `$ ${command} ${args.join(" ")}` },
  ]);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: env ? { ...process.env, ...env } : process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    deploymentProcesses.set(deploymentId, child);

    let stdoutBuffer = "";
    let stderrBuffer = "";

    child.stdout.on("data", async (chunk: Buffer) => {
      stdoutBuffer += chunk.toString("utf8");
      const lines = normalizeOutputLines(stdoutBuffer);
      const endsWithNewline = stdoutBuffer.endsWith("\n");
      stdoutBuffer = endsWithNewline ? "" : stdoutBuffer.split(/\r?\n/).pop() || "";

      if (lines.length > 0) {
        await appendDeploymentLogs(
          deploymentId,
          lines.map((line) => ({ level: "info", message: line })),
        );
      }
    });

    child.stderr.on("data", async (chunk: Buffer) => {
      stderrBuffer += chunk.toString("utf8");
      const lines = normalizeOutputLines(stderrBuffer);
      const endsWithNewline = stderrBuffer.endsWith("\n");
      stderrBuffer = endsWithNewline ? "" : stderrBuffer.split(/\r?\n/).pop() || "";

      if (lines.length > 0) {
        await appendDeploymentLogs(
          deploymentId,
          lines.map((line) => ({ level: "warn", message: line })),
        );
      }
    });

    child.on("error", (error) => {
      deploymentProcesses.delete(deploymentId);
      reject(error);
    });

    child.on("close", async (code) => {
      deploymentProcesses.delete(deploymentId);

      if (stdoutBuffer.trim()) {
        await appendDeploymentLogs(deploymentId, [{ level: "info", message: stdoutBuffer.trim() }]);
      }
      if (stderrBuffer.trim()) {
        await appendDeploymentLogs(deploymentId, [{ level: "warn", message: stderrBuffer.trim() }]);
      }

      if (cancelledDeployments.has(deploymentId)) {
        reject(new DeploymentCancelledError("Deployment cancelled by user."));
        return;
      }

      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${command} exited with code ${code}`));
    });

    if (stdin) {
      child.stdin.write(stdin);
      child.stdin.end();
    }
  });

  ensureNotCancelled(deploymentId);
}

async function isCommandAvailable(command: string) {
  return new Promise<boolean>((resolve) => {
    const checker = spawn("sh", ["-lc", `command -v ${command}`], {
      stdio: "ignore",
    });
    checker.on("error", () => resolve(false));
    checker.on("close", (code) => resolve(code === 0));
  });
}

async function isDockerBuildxAvailable() {
  return new Promise<boolean>((resolve) => {
    const checker = spawn("docker", ["buildx", "version"], {
      stdio: "ignore",
    });
    checker.on("error", () => resolve(false));
    checker.on("close", (code) => resolve(code === 0));
  });
}

async function validateRealDeploymentPrerequisites(deploymentId: number) {
  const requiredCommands = ["git", "docker", "kubectl"];
  const missing: string[] = [];

  for (const cmd of requiredCommands) {
    const present = await isCommandAvailable(cmd);
    if (!present) missing.push(cmd);
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required CLI tool(s): ${missing.join(", ")}. Install them and ensure they are in PATH before deploying.`,
    );
  }

  const buildxAvailable = await isDockerBuildxAvailable();
  if (!buildxAvailable) {
    throw new Error(
      "Docker buildx is required when BuildKit is enabled. Install/enable buildx in Docker Desktop and retry.",
    );
  }

  await appendDeploymentLogs(deploymentId, [
    { level: "info", message: "Deployment preflight passed: git, docker, and kubectl are available." },
  ]);
}

async function initializeEmailTransporter() {
  if (!EMAIL_ALERTS_ENABLED) return;

  try {
    const nodemailer = require("nodemailer");
    const smtpHost = getEnv("SMTP_HOST");
    const smtpPort = parseInt(getEnv("SMTP_PORT", "587"), 10);
    const smtpUser = getEnv("SMTP_USER");
    const smtpPass = getEnv("SMTP_PASSWORD");
    const smtpSecure = getEnv("SMTP_SECURE", "false") === "true";

    if (smtpHost && smtpUser && smtpPass) {
      emailTransporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      console.log(`[Email-Service] SMTP configured: ${smtpHost}:${smtpPort}`);
    } else {
      console.warn("[Email-Service] EMAIL_ALERTS_ENABLED but SMTP credentials missing. Alerts will be logged instead.");
    }
  } catch {
    console.log(
      "[Email-Service] nodemailer not installed. Email alerts will be logged. Install nodemailer to enable email: npm install nodemailer",
    );
  }
}

async function sendAlertEmail(subject: string, body: string, recipient?: string): Promise<void> {
  const to = recipient || getEnv("ALERT_EMAIL_TO");
  const from = getEnv("ALERT_EMAIL_FROM");

  if (!emailTransporter) {
    console.log(`[Email-Alert] (Logged instead of sent) To: ${to}, Subject: ${subject}`);
    return;
  }

  try {
    if (!to || !from) {
      console.warn("[Email-Service] Missing ALERT_EMAIL_TO or ALERT_EMAIL_FROM");
      return;
    }

    await emailTransporter.sendMail({
      from,
      to,
      subject,
      html: body,
    });

    console.log(`[Email-Service] Alert sent to ${to}: ${subject}`);
  } catch (error) {
    console.error("[Email-Service] Error sending alert:", error);
  }
}

async function runMockDeploymentProcess(
  deploymentId: number,
  instructions: string,
  stackInfo: ReturnType<typeof detectStackFromInstructions>,
  pipelineConfig: string,
  rollbackSource?: Deployment,
) {
  if (rollbackSource) {
    await wait(DEPLOYMENT_STEP_DELAY);
    ensureNotCancelled(deploymentId);
    await appendDeploymentLogs(
      deploymentId,
      [
        { level: "info", message: `Initiating robust rollback to stable deployment #${rollbackSource.id}...` },
        { level: "info", message: "Verifying previous image integrity..." },
      ],
      { status: "deploying" },
    );

    await wait(DEPLOYMENT_STEP_DELAY);
    ensureNotCancelled(deploymentId);
    await appendDeploymentLogs(
      deploymentId,
      [
        { level: "success", message: "Rollback successfully completed." },
        { level: "success", message: "Previous stable version is now receiving traffic." },
      ],
      {
        status: "success",
        techStack: rollbackSource.techStack,
        dockerfile: rollbackSource.dockerfile,
        pipelineConfig: rollbackSource.pipelineConfig,
        targetEnvironment: rollbackSource.targetEnvironment,
        completedAt: new Date(),
      },
    );

    return;
  }

  await wait(DEPLOYMENT_STEP_DELAY);
  ensureNotCancelled(deploymentId);
  await appendDeploymentLogs(
    deploymentId,
    [
      { level: "info", message: `Analyzing instructions: \"${instructions}\"` },
      { level: "info", message: "Applying automated stack detection..." },
      { level: "info", message: `Match found: ${stackInfo.stack}` },
    ],
    { status: "parsing" },
  );

  await wait(DEPLOYMENT_STEP_DELAY);
  ensureNotCancelled(deploymentId);
  await appendDeploymentLogs(
    deploymentId,
    [
      { level: "info", message: `Preparing build environment for ${stackInfo.stack}...` },
      { level: "info", message: "Injecting dynamic Dockerfile..." },
      { level: "info", message: "Generated CI/CD manifests." },
      { level: "info", message: "Running container build sequence..." },
    ],
    {
      status: "building",
      techStack: stackInfo.stack,
      dockerfile: stackInfo.dockerfile,
      pipelineConfig,
    },
  );

  await wait(DEPLOYMENT_STEP_DELAY);
  ensureNotCancelled(deploymentId);
  await appendDeploymentLogs(
    deploymentId,
    [
      { level: "info", message: "Pushing to secure registry..." },
      { level: "info", message: "Verifying sandbox constraints..." },
      { level: "info", message: "Rolling out to production nodes..." },
    ],
    { status: "deploying", targetEnvironment: "Enterprise Edge Cluster" },
  );

  await wait(DEPLOYMENT_STEP_DELAY);
  ensureNotCancelled(deploymentId);
  await appendDeploymentLogs(
    deploymentId,
    [
      { level: "success", message: "Deployment verified!" },
      { level: "success", message: "All health checks passed." },
      { level: "success", message: "Load balancer updated." },
    ],
    { status: "success", completedAt: new Date() },
  );
}

async function executeDeploymentProcess(
  deploymentId: number,
  isRollback = false,
  rollbackSource?: Deployment,
) {
  const deployment = await storage.getDeployment(deploymentId);
  if (!deployment) return;

  const application = await storage.getApplication(deployment.applicationId);
  if (!application) return;

  cancelledDeployments.delete(deploymentId);
  let workDir = "";

  const stackInfo = rollbackSource?.techStack && rollbackSource?.dockerfile
    ? {
        stack: rollbackSource.techStack,
        dockerfile: rollbackSource.dockerfile,
        containerPort: 3000,
      }
    : detectStackFromInstructions(deployment.instructions || "");

  const deploymentName = sanitizeK8sName(`${application.name}-deployment`);
  let imageTag = "";
  let pipelineConfig = "stages:\n  - build\n  - push\n  - deploy";

  try {
    if (DEPLOYMENT_EXECUTION_MODE === "mock") {
      pipelineConfig = generatePipelineConfig(`local/mock:${deploymentId}`, deploymentName);
      await runMockDeploymentProcess(
        deploymentId,
        deployment.instructions || "",
        stackInfo,
        pipelineConfig,
        rollbackSource,
      );
      return;
    }

    imageTag = buildImageTag(application.name, deploymentId);
    pipelineConfig = generatePipelineConfig(imageTag, deploymentName);

    await appendDeploymentLogs(
      deploymentId,
      [
        { level: "info", message: `Analyzing instructions: \"${deployment.instructions}\"` },
        { level: "info", message: "Applying automated stack detection..." },
        { level: "info", message: `Detected stack: ${stackInfo.stack}` },
      ],
      {
        status: "parsing",
        techStack: stackInfo.stack,
        dockerfile: stackInfo.dockerfile,
        pipelineConfig,
      },
    );

    ensureNotCancelled(deploymentId);

    await validateRealDeploymentPrerequisites(deploymentId);

    if (!application.repositoryUrl) {
      throw new Error("Application repositoryUrl is required for real deployments.");
    }

    const sourceBranch = application.primaryBranch || "main";
    workDir = path.join(DEPLOYMENT_WORKDIR_ROOT, `${deploymentId}-${Date.now()}`);
    const sourceDir = path.join(workDir, "source");

    await mkdir(sourceDir, { recursive: true });

    await appendDeploymentLogs(
      deploymentId,
      [
        { level: "info", message: "Preparing real deployment workspace..." },
        { level: "info", message: `Cloning repository ${application.repositoryUrl} (branch: ${sourceBranch})` },
      ],
      { status: "building" },
    );

    await runCommand({
      deploymentId,
      command: "git",
      args: ["clone", "--depth", "1", "--branch", sourceBranch, application.repositoryUrl, sourceDir],
    });

    const dockerfilePath = path.join(sourceDir, "Dockerfile.novaops");
    await writeFile(dockerfilePath, stackInfo.dockerfile, "utf-8");
    await appendDeploymentLogs(deploymentId, [
      { level: "info", message: "Generated Dockerfile.novaops from detected stack profile." },
    ]);

    if (CONTAINER_REGISTRY_USERNAME && CONTAINER_REGISTRY_PASSWORD) {
      await appendDeploymentLogs(deploymentId, [
        { level: "info", message: `Authenticating Docker client against ${CONTAINER_REGISTRY}...` },
      ]);

      await runCommand({
        deploymentId,
        command: "docker",
        args: ["login", CONTAINER_REGISTRY, "-u", CONTAINER_REGISTRY_USERNAME, "--password-stdin"],
        stdin: `${CONTAINER_REGISTRY_PASSWORD}\n`,
      });
    } else {
      await appendDeploymentLogs(deploymentId, [
        { level: "warn", message: "Container registry credentials are not set; attempting push with existing local credentials." },
      ]);
    }

    await appendDeploymentLogs(deploymentId, [
      { level: "info", message: `Building image ${imageTag}` },
    ]);

    await runCommand({
      deploymentId,
      command: "docker",
      args: ["build", "--progress=plain", "-f", dockerfilePath, "-t", imageTag, sourceDir],
      env: { DOCKER_BUILDKIT: "1" },
    });

    await appendDeploymentLogs(deploymentId, [{ level: "info", message: `Pushing image ${imageTag}` }]);
    await runCommand({
      deploymentId,
      command: "docker",
      args: ["push", imageTag],
    });

    await appendDeploymentLogs(
      deploymentId,
      [{ level: "info", message: `Applying Kubernetes manifests in namespace ${K8S_NAMESPACE}` }],
      {
        status: "deploying",
        targetEnvironment: `${K8S_CLUSTER_NAME}/${K8S_NAMESPACE}`,
      },
    );

    const manifest = renderKubernetesManifest({
      appName: application.name,
      imageTag,
      containerPort: stackInfo.containerPort,
      envVars: application.envVars || [],
    });

    await runCommand({
      deploymentId,
      command: "kubectl",
      args: ["apply", "-n", K8S_NAMESPACE, "-f", "-"],
      stdin: `${manifest}\n`,
    });

    await appendDeploymentLogs(deploymentId, [
      { level: "info", message: `Waiting for rollout status of deployment/${deploymentName}` },
    ]);

    await runCommand({
      deploymentId,
      command: "kubectl",
      args: [
        "rollout",
        "status",
        `deployment/${deploymentName}`,
        "-n",
        K8S_NAMESPACE,
        `--timeout=${DEPLOYMENT_ROLLOUT_TIMEOUT_SECONDS}s`,
      ],
    });

    await appendDeploymentLogs(
      deploymentId,
      [
        { level: "success", message: "Deployment verified!" },
        { level: "success", message: "Kubernetes rollout completed successfully." },
      ],
      {
        status: "success",
        completedAt: new Date(),
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown deployment error";

    if (error instanceof DeploymentCancelledError) {
      await appendDeploymentLogs(
        deploymentId,
        [{ level: "warn", message }],
        { status: "failed", completedAt: new Date() },
      );
      return;
    }

    await appendDeploymentLogs(
      deploymentId,
      [{ level: "error", message: `Deployment failed: ${message}` }],
      { status: "failed", completedAt: new Date() },
    );
  } finally {
    terminateDeploymentProcess(deploymentId);

    if (workDir) {
      await rm(workDir, { recursive: true, force: true }).catch(() => {
        // ignore cleanup errors
      });
    }
  }
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  await initializeEmailTransporter();

  app.get(api.applications.list.path, async (_req, res) => {
    const apps = await storage.getApplications();
    res.json(apps);
  });

  app.get(api.applications.get.path, async (req, res) => {
    const appId = Number(req.params.id);
    const application = await storage.getApplication(appId);
    if (!application) return res.status(404).json({ message: "Application not found" });
    res.json(application);
  });

  app.post(api.applications.create.path, async (req, res) => {
    try {
      const input = api.applications.create.input.parse(req.body);
      const newApp = await storage.createApplication(input);
      res.status(201).json(newApp);
    } catch (e) {
      if (e instanceof z.ZodError) return res.status(400).json({ message: e.errors[0].message });
      throw e;
    }
  });

  app.patch(api.applications.update.path, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const updates = api.applications.update.input.parse(req.body);
      const updated = await storage.updateApplication(id, updates);
      res.json(updated);
    } catch (e) {
      if (e instanceof z.ZodError) return res.status(400).json({ message: e.errors[0].message });
      throw e;
    }
  });

  app.delete("/api/applications/:id", async (req, res) => {
    const id = Number(req.params.id);
    await storage.deleteApplication(id);
    res.status(204).end();
  });

  app.post("/api/support/contact", async (req, res) => {
    try {
      const { message } = req.body;
      if (!message || typeof message !== "string") {
        return res.status(400).json({ message: "Invalid message" });
      }

      const userAgent = req.get("user-agent") || "Unknown";
      const ipAddress = req.ip || "Unknown";
      const timestamp = new Date().toISOString();

      const emailBody = `
        <h2>New Support Message</h2>
        <p><strong>Message:</strong></p>
        <pre>${message.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre>
        <hr>
        <p><strong>Timestamp:</strong> ${timestamp}</p>
        <p><strong>User IP:</strong> ${ipAddress}</p>
        <p><strong>User Agent:</strong> ${userAgent}</p>
      `;

      await sendAlertEmail("[SUPPORT] New Support Message", emailBody);
      res.json({ success: true, message: "Support message sent successfully" });
    } catch (error) {
      console.error("[Support] Error:", error);
      res.status(500).json({ message: "Failed to send support message" });
    }
  });

  app.get(api.deployments.list.path, async (req, res) => {
    const appId = Number(req.params.appId);
    const deployments = await storage.getDeployments(appId);
    res.json(deployments);
  });

  app.get(api.deployments.get.path, async (req, res) => {
    const id = Number(req.params.id);
    const deployment = await storage.getDeployment(id);
    if (!deployment) return res.status(404).json({ message: "Deployment not found" });
    res.json(deployment);
  });

  app.get("/api/deployments/:id/stream", async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ message: "Invalid deployment id" });
    }

    const deployment = await storage.getDeployment(id);
    if (!deployment) {
      return res.status(404).json({ message: "Deployment not found" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    registerDeploymentStream(id, res);
    emitDeploymentEvent(id, "deployment.update", deployment);

    const keepAlive = setInterval(() => {
      res.write(`event: ping\ndata: ${Date.now()}\n\n`);
    }, 15000);

    req.on("close", () => {
      clearInterval(keepAlive);
      unregisterDeploymentStream(id, res);
      res.end();
    });
  });

  app.post(api.deployments.create.path, async (req, res) => {
    try {
      const input = api.deployments.create.input
        .extend({
          applicationId: z.coerce.number(),
        })
        .parse(req.body);

      const newDep = await storage.createDeployment(input);
      res.status(201).json(newDep);

      void executeDeploymentProcess(newDep.id);
    } catch (e) {
      if (e instanceof z.ZodError) return res.status(400).json({ message: e.errors[0].message });
      throw e;
    }
  });

  app.post(api.deployments.rollback.path, async (req, res) => {
    const id = Number(req.params.id);
    const deployment = await storage.getDeployment(id);
    if (!deployment) return res.status(404).json({ message: "Deployment not found" });

    const appDeployments = await storage.getDeployments(deployment.applicationId);
    const lastSuccessful = appDeployments.find((d) => d.status === "success" && d.id !== id);

    if (!lastSuccessful) {
      return res.status(400).json({ message: "No stable version found to rollback to." });
    }

    cancelledDeployments.delete(id);
    const updated = await appendDeploymentLogs(
      id,
      [
        { level: "warn", message: `Initiating robust rollback to stable deployment #${lastSuccessful.id}...` },
        { level: "info", message: `Restoring Tech Stack: ${lastSuccessful.techStack || "Unknown"}` },
      ],
      {
        status: "queued",
        techStack: lastSuccessful.techStack,
        dockerfile: lastSuccessful.dockerfile,
        pipelineConfig: lastSuccessful.pipelineConfig,
      },
    );

    void executeDeploymentProcess(id, true, lastSuccessful);
    res.json(updated);
  });

  app.post(api.deployments.cancel.path, async (req, res) => {
    const id = Number(req.params.id);
    const deployment = await storage.getDeployment(id);
    if (!deployment) return res.status(404).json({ message: "Deployment not found" });

    cancelledDeployments.add(id);
    terminateDeploymentProcess(id);

    const updated = await appendDeploymentLogs(
      id,
      [{ level: "warn", message: "Deployment cancelled by user." }],
      {
        status: "failed",
        completedAt: new Date(),
      },
    );

    res.json(updated);
  });

  app.post(api.deployments.stop.path, async (req, res) => {
    const id = Number(req.params.id);
    const deployment = await storage.getDeployment(id);
    if (!deployment) return res.status(404).json({ message: "Deployment not found" });

    cancelledDeployments.add(id);
    terminateDeploymentProcess(id);

    const updated = await appendDeploymentLogs(
      id,
      [{ level: "warn", message: "Deployment stopped by user." }],
      {
        status: "failed",
        completedAt: new Date(),
      },
    );

    res.json(updated);
  });

  app.post(api.deployments.restart.path, async (req, res) => {
    const id = Number(req.params.id);
    const deployment = await storage.getDeployment(id);
    if (!deployment) return res.status(404).json({ message: "Deployment not found" });

    cancelledDeployments.delete(id);
    terminateDeploymentProcess(id);

    const updated = await appendDeploymentLogs(
      id,
      [{ level: "info", message: "Restarting deployment..." }],
      {
        status: "queued",
        completedAt: null,
      },
    );

    void executeDeploymentProcess(id);
    res.json(updated);
  });

  app.get(api.metrics.list.path, async (req, res) => {
    const appId = Number(req.params.appId);
    const metrics = await storage.getMetrics(appId);
    res.json(metrics);
  });

  seedDatabase();
  setInterval(generateMockMetrics, METRICS_GENERATION_INTERVAL);
  void resumePendingDeployments();

  async function generateMockMetrics() {
    try {
      const apps = await storage.getApplications();
      for (const appData of apps) {
        const isSpike = Math.random() < SPIKE_CHANCE;
        const cpu = isSpike
          ? SPIKE_CPU_VALUE
          : Math.floor(Math.random() * (NORMAL_CPU_MAX - NORMAL_CPU_MIN + 1)) + NORMAL_CPU_MIN;
        const memory = isSpike
          ? SPIKE_MEMORY_VALUE
          : Math.floor(Math.random() * (NORMAL_MEMORY_MAX - NORMAL_MEMORY_MIN + 1)) + NORMAL_MEMORY_MIN;

        await storage.createMetric(appData.id, cpu, memory);

        if (EMAIL_ALERTS_ENABLED && (cpu >= ALERT_CPU_THRESHOLD || memory >= ALERT_MEMORY_THRESHOLD)) {
          const alertType = cpu >= ALERT_CPU_THRESHOLD ? "CPU" : "Memory";
          const alertValue = cpu >= ALERT_CPU_THRESHOLD ? cpu : memory;
          const alertThreshold = cpu >= ALERT_CPU_THRESHOLD ? ALERT_CPU_THRESHOLD : ALERT_MEMORY_THRESHOLD;

          const emailBody = `
            <h2>Resource Alert</h2>
            <p><strong>Application:</strong> ${appData.name}</p>
            <p><strong>Alert Type:</strong> High ${alertType}</p>
            <p><strong>Current Value:</strong> ${alertValue}${alertType === "CPU" ? "%" : "MB"}</p>
            <p><strong>Threshold:</strong> ${alertThreshold}${alertType === "CPU" ? "%" : "MB"}</p>
            <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
          `;

          await sendAlertEmail(`[ALERT] Application ${appData.name} - ${alertType} Threshold Exceeded`, emailBody);
        }

        if (cpu >= AUTO_RECOVERY_CPU_THRESHOLD || memory >= AUTO_RECOVERY_MEMORY_THRESHOLD) {
          const deployments = await storage.getDeployments(appData.id);
          const activeDeployment = deployments.find((d) => d.status === "success");

          if (activeDeployment) {
            console.log(
              `[Auto-Recovery] App ${appData.id} metrics critical (CPU: ${cpu}%, MEM: ${memory}MB). Triggering restart.`,
            );

            await appendDeploymentLogs(
              activeDeployment.id,
              [
                {
                  level: "error",
                  message:
                    `CRITICAL: Resource exhaustion detected (CPU: ${cpu}%, MEM: ${memory}MB). ` +
                    "System initiating auto-recovery backup and restart.",
                },
              ],
              {
                status: "queued",
                completedAt: null,
              },
            );

            await storage.updateApplication(appData.id, { lastRecoveryAt: new Date() });
            void executeDeploymentProcess(activeDeployment.id);

            if (EMAIL_ALERTS_ENABLED) {
              const emailBody = `
                <h2 style="color: #ff4444;">CRITICAL ALERT - Auto-Recovery Triggered</h2>
                <p><strong>Application:</strong> ${appData.name}</p>
                <p><strong>CPU:</strong> ${cpu}% (Threshold: ${AUTO_RECOVERY_CPU_THRESHOLD}%)</p>
                <p><strong>Memory:</strong> ${memory}MB (Threshold: ${AUTO_RECOVERY_MEMORY_THRESHOLD}MB)</p>
                <p><strong>Actions Taken:</strong></p>
                <ul>
                  <li>Previous deployment logs backed up</li>
                  <li>Critical error log appended</li>
                  <li>System initiated automatic restart</li>
                  <li>Last stable deployment #${activeDeployment.id} is now active</li>
                </ul>
              `;

              await sendAlertEmail(`[CRITICAL] Application ${appData.name} - Auto-Recovery Triggered`, emailBody);
            }
          }
        }
      }
    } catch (error) {
      console.error("[Metrics-Service] Error:", error);
    }
  }

  return httpServer;
}

async function resumePendingDeployments() {
  try {
    const apps = await storage.getApplications();
    const pendingStatuses = new Set(["queued", "parsing", "building", "deploying"]);

    for (const app of apps) {
      const deployments = await storage.getDeployments(app.id);
      for (const deployment of deployments) {
        if (!pendingStatuses.has(deployment.status)) continue;
        if (deployment.completedAt) continue;

        await appendDeploymentLogs(
          deployment.id,
          [{ level: "warn", message: "Resuming pending deployment after server restart." }],
        );

        void executeDeploymentProcess(deployment.id);
      }
    }
  } catch (error) {
    console.error("[Recovery-Service] Failed to resume pending deployments:", error);
  }
}

async function seedDatabase() {
  try {
    const apps = await storage.getApplications();
    if (apps.length === 0) {
      await storage.createApplication({
        name: "Frontend Vercel Clone",
        description: "My react frontend project",
        repositoryUrl: "https://github.com/user/frontend",
        autoDeploy: true,
        primaryBranch: "main",
        envVars: [],
      });

      await storage.createApplication({
        name: "Backend Node API",
        description: "Express API",
        repositoryUrl: "https://github.com/user/api",
        autoDeploy: true,
        primaryBranch: "main",
        envVars: [],
      });
    }
  } catch (error) {
    console.error("[Seed-Service] Error:", error);
  }
}
