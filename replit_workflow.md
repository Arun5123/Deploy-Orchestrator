# DevOps Platform Workflow

This document outlines the end-to-end workflow of the Natural Language Deployment system.

## 1. Application Creation
- **User Action**: User provides a name, description, and repository URL.
- **System**: Registers the application in the database and initializes monitoring metrics.

## 2. Deployment Initiation
- **User Action**: User enters natural language instructions (e.g., "Deploy my Node.js app to production with a PostgreSQL database").
- **System**: 
    - Creates a new deployment record in `queued` status.
    - Triggers the asynchronous **AI Simulation Engine**.

## 3. Dynamic Generation Stage
- **Tech Stack Detection**: The system analyzes the repository and instructions to identify the runtime (e.g., Node.js, Python, Go).
- **Dockerfile Generation**: A custom, multi-stage `Dockerfile` is generated dynamically based on the detected stack.
- **CI/CD Pipeline Creation**: A `pipeline_config.yml` is generated to define build, test, and deploy stages.

## 4. Execution & Sandbox
- **Building**: The system simulates a container build process, providing real-time logs to the user.
- **Deploying**: The container is "pushed" to a virtual registry and deployed to the target environment (K8s/VPS).

## 5. Monitoring & Rollback
- **Metrics**: The system tracks live CPU and Memory usage.
- **Rollback**: If a deployment is unsatisfactory, the user can trigger a rollback, which restores the previous stable configuration and re-routes traffic.
