import { z } from 'zod';
import { insertApplicationSchema, insertDeploymentSchema, applications, deployments, metrics } from './schema';

export const errorSchemas = {
  validation: z.object({ message: z.string(), field: z.string().optional() }),
  notFound: z.object({ message: z.string() }),
  internal: z.object({ message: z.string() }),
};

export const api = {
  applications: {
    list: {
      method: 'GET' as const,
      path: '/api/applications' as const,
      responses: {
        200: z.array(z.custom<typeof applications.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/applications/:id' as const,
      responses: {
        200: z.custom<typeof applications.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/applications' as const,
      input: insertApplicationSchema,
      responses: {
        201: z.custom<typeof applications.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PATCH' as const,
      path: '/api/applications/:id' as const,
      input: z.object({
        name: z.string().optional(),
        description: z.string().optional(),
        repositoryUrl: z.string().optional(),
        autoDeploy: z.boolean().optional(),
        primaryBranch: z.string().optional(),
        envVars: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
      }),
      responses: {
        200: z.custom<typeof applications.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      }
    }
  },
  deployments: {
    list: {
      method: 'GET' as const,
      path: '/api/applications/:appId/deployments' as const,
      responses: {
        200: z.array(z.custom<typeof deployments.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/deployments/:id' as const,
      responses: {
        200: z.custom<typeof deployments.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/deployments' as const,
      input: insertDeploymentSchema,
      responses: {
        201: z.custom<typeof deployments.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    rollback: {
      method: 'POST' as const,
      path: '/api/deployments/:id/rollback' as const,
      responses: {
        200: z.custom<typeof deployments.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    },
    cancel: {
      method: 'POST' as const,
      path: '/api/deployments/:id/cancel' as const,
      responses: {
        200: z.custom<typeof deployments.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    },
    stop: {
      method: 'POST' as const,
      path: '/api/deployments/:id/stop' as const,
      responses: {
        200: z.custom<typeof deployments.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    },
    restart: {
      method: 'POST' as const,
      path: '/api/deployments/:id/restart' as const,
      responses: {
        200: z.custom<typeof deployments.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    }
  },
  metrics: {
    list: {
      method: 'GET' as const,
      path: '/api/applications/:appId/metrics' as const,
      responses: {
        200: z.array(z.custom<typeof metrics.$inferSelect>()),
      }
    }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type ApplicationInput = z.infer<typeof api.applications.create.input>;
export type DeploymentInput = z.infer<typeof api.deployments.create.input>;
export type ApplicationResponse = z.infer<typeof api.applications.create.responses[201]>;
export type DeploymentResponse = z.infer<typeof api.deployments.create.responses[201]>;
