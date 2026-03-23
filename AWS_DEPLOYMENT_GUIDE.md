# AWS Deployment Guide for KnowYourClass

This document provides step-by-step instructions to deploy your FastAPI backend and React (Vite) frontend to AWS. It covers servers, database migration (SQLite to PostgreSQL), Secrets Manager, and Storage.

---

## 1. Database: AWS RDS (PostgreSQL)

Your backend currently uses SQLite, which is great for local development but not suitable for production. We will use AWS Relational Database Service (RDS) to host a PostgreSQL database.

### Step-by-step Setup
1. Go to the **RDS Console** in AWS.
2. Click **Create database**.
3. Choose **Standard create** > **PostgreSQL**.
4. Choose the **Free tier** or **Production** template depending on your needs.
5. In **Settings**:
   - Set **DB instance identifier** (e.g., `knowyourclass-db`).
   - Set **Master username** (e.g., `postgres`) and a strong **Master password**.
6. Under **Connectivity**, ensure **Public access** is set to **No** (best practice). Your backend will connect to it from within the AWS VPC.
7. Click **Create database**. Once created, note the **Endpoint**, **Port** (5432), username, and password.

### Code Updates for PostgreSQL
Your SQLAlchemy setup is already written intelligently to ignore SQLite-specific pragmas when connecting to PostgreSQL. You only need to make two changes:

1. **Add PostgreSQL Driver:**
   Add `psycopg2-binary` to your `backend/requirements.txt`:
   ```text
   fastapi
   uvicorn
   sqlalchemy
   psycopg2-binary
   pydantic-settings
   # ... other existing dependencies
   ```

2. **Update Environment Variable:**
   Locate where you define your environment variables (in AWS Secrets Manager or App Runner) and set the `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql://<MasterUsername>:<MasterPassword>@<RDSEndpoint>:5432/<DatabaseName>
   ```

---

## 2. Secrets Management: AWS Secrets Manager

Hardcoding secrets (like `SECRET_KEY`, `COHERE_API_KEY`, and `CANVAS_ACCESS_TOKEN`) is a security risk.

### Step-by-step Setup
1. Go to **AWS Secrets Manager** > **Store a new secret**.
2. Select **Other type of secret**.
3. Add key/value pairs for all environment variables from your backend `.env` file:
   - `DATABASE_URL` (Your new RDS connection string)
   - `CANVAS_BASE_URL`
   - `CANVAS_ACCESS_TOKEN`
   - `COHERE_API_KEY`
   - `SECRET_KEY`
   - `APP_ENV` (Set to `production`)
4. Name the secret (e.g., `knowyourclass/prod/backend`).
5. Save the secret. Your backend server will fetch these secrets at deployment runtime.

---

## 3. Backend Server: AWS App Runner

AWS App Runner is the easiest way to deploy a containerized FastAPI application without managing EC2 instances.

### Option A: Via GitHub (Simplest)
1. Push your code to a GitHub repository.
2. Go to **AWS App Runner** > **Create service**.
3. Select **Source code repository** and connect your GitHub account.
4. Select the repository and the branch.
5. In **Build settings**, configure the deployment:
   - **Runtime**: Python 3.12 (or your specific version).
   - **Build command**: `pip install -r backend/requirements.txt`
   - **Start command**: `uvicorn app.main:app --host 0.0.0.0 --port 8080 --proxy-headers`
   - **Port**: 8080
6. Under **Environment variables**, you can either reference your Secrets Manager secret (requires setting up IAM roles) or paste the sensitive values directly.
7. Click **Deploy**. App Runner will provide a secure HTTPS URL for your API.

### Option B: Via Docker

If you need more control over your environment, you can containerize your application and deploy it via AWS Elastic Container Registry (ECR). I have added a `Dockerfile` and `.dockerignore` to your `backend/` directory.

#### Step 1: Create an ECR Repository
1. Go to the **Amazon ECR Console** > **Repositories**.
2. Click **Create repository**.
3. Choose **Private** and enter a repository name (e.g., `knowyourclass-backend`).
4. Keep the default settings and click **Create repository**.
5. Once created, click on your repository name and click the **View push commands** button in the top right.

#### Step 2: Build and Push your Docker Image
1. Ensure Docker is running on your machine and you have the AWS CLI installed and configured (`aws configure`).
2. Follow the 4 commands provided in the **View push commands** modal. They will look something like this (to be run from your `backend/` folder):
   - Authenticate Docker: `aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <aws_account_id>.dkr.ecr.<region>.amazonaws.com`
   - Build Image: `docker build -t knowyourclass-backend .`
   - Tag Image: `docker tag knowyourclass-backend:latest <aws_account_id>.dkr.ecr.<region>.amazonaws.com/knowyourclass-backend:latest`
   - Push Image: `docker push <aws_account_id>.dkr.ecr.<region>.amazonaws.com/knowyourclass-backend:latest`

#### Step 3: Deploy to AWS App Runner via Docker
1. Go to **AWS App Runner** > **Create service**.
2. Select **Container registry** > **Amazon ECR**.
3. Browse and select your `knowyourclass-backend` image repository and the `latest` image tag.
4. For **Deployment settings**, choose **Manual** (or Automatic if you prefer App Runner to redeploy on every ECR push).
5. Choose **Create a new service role** (or select an existing App Runner ECR Access Role) so App Runner has permission to read from ECR.
6. In **Service settings**:
   - Set **Service name** (e.g., `knowyourclass-api`).
   - Under **Port**, set it to `8080` (this matches the `EXPOSE` instruction in our `Dockerfile`).
7. Under **Environment variables**, input your secrets as described in the "Secrets Management" section, or link to Secrets Manager.
8. Click **Next**, review the configuration, and click **Create and deploy**.

---

## 4. Frontend Server: AWS Amplify

AWS Amplify is highly recommended for React (Vite) applications as it natively handles global CDN distribution (CloudFront) and storage (S3).

### Step-by-step Setup
1. Open the **AWS Amplify Console**.
2. Click **New app** > **Host web app**.
3. Connect your GitHub repository and select the target branch.
4. Point the app root directory to `dashboard/` if asked.
5. Amplify will auto-detect Vite. Ensure the build settings look like this:
   ```yaml
   version: 1
   applications:
     - appRoot: dashboard
       frontend:
         phases:
           preBuild:
             commands:
               - npm ci
           build:
             commands:
               - npm run build
         artifacts:
           baseDirectory: dist
           files:
             - '**/*'
         cache:
           paths:
             - node_modules/**/*
   ```
6. **Environment Variables**: Add your frontend environment variables in the Amplify Console under App settings > Environment variables.
   - `VITE_API_URL` (Set this to your newly generated AWS App Runner backend URL).
   - `VITE_CANVAS_URL`
   - `VITE_CANVAS_TOKEN` (Note: Consider moving API calls that require this token directly to the backend to avoid exposing it to the client).
7. Save and deploy. Amplify will automatically build and assign a global HTTPS URL.

---

## 5. File Storage: Amazon S3 (Optional)

If your app eventually needs to store user-uploaded files, media, or heavy document caches.

### Step-by-step Setup
1. Go to the **S3 Console** > **Create bucket**.
2. Name it uniquely (e.g., `knowyourclass-media-assets`).
3. Leave **Block all public access** checked to keep files secure.
4. Create the bucket.
5. In your backend, you can use the `boto3` Python library to generate "presigned URLs". This allows the React frontend to temporarily securely download or upload files directly to/from S3 without passing them through the FastAPI backend.
