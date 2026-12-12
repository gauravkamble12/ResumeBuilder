# 🚀 ResumeAI — AI Interview Coach & 1-Page ATS Resume Builder

<div align="center">

![ResumeAI Banner](https://img.shields.io/badge/ResumeAI-Intelligent%20Career%20Copilot-6366F1?style=for-the-badge&logo=rocket&logoColor=white)

[![Node.js](https://img.shields.io/badge/Node.js-v18+-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express-v5.3-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-v19.3-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-v8.3-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%20v9-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Google Gemini](https://img.shields.io/badge/AI-Google%20Gemini%202.5%2F3.5-4285F4?style=flat-square&logo=google&logoColor=white)](https://ai.google.dev/)
[![Puppeteer](https://img.shields.io/badge/PDF-Puppeteer%20Headless-40B5A4?style=flat-square&logo=puppeteer&logoColor=white)](https://pptr.dev/)
[![License](https://img.shields.io/badge/License-ISC-blue?style=flat-square)](LICENSE)

<p align="center">
  <strong>Transform your job application workflow.</strong><br>
  Analyze job descriptions against your resume, identify critical skill gaps, simulate real interview questions with model answers, and generate <strong>strictly 1-page ATS-optimized resumes</strong> across 4 elite corporate templates.
</p>

[Explore Features](#-key-features) •
[System Architecture](#-system-architecture) •
[Quickstart Guide](#-quickstart-guide) •
[API Reference](#-api-reference) •
[Resume Templates](#-ats-resume-templates)

</div>

---

## 📖 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [ATS Resume Templates](#-ats-resume-templates)
- [System Architecture](#-system-architecture)
- [Tech Stack](#-tech-stack)
- [Directory Structure](#-directory-structure)
- [Quickstart Guide](#-quickstart-guide)
  - [Prerequisites](#prerequisites)
  - [Backend Setup](#1-backend-setup)
  - [Frontend Setup](#2-frontend-setup)
- [Environment Variables](#-environment-variables)
- [API Reference](#-api-reference)
  - [Authentication Endpoints](#authentication)
  - [Interview & Resume Endpoints](#interview--resume-reports)
- [Resilience & AI Model Fallback Strategy](#-resilience--ai-fallback-strategy)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🌟 Overview

**ResumeAI** is an end-to-end career copilot designed to bridge the gap between job seekers and Applicant Tracking Systems (ATS). Modern recruitment pipelines filter out up to 75% of qualified resumes before human eyes ever see them. 

ResumeAI solves this by:
1. **Evaluating Profile Match**: Computes a transparent 0–100% role compatibility score against target Job Descriptions (JDs).
2. **Surfacing Hidden Skill Gaps**: Highlights missing proficiencies prioritized by severity (`high`, `medium`, `low`).
3. **Coaching for Interviews**: Generates role-specific technical and behavioral questions accompanied by the interviewer's hidden intent and winning STAR-format model answers.
4. **Generating 1-Page ATS Resumes**: Synthesizes your experience using Google's XYZ formula (*"Accomplished [X] as measured by [Y], by doing [Z]"*) and exports single-page, pixel-perfect PDFs via headless Chromium.

---

## ✨ Key Features

### 🎯 1. AI-Driven Interview Intelligence
- **Match Score Engine**: Instant percentage calculation showing how well your background aligns with any technical JD.
- **Role-Specific Question Bank**:
  - **Technical Questions**: In-depth questions testing domain-specific concepts, algorithms, and system design.
  - **Behavioral Questions**: Situational questions mapped to leadership principles and team dynamics.
  - **Interviewer's Intent**: Unveils what the hiring committee is actually evaluating behind each prompt.
  - **Model Answers**: Outlines structured approaches and key talking points to formulate high-impact responses.
- **Personalized Day-Wise Preparation Roadmap**: Structured timeline (Day 1, Day 2, etc.) with concrete tasks to address your profile weaknesses prior to interview day.

### 📄 2. Strictly 1-Page ATS Resume Builder
- **Zero Page Spillover**: Tuned with CSS page sizing (`A4 portrait`, `margin: 8mm 10mm`) and strict content limits to guarantee the generated resume never runs onto a second page.
- **Google XYZ Metric Formulation**: Dynamically rewrites experience bullets to focus on quantifiable impact, percentages, cost reductions, and scaling numbers.
- **Live HTML Preview**: Inspect and review how your resume renders in real time directly from the dashboard before exporting.
- **Headless Chromium PDF Generation**: High-fidelity vector PDF generation powered by Puppeteer with print-exact typography and layout fidelity.

### 🛡️ 3. Enterprise-Grade Architecture & Resilience
- **JWT Cookie Authentication**: Stateless authentication using secure HTTP-only cookies with server-side token blacklisting on logout.
- **Resilient AI Pipeline**: Multi-model fallback chain cycling through Google Gemini models with exponential backoff and jitter to defeat rate limits (`429`) and server overload (`503`).
- **Strict Data Validation**: Validated via Zod and OpenAPI 3.0 schemas to prevent hallucinated structures or malformed responses.

---

## 🎨 ATS Resume Templates

Choose between 4 industry-tested, single-column templates engineered to pass leading ATS software (*Taleo, Workday, Greenhouse, Lever, iCIMS*):

| Template ID | Name | Target Role / Style | ATS Rating | Typography |
| :--- | :--- | :--- | :---: | :--- |
| `harvard` | **Harvard ATS Classic** *(Recommended)* | Universal standard preferred by FAANG, Fortune 500, and top investment firms. Clean dividers & standard reverse-chronology. | **99%** | Georgia / Serif |
| `modern` | **Silicon Valley Modern Tech** | Tailored for Software Engineers, Full-Stack Devs & Tech Startups. Features categorized skill blocks and crisp slate accents. | **98%** | Inter / Sans-Serif |
| `executive` | **Executive Minimalist** | Designed for Senior Engineers, Engineering Managers & Leadership. Includes a high-impact executive summary. | **99%** | Segoe UI / Clean |
| `compact` | **Clean High-Density ATS** | Optimized for candidates with extensive project portfolios, internships, and wide open-source contributions. | **97%** | Helvetica / Arial |

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend (React 19 + Vite)"]
        UI["User Interface"]
        AuthCtx["Auth Context & Cookies"]
        PreviewModal["Resume Preview & PDF Downloader"]
    end

    subgraph Server["Backend (Node.js + Express 5)"]
        Router["Express API Router"]
        AuthMW["Auth & Blacklist Middleware"]
        MulterMW["Multer File Parser"]
        AI_Svc["AI Service Engine"]
        Puppeteer_Svc["Puppeteer Headless Chromium"]
    end

    subgraph External["External Services & DB"]
        Gemini["Google Gemini AI API\n(gemini-2.5-flash / 3.5-flash)"]
        Mongo[("MongoDB Database\n(Users, Reports, Blacklist)")]
    end

    UI -->|"Submit Resume (PDF) + Job Description"| Router
    Router --> AuthMW
    AuthMW --> MulterMW
    MulterMW -->|"Extracted Text"| AI_Svc
    AI_Svc -->|"Structured Schema Prompt"| Gemini
    Gemini -->|"JSON Interview & Resume Data"| AI_Svc
    AI_Svc -->|"Save Report"| Mongo
    AI_Svc --> Router
    Router -->|"JSON Report"| UI

    UI -->|"Request PDF Export"| Router
    Router --> AI_Svc
    AI_Svc -->|"Rendered HTML"| Puppeteer_Svc
    Puppeteer_Svc -->|"Binary 1-Page A4 PDF Buffer"| Router
    Router -->|"attachment; filename=resume.pdf"| PreviewModal
```

---

## 💻 Tech Stack

### Frontend
- **Framework**: [React 19](https://react.dev/)
- **Bundler**: [Vite 8](https://vitejs.dev/)
- **Routing**: [React Router v8](https://reactrouter.com/)
- **Styling**: Modular [Sass (SCSS)](https://sass-lang.com/)
- **HTTP Client**: [Axios](https://axios-http.com/) (configured with credential cookies)

### Backend
- **Runtime & Server**: [Node.js](https://nodejs.org/) & [Express 5](https://expressjs.com/)
- **Database**: [MongoDB](https://www.mongodb.com/) with [Mongoose 9](https://mongoosejs.com/)
- **AI Core**: [@google/genai](https://www.npmjs.com/package/@google/genai) (Google Gemini Flash & Flash-Lite models)
- **PDF Extraction**: [pdf-parse](https://www.npmjs.com/package/pdf-parse)
- **PDF Generation**: [Puppeteer 25](https://pptr.dev/) (Headless Chromium)
- **Schema Validation**: [Zod 4](https://zod.dev/) & `zod-to-json-schema`
- **Security & Auth**: [jsonwebtoken](https://www.npmjs.com/package/jsonwebtoken), [bcryptjs](https://www.npmjs.com/package/bcryptjs), [cookie-parser](https://www.npmjs.com/package/cookie-parser), [cors](https://www.npmjs.com/package/cors)

---

## 📁 Directory Structure

```text
YT-GENAI/
├── Backend/
│   ├── .env                           # Backend environment variables
│   ├── package.json                   # Backend dependencies and scripts
│   ├── server.js                      # Application bootstrap & port listener
│   └── src/
│       ├── app.js                     # Express setup, middleware & route definitions
│       ├── config/
│       │   └── database.js            # MongoDB Mongoose connection with DNS fallback
│       ├── controller/
│       │   ├── auth.controller.js     # User registration, login, logout, getMe
│       │   └── interview.controller.js# Interview reports, previews, and PDF export
│       ├── middleware/
│       │   ├── auth.middleware.js     # JWT verification & token blacklist validation
│       │   └── file.middleware.js     # Multer in-memory storage for PDF uploads
│       ├── models/
│       │   ├── blacklist.model.js     # Token blacklist model for session invalidation
│       │   ├── interviewReport.models.js # Mongoose schema for reports & roadmaps
│       │   └── usermodel.js           # User schema with hashed passwords
│       ├── routes/
│       │   ├── auth.routes.js         # Authentication endpoints
│       │   └── interview.routes.js    # Interview & resume endpoints
│       └── services/
│           ├── ai.service.js          # Gemini calling, retries, fallbacks & PDF engine
│           └── resumeTemplates.js     # 4 ATS-compliant HTML/CSS resume template engines
├── Frontend/
│   ├── index.html                     # HTML root entry point
│   ├── package.json                   # Frontend dependencies and Vite scripts
│   ├── vite.config.js                 # Vite bundler configuration
│   └── src/
│       ├── App.jsx                    # Root component with Providers
│       ├── app.routes.jsx             # React Router route declarations
│       ├── main.jsx                   # React DOM hydration
│       ├── services/
│       │   └── api.js                 # Axios instance with baseUrl & credentials
│       └── features/
│           ├── auth/                  # Authentication slice (login, register, hook)
│           │   ├── auth.context.jsx
│           │   ├── auth.provider.jsx
│           │   ├── components/protected.jsx
│           │   ├── hooks/useAuth.js
│           │   ├── pages/Login.jsx & Register.jsx
│           │   └── services/auth.api.js
│           └── Interview/             # Interview and resume generation slice
│               ├── interview.context.jsx
│               ├── interview.provider.jsx
│               ├── hooks/useInterview.js
│               ├── pages/home.jsx     # JD & resume submission dashboard
│               ├── pages/interview.jsx# Interactive roadmap, QA & template preview
│               ├── services/interview.api.js
│               └── style/             # SCSS stylesheets for Home & Interview
└── README.md
```

---

## ⚡ Quickstart Guide

### Prerequisites
Make sure you have the following installed on your machine:
- **Node.js** (v18.0.0 or higher)
- **npm** or **yarn**
- **MongoDB** (A local instance or a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster)
- A **Google Gemini API Key** (Obtain from [Google AI Studio](https://aistudio.google.com/))

---

### 1. Backend Setup

1. Open your terminal and navigate to the backend directory:
   ```bash
   cd Backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file in the `Backend` directory:
   ```env
   PORT=3000
   MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/resumeai
   GOOGLE_GENAI_API_KEY=your_gemini_api_key_here
   JWT_SECRET=your_super_secret_jwt_key
   ```

4. Start the backend server in development mode (with Nodemon):
   ```bash
   npm run dev
   ```
   *The server will start at `http://localhost:3000`.*

---

### 2. Frontend Setup

1. Open a new terminal tab and navigate to the frontend directory:
   ```bash
   cd Frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   *The client app will be accessible at `http://localhost:5173`.*

4. Open your browser and navigate to `http://localhost:5173` to register your account and generate your first interview plan!

---

## 🔐 Environment Variables

### Backend Configuration (`Backend/.env`)

| Variable | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `PORT` | Optional | Port for Express server to listen on *(defaults to 3000)* | `3000` |
| `MONGO_URI` | **Yes** | MongoDB connection string (Atlas or local) | `mongodb+srv://...` |
| `GOOGLE_GENAI_API_KEY` | **Yes** | Google Gemini API key for structured content generation | `AIzaSy...` |
| `JWT_SECRET` | **Yes** | Secret salt for signing and verifying JSON Web Tokens | `32+ char random string` |

---

## 📡 API Reference

### Base URL
All API requests are served from `http://localhost:3000`.

### Authentication

| Method | Endpoint | Access | Description | Request Body |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user | `{ "username": "string", "email": "string", "password": "string" }` |
| `POST` | `/api/auth/login` | Public | Authenticate user & issue cookie | `{ "email": "string", "password": "string" }` |
| `GET` | `/api/auth/logout` | Public | Blacklist JWT & clear session cookie | *None* |
| `GET` | `/api/auth/get-me` | Private | Retrieve logged-in user profile | *Cookie: token* |

---

### Interview & Resume Reports

| Method | Endpoint | Access | Description | Parameters / Payload |
| :--- | :--- | :---: | :--- | :--- |
| `POST` | `/api/interview/` | Private | Analyze profile & generate report | `multipart/form-data`<br>• `jobDescription` (text)<br>• `selfDescription` (text)<br>• `resume` (PDF file, optional) |
| `GET` | `/api/interview/` | Private | Retrieve all saved user reports | *Cookie: token* |
| `GET` | `/api/interview/report/:interviewId` | Private | Get single report by ID | Path parameter: `interviewId` |
| `GET` | `/api/interview/resume/templates` | Private | List all available ATS templates | *Cookie: token* |
| `GET` | `/api/interview/resume/preview/:id` | Private | Render HTML preview for template | Query: `?template=harvard` (or `modern`, `executive`, `compact`) |
| `GET` | `/api/interview/resume/pdf/:id` | Private | Download strictly 1-page PDF | Query: `?template=harvard`<br>Returns: `application/pdf` |

---

## 🛡️ Resilience & AI Fallback Strategy

The Gemini API can experience high traffic spikes, resulting in HTTP `429 (Rate Limit)` or `503 (Model Overloaded)` responses. ResumeAI includes an industrial fallback system directly in [`ai.service.js`](file:///Backend/src/services/ai.service.js):

```mermaid
flowchart LR
    A["gemini-2.5-flash"] -->|"On 429/503 (Retry 2x with Exponential Backoff)"| B["gemini-3.5-flash-lite"]
    B -->|"Failover"| C["gemini-3.5-flash"]
    C -->|"Failover"| D["gemini-flash-lite-latest"]
```

1. **Exponential Backoff with Jitter**:
   - `backoffMs = 1200 * (2 ^ attempt) + randomJitter`
   - Retries up to 2 times per candidate model.
2. **Graceful Failover Down the Chain**:
   - If a model exhausts its retries, the engine automatically switches to the next model in the candidate list.
3. **Structured Output Enforcement**:
   - Every request is validated against strict JSON schemas via `zod-to-json-schema`, ensuring guaranteed response structure without markdown clutter.

---

## 🤝 Contributing

Contributions are welcomed! Follow these steps to contribute:

1. **Fork the Repository**
2. **Create a Feature Branch**:
   ```bash
   git checkout -b feature/AmazingFeature
   ```
3. **Commit your changes**:
   ```bash
   git commit -m "feat: Add new modern template"
   ```
4. **Push to the branch**:
   ```bash
   git push origin feature/AmazingFeature
   ```
5. **Open a Pull Request**

---

## 📄 License

This project is open-source and licensed under the **ISC License**. Feel free to use, customize, and extend it for your own career advancement and commercial applications.

---

<div align="center">
  <sub>Built with ❤️ using React, Express, Puppeteer & Google Gemini AI.</sub>
</div>
