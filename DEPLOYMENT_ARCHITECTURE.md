# DevOps Platform - Deployment Architecture

## Overview
This enterprise-level DevOps platform automates application deployment with intelligent tech stack detection, dynamic container configuration, and real-time monitoring.

## Deployment Workflow

### 1. **Deployment Initiation**
When a user creates a new deployment:
- User provides deployment instructions via natural language (e.g., "Deploy my React app" or "Deploy Node API with postgres")
- Request is validated and a new deployment record is created with status `queued`
- Deployment process is triggered asynchronously

### 2. **Automated Tech Stack Detection**
The system analyzes the deployment instructions using regex pattern matching:

| Pattern | Detected Stack | Dockerfile |
|---------|----------------|-----------|
| python, flask, django, pip, requirements.txt | Python | Python 3.11 slim image |
| go, golang, gin, echo, go.mod | Go | Golang 1.21 alpine image |
| react, vue, vite, next, static, dist | Static/Frontend | Node build → Nginx |
| ruby, rails, bundle, gemfile | Ruby on Rails | Ruby 3.2 with Rails |
| node, express, npm, js | Node.js (default) | Node 20 alpine |

**Location**: `server/routes.ts` → `simulateDeploymentProcess()` function

### 3. **Deployment Pipeline Stages**

#### Stage 1: Parsing & Detection
- Analyzes user instructions
- Matches against known tech stack patterns
- Detects appropriate tech stack and generates dynamic Dockerfile

#### Stage 2: Building
- Injects dynamic Dockerfile configuration
- Generates CI/CD manifests (GitLab CI/GitHub Actions format)
- Executes container build sequence
- Prepares artifacts for deployment

#### Stage 3: Deploying
- Pushes container image to secure registry
- Verifies sandbox constraints and security policies
- Rolls out to production nodes with zero-downtime deployment
- Updates load balancer routing rules

#### Stage 4: Success Verification
- All health checks verified
- Application endpoints responding
- Load balancer confirms traffic distribution
- Deployment marked as `success`

**Duration**: ~12 seconds total (3 seconds per stage)

### 4. **Deployment States**

```
queued → parsing → building → deploying → success
                           ↓
                         failed (on error)
```

- **queued**: Waiting to start deployment
- **parsing**: Analyzing instructions & detecting stack
- **building**: Creating Docker image & CI/CD config
- **deploying**: Rolling out to production
- **success**: Deployment complete and verified
- **failed**: Deployment encountered an error

### 5. **Deployment Lifecycle Controls**

Users can manage active deployments:

| Action | Effect | Status Change |
|--------|--------|----------------|
| **Cancel** | Stops in-progress deployment | → failed |
| **Stop** | Halts running deployment | → failed |
| **Restart** | Requeues and restarts deployment | → queued |
| **Rollback** | Reverts to last stable version | → deploying → success |

### 6. **Auto-Recovery System**

**Trigger Conditions:**
- CPU usage ≥ 95% OR Memory usage ≥ 750MB
- Automatically checked every 5 seconds

**Recovery Process:**
1. Critical error log is appended to deployment history
2. System finds the last successful deployment for the app
3. Automatically triggers restart with rollback to stable version
4. User receives notification on dashboard
5. `lastRecoveryAt` timestamp is recorded for audit trail

**Prevention**: 5% chance spike every 5 seconds to simulate resource pressure

### 7. **Resource Metrics & Monitoring**

Real-time metrics tracked every 5 seconds:
- **CPU Usage**: 0-100%
- **Memory Usage**: 0-1000MB
- **Timestamp**: ISO 8601 format

Metrics are stored in database and displayed in real-time charts with 20 latest data points.

### 8. **Rollback Strategy**

**Robust Rollback System:**
1. User triggers rollback on a failed/problematic deployment
2. System searches for last deployment with status `success`
3. If found, reverts to exact state: tech stack, dockerfile, pipeline config
4. Applies previous configuration atomically
5. If no stable version found, deployment fails with clear error message

**Log Preservation**: All deployment logs (including errors) are preserved for debugging

## Configuration

See `.env.example` for all configurable parameters:

```bash
METRICS_GENERATION_INTERVAL=5000          # How often to generate metrics (ms)
DEPLOYMENT_STEP_DELAY=3000               # Delay between deployment stages (ms)
AUTO_RECOVERY_CPU_THRESHOLD=95           # CPU threshold for auto-recovery (%)
AUTO_RECOVERY_MEMORY_THRESHOLD=750       # Memory threshold for auto-recovery (MB)
SPIKE_CHANCE=0.05                        # 5% chance of resource spike
```

## Database Schema

### applications
- `id`: Primary key
- `name`: Application name
- `description`: Application description
- `repositoryUrl`: Git repository URL
- `status`: Current application status
- `autoDeploy`: Enable auto-deployment on push
- `primaryBranch`: Default deployment branch
- `envVars`: Array of {key, value} environment variables
- `lastRecoveryAt`: Timestamp of last auto-recovery
- `createdAt`: Creation timestamp

### deployments
- `id`: Primary key
- `applicationId`: Foreign key to applications
- `instructions`: User's deployment instructions
- `status`: Deployment state (queued, parsing, building, deploying, success, failed)
- `techStack`: Detected technology stack (e.g., "Node.js", "Python")
- `dockerfile`: Generated Dockerfile content
- `pipelineConfig`: CI/CD configuration (YAML)
- `targetEnvironment`: Deployment target (e.g., "Enterprise Edge Cluster")
- `logs`: Array of {timestamp, level, message} log entries
- `createdAt`: Deployment creation time

### metrics
- `id`: Primary key
- `applicationId`: Foreign key to applications
- `cpuUsage`: CPU percentage (0-100)
- `memoryUsage`: Memory in MB (0-1000)
- `timestamp`: Metric collection time

## API Endpoints

### Deployments
- `POST /api/applications/:appId/deployments` - Create new deployment
- `GET /api/applications/:appId/deployments` - List deployments
- `GET /api/deployments/:id` - Get deployment details
- `POST /api/deployments/:id/cancel` - Cancel deployment
- `POST /api/deployments/:id/stop` - Stop deployment
- `POST /api/deployments/:id/restart` - Restart deployment
- `POST /api/deployments/:id/rollback` - Rollback to stable version

### Metrics
- `GET /api/applications/:appId/metrics` - Get metrics for application

## Error Handling

- **Invalid tech stack**: Falls back to Node.js
- **Missing stable version on rollback**: Returns 400 error
- **Deployment timeout**: Marked as failed after step delay exceeds threshold
- **Database errors**: Logged and returned as 500 errors

## Logging

All operations are logged with:
- Timestamp (ISO 8601)
- Log level (info, warn, error)
- Descriptive message
- Context (app ID, deployment ID)

Logs are stored in deployment records and accessible via API.

## Future Enhancements

- [ ] Real Kubernetes integration instead of mock deployment
- [ ] GitHub/GitLab webhook integration for auto-deployment
- [ ] Custom tech stack templates
- [ ] Blue-green deployments
- [ ] Canary deployments with gradual rollout
- [ ] Multi-region deployment support
- [ ] Custom health check configurations
- [ ] Deployment cost analytics
