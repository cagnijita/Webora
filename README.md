
<div align="center">

# Webora

### Turn your ideas into websites with AI.

An AI-powered website builder that transforms natural-language prompts into React projects. Preview, refine, publish, and export your projects from one workspace.

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-ESM-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?style=flat-square&logo=mongodb&logoColor=white)
![OpenRouter](https://img.shields.io/badge/AI-OpenRouter-7C3AED?style=flat-square)

</div>

---

## Overview

Webora is an AI-powered website builder designed to simplify website development. Users can describe their ideas in natural language, generate React projects using AI, preview the results, and refine their websites through an integrated AI chat interface.

## Features

- **AI Website Generation** – Generate React websites using natural-language prompts.
- **Live Preview** – Preview generated websites directly in the builder.
- **AI Chat** – Modify and refine projects through conversational AI.
- **Project Management** – Create, access, and manage saved projects.
- **Code Explorer** – Browse and inspect generated project files.
- **Publish Projects** – Make completed projects publicly accessible.
- **ZIP Export** – Download generated source code.
- **Authentication** – User registration and secure login.

## Tech Stack

| Frontend | Backend | AI & Tools |
|---|---|---|
| React 19 | Node.js | Vercel AI SDK |
| Vite | Express 5 | OpenRouter |
| React Router | MongoDB & Mongoose | Zod |
| Tailwind CSS 4 | JWT & bcrypt | Babel Parser |
| Axios | Cookie Parser & CORS | p-map |
| Sandpack | | |

## Getting Started

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/)
- npm
- [MongoDB](https://www.mongodb.com/) (local or Atlas)
- [OpenRouter API Key](https://openrouter.ai/)

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/cagnijita/Webora.git
cd Webora
```

**2. Install dependencies**

Frontend:

```bash
cd client
npm install
```

Backend (open a separate terminal from the project root):

```bash
cd server
npm install
```

**3. Configure environment variables**

Create a `.env` file inside the `server` directory:

```env
PORT=PORT_NUMBER
NODE_ENV=development

MONGODB_URI=YOUR_MONGO_URI

JWT_SECRET=your_JWT_secret

OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=openrouter_model

ORIGINS=http://localhost:5173
```

If your backend runs on a different origin, create `client/.env`:

```env
VITE_BASE_URL=http://localhost:3000
```

**4. Run the application**

Start the backend:

```bash
cd server
npm run dev
```

Start the frontend in another terminal:

```bash
cd client
npm run dev
```

Open the local URL provided by Vite:

```text
http://localhost:5173
```

## Available Scripts

| Directory | Command | Description |
|---|---|---|
| Client | `npm run dev` | Start development server |
| Client | `npm run build` | Build for production |
| Client | `npm run preview` | Preview production build |
| Client | `npm run lint` | Run Oxlint |
| Server | `npm run dev` | Start backend with Nodemon |
| Server | `npm start` | Start backend |

## Project Structure

```text
Webora/
├── client/
│   └── src/
│       ├── api/
│       ├── assets/
│       ├── components/
│       ├── context/
│       ├── pages/
│       └── utils/
│
└── server/
    ├── config/
    ├── controllers/
    ├── middleware/
    ├── models/
    ├── routes/
    ├── services/
    └── server.js
```

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Backend server port |
| `NODE_ENV` | Application environment |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT authentication secret |
| `OPENROUTER_API_KEY` | OpenRouter API key |
| `OPENROUTER_MODEL` | AI model identifier |
| `AI_MAX_CONCURRENCY` | Concurrent AI generation limit |
| `ORIGINS` | Allowed frontend origins |

> **Note:** Never commit your `.env` files or expose API keys and secrets publicly.

---

<div align="center">

**Webora** · Built with React, Node.js & AI.

</div>
