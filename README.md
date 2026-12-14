# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

# Numora

Numora is a fictional test-code dashboard. Generated values use a configurable 9-digit prefix (default `866887046`) and a sequential 5-digit suffix; update the prefix and starting suffix in **Number Settings**. These demo values are not used to modify device identities.

## Local setup

1. Copy `.env.example` to `.env`.
2. Set all required environment variables:
   - `INITIAL_SUPER_ADMIN_USERNAME`: initial Super Admin username.
   - `INITIAL_SUPER_ADMIN_PASSWORD`: initial password, at least 12 characters recommended.
   - `SESSION_SECRET`: long random value used to sign the HttpOnly session cookie.
   - `PORT`: optional authentication server port; defaults to `3001`.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the React app and authentication server:

   ```bash
   npm run dev
   ```

The app runs through Vite and proxies `/api` requests to the local Express server.

## Credentials

The initial Super Admin is created once and stored as a bcrypt password hash in `data/admin.json`. Restarting the app does not reset changed credentials. Keep `.env` private and do not commit `data/admin.json`.

## Deployment (GitHub → Vercel + Render Free + Neon)

```
Browser ──HTTPS──> Vercel (static React app)
                     └─ rewrite /api/* ──HTTPS──> Render Free (Express API) ──TLS──> Neon PostgreSQL
```

Storage is chosen by `DATABASE_URL`: set → PostgreSQL (tables `super_admin` and `number_settings`,
created automatically on start); unset → JSON files in `./data` (local development and tests).

### 0. Neon (database) and one-time data import

1. Create a Neon project and copy its connection string (it ends in `?sslmode=require`).
2. Optional: copy your current local account and Number Settings into Neon. Set the URL **in the shell
   only** — never in `.env`, or local development would use the production database:

   ```powershell
   $env:DATABASE_URL = '<Neon connection string>'; npm run db:migrate; Remove-Item Env:DATABASE_URL
   ```

   This creates the tables and copies `data/admin.json` (bcrypt hash only) and `data/number-settings.json`
   into empty tables. It never overwrites rows that exist and never changes or deletes the JSON files, so it
   is safe to run again. If you skip it, Render creates the admin from `INITIAL_SUPER_ADMIN_*` on first start.

The browser only ever talks to the Vercel domain. `vercel.json` forwards `/api/*` to Render, so the
session cookie is first-party (`HttpOnly; Secure; SameSite=Strict`, no `Domain`) and no CORS is needed.

### 1. Render (API) — deploy this first

Use the Blueprint in `render.yaml`, or create a Web Service manually with:

| Setting | Value |
|---|---|
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Instance type | Free (no disk needed) |

Environment variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon connection string — secret, set in the dashboard (the server refuses to start in production without it or `DATA_DIR`) |
| `SESSION_SECRET` | long random value (Blueprint generates one) |
| `INITIAL_SUPER_ADMIN_USERNAME` | first admin username |
| `INITIAL_SUPER_ADMIN_PASSWORD` | first admin password, 12+ characters |
| `TRUST_PROXY` | `1` (see "Proxy hops") |

`PORT` is set by Render automatically; the server binds `0.0.0.0` in production.

If the database has no Super Admin, one is created **once**, on the first start, as a bcrypt hash in the
`super_admin` table. After that, the `INITIAL_SUPER_ADMIN_*` variables are ignored (you can delete them), and
credential changes made in Settings survive restarts and redeploys because they live in Neon.

Render Free sleeps after about 15 minutes without traffic; the first request afterwards takes a while to wake it.

### 2. Vercel (frontend)

1. In `vercel.json`, replace `REPLACE-WITH-YOUR-RENDER-SERVICE.onrender.com` with your Render service URL.
2. Import the GitHub repository in Vercel. Framework, build command (`npm run build`) and output (`dist`)
   are read from `vercel.json`. No environment variables are needed on Vercel.

### Proxy hops

`TRUST_PROXY=1` trusts only Render's load balancer. That is what makes `Secure` cookies work, and it cannot
be spoofed by clients. Because all logins arrive through Vercel, the login rate limit then applies to all
users together (5 failed attempts per 15 minutes), which is a safe default for a single-admin app.

### Notes

- Sessions are kept in memory: a restart, redeploy or Render Free sleep signs the admin out (credentials are unaffected).
- Never commit `.env`, `data/admin.json`, `data/number-settings.json` or a database URL; the files are in `.gitignore`.
- `npm test` uses JSON files in a temp folder and an in-memory Postgres emulator (pg-mem); it never needs `DATABASE_URL`.
