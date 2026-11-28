# Companion Operations Console (`companion-admin`)

React + TypeScript + Vite + Tailwind CSS operations dashboard for monitoring your backend, Turso database, live logs, GGUF/HF model health, OTA model releases, and registered users.

## Run Locally

```powershell
cd H:\companion-admin
npm install
npm run dev
```

Open `http://localhost:3001`, enter your `ADMIN_API_KEY`, and click **Connect**.

## Production Build

```powershell
npm run build
```

Deploy `dist/` to **Vercel**, **Netlify**, or **Cloudflare Pages** (and add its URL to `ALLOWED_ORIGINS` on Render).
