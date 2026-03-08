import fs from "fs";
import path from "path";
import { parse } from "dotenv";

const MODE_ALIASES: Record<string, string> = {
  dev: "development",
  development: "development",
  uat: "uat",
  stage: "uat",
  staging: "uat",
  prod: "production",
  production: "production",
};

function resolveAppEnv() {
  const requested = (
    process.env.APP_ENV ||
    process.env.DEPLOYMENT_MODE ||
    process.env.NODE_ENV ||
    "development"
  )
    .toLowerCase()
    .trim();

  return MODE_ALIASES[requested] || "development";
}

function loadFile(filePath: string, lockedKeys: Set<string>) {
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, "utf-8");
  const parsed = parse(content);

  Object.entries(parsed).forEach(([key, value]) => {
    // Preserve vars explicitly provided by shell/CI.
    if (lockedKeys.has(key)) return;
    process.env[key] = value;
  });
}

export function loadEnvironment() {
  const appEnv = resolveAppEnv();
  const root = process.cwd();
  const lockedKeys = new Set(Object.keys(process.env));

  const files = [
    path.join(root, ".env"),
    path.join(root, `.env.${appEnv}`),
    path.join(root, ".env.local"),
    path.join(root, `.env.${appEnv}.local`),
  ];

  files.forEach((file) => loadFile(file, lockedKeys));

  process.env.APP_ENV = appEnv;
  if (!process.env.DEPLOYMENT_MODE) {
    process.env.DEPLOYMENT_MODE = appEnv;
  }

  return appEnv;
}
