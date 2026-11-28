# Aira — Operations Console (Admin)

Web-based operations dashboard for **Aira - Mental Support Companion**. Connects to the Aira FastAPI backend (`/admin/*`) to monitor live server health, inspect activity logs, view usage analytics, manage OTA on-device GGUF models, test the Cloud LLM fallback, and administer user accounts.

---

## Features

- **Overview & System Health:** Live backend status, database engine (`turso` / `sqlite` / `postgres`), active LLM provider, user/message/mood/journal counts, and one-click Cloud LLM fallback tester (`POST /admin/test-llm`).
- **Live Activity Logs:** Real-time stream from `GET /admin/logs` with level filters (`all`, `info`, `warn`, `error`), search, auto-refresh, and log clear.
- **Analytics:** Mood distribution breakdown, recent activity windows, and growth metrics from `GET /admin/analytics`.
- **OTA Model Registry:** Publish new GGUF model versions, switch the active model served to mobile clients, run upstream URL health checks (`GET /admin/model-health`), and remove obsolete versions.
- **User Administration:** Searchable user table with per-user record counts, password reset (`POST /admin/users/{id}/reset-password`), data purge (`DELETE /admin/users/{id}/data`), and CSV export (`aira-users-YYYY-MM-DD.csv`).
- **Connection Drawer:** Enter the Backend URL and `X-Admin-Key` manually in the browser (`sessionStorage` only — automatically cleared when you close the tab, never baked into the bundle or committed to source).

---

## Tech Stack

- **Framework:** React 19 (`^19.1.0`), TypeScript (`~5.8.3`), Vite (`^6.3.5`)
- **Styling & Icons:** Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **Design System:** Warm Obsidian dark UI matching the Aira mobile app

---

## Project Structure

```text
companion-admin/
├── index.html          # Document shell (title: "Aira — Operations Console")
├── package.json        # Scripts & dependencies
├── vite.config.ts      # Vite + Tailwind v4 configuration
├── tsconfig.json       # TypeScript config
├── public/
│   └── favicon.svg     # Mineral-teal concentric orb favicon
└── src/
    ├── main.tsx        # React entry point
    ├── index.css       # Tailwind v4 imports & theme tokens
    ├── api.ts          # Typed Admin API client (default Render URL + X-Admin-Key)
    └── App.tsx         # Dashboard layout, tabs, modals, tables, and live polling
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- Running Aira backend (defaults to `https://aira-mental-support-companion-app.onrender.com`) and your `ADMIN_API_KEY`.

### Install & Run Locally

```bash
npm install
npm run dev
```

Opens on `http://localhost:3001`. Enter your `ADMIN_API_KEY` in the sidebar connection panel to authenticate.

### Production Build & Preview

```bash
npm run build
npm run preview
```

`npm run build` runs `tsc -b` followed by `vite build`, outputting static assets to `dist/` ready for deployment.

---

## Deploying to Vercel

This repo includes a pre-configured `vercel.json` (Vite build, SPA rewrite, `noindex` & security headers).

1. Push `companion-admin` to GitHub and import it in **Vercel** (or run `npx vercel --prod` from this folder).
2. Optional: set `VITE_BACKEND_URL` in Vercel **Project Settings → Environment Variables** if you ever change your backend URL (defaults to `https://aira-mental-support-companion-app.onrender.com`).
3. **Important (CORS):** Copy your live `https://<project>.vercel.app` URL and add it to the `ALLOWED_ORIGINS` environment variable on **Render** (comma-separated) so the browser can call the backend API.

---

## Related Repositories

- **Mobile App:** `companion-mobile` (Expo / React Native + `llama.rn`)
- **Backend API:** `companion-backend` (FastAPI + Turso + Hugging Face Space LLM)
