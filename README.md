# KnowYourClass
An AI-powered web app to retrieve student information and summarize their performance to help you, as a professor, to Know Your Class.

## Features & Usage
The application provides a dashboard to view student performance metrics and AI-generated summaries. 
To use the application, you must configure your profile:
1. Log into the webapp.
2. Navigate to your profile settings.
3. Update your profile with your **Canvas Access Token** and **Canvas Institution URL** (e.g., `https://psu.instructure.com`). You can generate an access token from your Canvas account settings.
4. Once your profile is updated, the app will sync with Canvas to retrieve your courses and student information.

## API Endpoints

The backend is built with modular REST APIs. These can be easily integrated into any frontend application (Web, iOS, Android). Note: almost all endpoints (except registration and login) require an Authorization header with a valid Bearer token.

### Authentication (`/auth`)
*   `POST /auth/register` - **Inputs:** `username`, `email`, `password`. **Outputs:** User profile object.
*   `POST /auth/login` - **Inputs:** `username`, `password`. **Outputs:** JSON payload containing `access_token` and an `httpOnly` refresh token cookie.
*   `POST /auth/refresh` - **Inputs:** Refresh token cookie. **Outputs:** New `access_token`.
*   `PATCH /auth/canvas` - **Inputs:** `canvas_base_url`, `canvas_access_token`. **Outputs:** Updated user object.
*   `POST /auth/logout` - Clears the session cookie.
*   `GET /auth/me` - Returns the currently authenticated user's profile.

### Canvas Proxy (`/canvas`)
*   `GET /canvas/courses` - **Outputs:** List of the current professor's active Canvas courses.
*   `GET /canvas/courses/{course_id}/enrollments` - **Outputs:** List of active student enrollments for the specified course.

### Students (`/students`)
*   `GET /students/list` - **Inputs:** `course_id`, pagination limit/skip. **Outputs:** List of cached student records from the database.
*   `GET /students/summary` - **Inputs:** `name`, `course_id`, `summary_type` (detailed/concise), `llm_provider`. **Outputs:** AI-generated student summary (or cached version).
*   `GET /students/{user_id}` - **Inputs:** `course_id`, `summary_type`, `llm_provider`. **Outputs:** Summary mapped to a specific Canvas User ID.
*   `POST /students/{user_id}/cache` - **Inputs:** Student details and raw Canvas data payload. **Outputs:** Saved database cache record.
*   `PATCH /students/{user_id}/cache` - **Inputs:** Partial update payload. **Outputs:** Updated cache record.
*   `DELETE /students/{user_id}/cache` - **Inputs:** `course_id`. **Outputs:** Success payload.
*   `POST /students/{user_id}/generate-question` - **Inputs:** `course_id`, `llm_provider`. **Outputs:** An AI-generated, personalized question string for the student based on 'taught' class concepts.
*   `POST /students/{user_id}/question-metrics` - **Inputs:** `question` string. **Outputs:** Relevance scores mapping the generated question to taught document topics.

### Bulk Operations (`/students`)
*   `POST /students/bulk-populate/{course_id}` - **Outputs:** SSE (Server-Sent Events) stream providing real-time backend updates on fetching & summarizing students for an entire class.
*   `POST /students/bulk-populate-batched/{course_id}` - **Outputs:** SSE stream for bulk population using grouped/batched LLM processing.
*   `POST /students/bulk-populate/stop/{run_id}` - **Outputs:** Status confirming an active bulk summary loop has successfully been stopped.

### Documents (`/documents`)
*   `POST /documents/` - **Inputs:** Multipart File upload (PDF/Text/Image), `llm_provider`. **Outputs:** Extracted text converted into AI-summarized pedagogical topics.
*   `GET /documents/` - **Inputs:** Pagination skip/limit. **Outputs:** List of uploaded teaching documents.
*   `PATCH /documents/{doc_id}` - **Inputs:** Document status updates (e.g., marking as `TAUGHT`). **Outputs:** Updated document.
*   `DELETE /documents/{doc_id}` - **Outputs:** Deletion success confirmation.

### Health & Meta
*   `GET /` - **Outputs:** API structure, routes, and environment info.
*   `GET /health` - **Outputs:** Server liveness timestamp.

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
