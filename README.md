# KnowYourClass
An AI-powered web app to retrieve student information and summarize their performance to help you, as a professor, to Know Your Class.

## Features & Usage
The application provides a dashboard to view student performance metrics and AI-generated summaries. 
To use the application, you must configure your profile:
1. Log into the webapp.
2. Navigate to your profile settings.
3. Update your profile with your **Canvas Access Token** and **Canvas Institution URL** (e.g., `https://psu.instructure.com`). You can generate an access token from your Canvas account settings.
4. Once your profile is updated, the app will sync with Canvas to retrieve your courses and student information.

## Environment Setup

We recommend using Conda to manage your environment. This will isolate both Python (specifically version **12.12**) and Node.js (`npm`) dependencies.

### 1. Create and Activate the Conda Environment
To ensure you can get all required libraries, you should check the `conda-forge` channel.

```bash
# Prioritize the conda-forge channel for packages
conda config --add channels conda-forge

# Create a new environment with Python 12.12 and Node.js (which includes npm)
conda create -n knowyourclass python=12.12 nodejs -c conda-forge

# Activate the environment
conda activate knowyourclass
```

### 2. Backend Setup (FastAPI)
The backend is built with FastAPI and uses a database (SQLite locally or PostgreSQL for production).

```bash
# Navigate to the backend directory
cd backend

# Install the required Python dependencies
pip install -r requirements.txt

# Create your .env file
cp .env.example .env
```
Edit the `.env` file and provide the required API keys (e.g., `COHERE_API_KEY`, `SECRET_KEY`, etc.).

**Run the backend server:**
```bash
uvicorn app.main:app --reload
```

### 3. Frontend Setup (React/Vite)
The frontend dashboard is built with React, Vite, and Tailwind CSS.

```bash
# Open a new terminal or tab (ensure your conda environment is activated)
conda activate knowyourclass

# Navigate to the dashboard directory
cd dashboard

# Install dependencies using npm (provided by the conda environment)
npm install

# Start the development server
npm run dev
```

The frontend will typically be accessible at `http://localhost:5173` and the backend at `http://localhost:8000`. You can visit the frontend URL in your browser to start using KnowYourClass!
