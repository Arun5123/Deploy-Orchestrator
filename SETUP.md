# NovaOps - Setup & Configuration Guide

## Quick Start

1. **Install Dependencies**
   ```bash
   npm install
   npm install nodemailer @types/nodemailer
   ```

2. **Configure Environment Variables**
   Copy `.env.example` to `.env` and fill in your configuration:
   ```bash
   cp .env.example .env
   ```

   For environment-specific configuration, create one or more of:
   - `.env.development`
   - `.env.uat`
   - `.env.production`

   Optional local overrides:
   - `.env.local`
   - `.env.development.local`
   - `.env.uat.local`
   - `.env.production.local`

   Load order (later overrides earlier, shell/CI vars always win):
   1. `.env`
   2. `.env.<APP_ENV>`
   3. `.env.local`
   4. `.env.<APP_ENV>.local`

3. **Start the Application**
   ```bash
   npm run dev
   ```

### Environment-specific Commands

- Development app server: `npm run dev`
- UAT app server: `npm run dev:uat`
- Production-mode app server: `npm run dev:prod`
- Development schema push: `npm run db:push`
- UAT schema push: `npm run db:push:uat`
- Production schema push: `npm run db:push:prod`

## Real Deployment Prerequisites

To run real deployments (Docker build/push + Kubernetes rollout), install and configure:

- `git` (repository checkout)
- `docker` (image build and push)
- `kubectl` (Kubernetes apply and rollout)
- Kubernetes context with access to target namespace (`kubectl config current-context`)

If any prerequisite is missing, the deployment will fail with realtime logs in the deployment terminal.

## Configuration

### Environment Variables

All configuration is managed through environment variables. See `.env.example` for all available options.

#### Core Settings
- `NODE_ENV`: Set to `development`, `staging`, or `production`
- `DEPLOYMENT_MODE`: Controls deployment behavior
- `LOG_LEVEL`: Logging verbosity (info, warn, error)

#### Metrics & Monitoring
- `METRICS_GENERATION_INTERVAL`: How often metrics are collected (ms, default: 5000)
- `SPIKE_CHANCE`: Probability of resource spike (0.05 = 5%, default)
- `NORMAL_CPU_MIN/MAX`: Normal CPU range
- `NORMAL_MEMORY_MIN/MAX`: Normal memory range

#### Alert Thresholds
- `ALERT_CPU_THRESHOLD`: CPU alert threshold % (default: 85)
- `ALERT_MEMORY_THRESHOLD`: Memory alert threshold MB (default: 700)
- `AUTO_RECOVERY_CPU_THRESHOLD`: Auto-recovery trigger CPU % (default: 95)
- `AUTO_RECOVERY_MEMORY_THRESHOLD`: Auto-recovery trigger memory MB (default: 750)

#### Deployment
- `DEPLOYMENT_STEP_DELAY`: Delay between deployment stages in ms (default: 3000)
- `DEPLOYMENT_EXECUTION_MODE`: `real` or `mock` (default: `real`)
- `DEPLOYMENT_WORKDIR_ROOT`: Temporary workspace root for cloning/building repos

#### Container Registry
- `CONTAINER_REGISTRY`: Registry host/path prefix (example: `ghcr.io/acme`)
- `CONTAINER_REGISTRY_REPO_PREFIX`: Optional subpath for images (example: `novaops`)
- `CONTAINER_REGISTRY_USERNAME`: Registry username
- `CONTAINER_REGISTRY_PASSWORD`: Registry password/token

#### Kubernetes Deployment
- `K8S_CLUSTER_NAME`: Display name for target cluster
- `K8S_NAMESPACE`: Kubernetes namespace
- `K8S_DEPLOYMENT_REPLICAS`: Replica count for rollout
- `K8S_SERVICE_TYPE`: Service type (ClusterIP/NodePort/LoadBalancer)
- `DEPLOYMENT_ROLLOUT_TIMEOUT_SECONDS`: Timeout for `kubectl rollout status`

#### Email Alerts
- `EMAIL_ALERTS_ENABLED`: Enable/disable email notifications (true/false)
- `SMTP_HOST`: SMTP server hostname
- `SMTP_PORT`: SMTP port (typically 587 for TLS, 465 for SSL)
- `SMTP_USER`: SMTP username/email
- `SMTP_PASSWORD`: SMTP password or API key
- `SMTP_SECURE`: Use SSL (true for port 465, false for port 587)
- `ALERT_EMAIL_FROM`: Sender email address
- `ALERT_EMAIL_TO`: Recipient email address(es) for alerts

## Email Setup

### Gmail
1. Enable 2-Factor Authentication
2. Generate App Password: https://myaccount.google.com/apppasswords
3. Add to `.env`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your-email@gmail.com
   SMTP_PASSWORD=<16-char-app-password>
   SMTP_SECURE=false
   ```

### SendGrid
1. Get API key from SendGrid dashboard
2. Add to `.env`:
   ```
   SMTP_HOST=smtp.sendgrid.net
   SMTP_PORT=587
   SMTP_USER=apikey
   SMTP_PASSWORD=<sendgrid-api-key>
   SMTP_SECURE=false
   ```

### AWS SES
1. Verify sender email in SES console
2. Get SMTP credentials
3. Add to `.env`:
   ```
   SMTP_HOST=email-smtp.{region}.amazonaws.com
   SMTP_PORT=587
   SMTP_USER=<IAM-user>
   SMTP_PASSWORD=<SES-password>
   SMTP_SECURE=false
   ```

### Custom SMTP Server
Configure for your provider:
- Obtain SMTP host, port, username, password
- Update `.env` with your credentials
- Verify sender email is authorized

## Database

The application uses PostgreSQL. Configure the connection using the `DATABASE_URL` environment variable.

To reset the database:
```bash
npm run db:push
```

## Features

### Deployment Controls
- **Cancel**: Stop an in-progress deployment
- **Stop**: Halt a running deployment
- **Restart**: Requeue and restart a deployment
- **Rollback**: Revert to last stable version

### Realtime Deployment Logs
- Deployment terminal updates in realtime via SSE stream (`/api/deployments/:id/stream`)
- Every command and command output line is persisted and pushed to the UI immediately

### Automatic Tech Stack Detection
The system analyzes deployment instructions and automatically detects:
- Python (Flask, Django)
- Node.js (Express, etc.)
- Go (Gin, Echo)
- Ruby on Rails
- Static/Frontend (React, Vue, Next.js)

Generates appropriate Dockerfiles and CI/CD configurations for each stack.

### Real-Time Metrics
- CPU and Memory usage monitoring
- Updated every 5 seconds (configurable)
- Visual charts with last 20 data points
- Auto-recovery triggers on critical thresholds

### Support Contact Form
Users can send messages to admin via:
1. Click "Support" button in sidebar
2. Type their message
3. Submit → Email sent to configured admin email

## API Endpoints

### Applications
- `GET /api/applications` - List all applications
- `POST /api/applications` - Create new application
- `GET /api/applications/:id` - Get application details
- `PATCH /api/applications/:id` - Update application
- `DELETE /api/applications/:id` - Delete application

### Deployments
- `GET /api/applications/:appId/deployments` - List deployments
- `POST /api/applications/:appId/deployments` - Create deployment
- `GET /api/deployments/:id` - Get deployment details
- `POST /api/deployments/:id/cancel` - Cancel deployment
- `POST /api/deployments/:id/stop` - Stop deployment
- `POST /api/deployments/:id/restart` - Restart deployment
- `POST /api/deployments/:id/rollback` - Rollback to stable version

### Metrics
- `GET /api/applications/:appId/metrics` - Get metrics for application

### Support
- `POST /api/support/contact` - Send support message to admin

## Troubleshooting

### Email Alerts Not Sending
1. Verify `EMAIL_ALERTS_ENABLED=true` in `.env`
2. Check SMTP credentials are correct
3. Ensure `ALERT_EMAIL_FROM` and `ALERT_EMAIL_TO` are set
4. Check application logs for email-service errors:
   ```
   [Email-Service] Error sending alert: ...
   ```
5. Verify sender email is authorized with your SMTP provider

### Deployments Not Starting
1. Check that at least one application exists
2. Verify database connection via `DATABASE_URL`
3. Check application logs for errors

### Metrics Not Updating
1. Verify `METRICS_GENERATION_INTERVAL` is set (default 5000ms)
2. Check that deployments have status `success`
3. Monitor browser console for API errors

### Auto-Recovery Not Triggering
1. Verify thresholds in `.env`:
   - `AUTO_RECOVERY_CPU_THRESHOLD=95`
   - `AUTO_RECOVERY_MEMORY_THRESHOLD=750`
2. Check that a successful deployment exists for the app
3. Simulate resource spike by temporarily lowering `SPIKE_CHANCE`

## Deployment

### Production Build
```bash
npm run build
npm start
```

### Environment Variables for Production
Update the following for production:
```bash
NODE_ENV=production
DEPLOYMENT_MODE=production
LOG_LEVEL=error
EMAIL_ALERTS_ENABLED=true
ALERT_CPU_THRESHOLD=80
ALERT_MEMORY_THRESHOLD=800
```

### Docker Deployment
The platform is designed to be deployed as a container. Production Dockerfile:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

## Monitoring

### Real-Time Monitoring
- Dashboard shows all applications and their status
- Click on any application to see:
  - Deployment history
  - Real-time metrics chart
  - Application settings
  - Recovery alerts

### Email Notifications
- High CPU alerts when CPU ≥ 85% (configurable)
- High Memory alerts when Memory ≥ 700MB (configurable)
- Critical Auto-Recovery alerts when thresholds hit

### Logs
All deployment and system logs are preserved and accessible:
- Per-deployment logs with timestamps
- Error logs for troubleshooting
- Auto-recovery backup logs

## Support

For issues or questions:
1. Click the **Support** button in the sidebar
2. Describe your issue
3. Submit → Message sent to admin email

Admin can respond by checking the configured email account.

## Documentation Files

- **DEPLOYMENT_ARCHITECTURE.md**: Technical details on deployment workflow
- **EMAIL_ALERTS.md**: Email alert system configuration and troubleshooting
- **.env.example**: All available configuration options with descriptions
- **SETUP.md**: This file - setup and configuration guide
