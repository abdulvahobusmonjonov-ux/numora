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

## Deployment (GitHub → Vercel + Neon)

```
Browser ──HTTPS──> Vercel ─┬─ static React app (dist/, built by Vite)
                           └─ /api/* ──rewrite──> Vercel Function api/index.js (Express) ──TLS──> Neon PostgreSQL
```

- The whole Express API runs as **one Vercel Function**, `api/index.js`. It exports a request handler and never
  calls `app.listen()`. `vercel.json` rewrites every `/api/<path>` to that function (passing `<path>` as
  `?__path=`, which `server/vercelHandler.js` turns back into the original URL before Express routes it).
- The frontend calls relative URLs (`/api/...`), so browser, cookie and API share one domain: no CORS, and the
  session cookie is first-party (`HttpOnly; Secure; SameSite=Strict`).
- Everything lives in Neon: tables `super_admin`, `number_settings` and `user_sessions` (login sessions). Tables
  are created if missing on the first request of each function instance; existing rows are never reset.
  Sessions are stored in PostgreSQL, so a login stays valid across function instances and redeploys.
- Locally nothing changes: `npm run dev` starts Vite and `server/index.js` (with `app.listen`). Without
  `DATABASE_URL` it uses `./data/*.json`; with `DATABASE_URL` it uses that database.

### 1. Neon

Use the existing Neon project; nothing is reset. Copy its **pooled** connection string (host contains
`-pooler`, URL ends in `?sslmode=require`). To copy a local account and settings into an *empty* database
once, see `npm run db:migrate` (it never overwrites existing rows).

### 2. Vercel environment variables

Project → Settings → Environment Variables. Never put these values in Git.

| Variable | Environments | Notes |
|---|---|---|
| `DATABASE_URL` | Production (and Preview, if you use previews) | Neon pooled connection string. Secret. Preview deployments share the same database unless you give Preview a separate Neon branch. |
| `SESSION_SECRET` | Production, Preview | Random, 32+ characters. Changing it signs everyone out. |
| `INITIAL_SUPER_ADMIN_USERNAME` | Production (only if the database has no admin yet) | Ignored once a Super Admin exists. |
| `INITIAL_SUPER_ADMIN_PASSWORD` | Production (only if the database has no admin yet) | 12+ characters, max 72 bytes; stored only as a bcrypt hash. Can be removed after the first start. |

Not needed: `NODE_ENV` (Production/Preview deployments automatically use production settings), `TRUST_PROXY`
(defaults to 1 hop, Vercel's proxy), `PORT`, `HOST`, `DATA_DIR`.

### 3. Deploy from GitHub

1. Commit and push to `main`.
2. In Vercel: Add New → Project → import the GitHub repository. Framework, install command
   (`npm ci --include=dev --include=optional`), build (`npm run build`) and output (`dist`) come from `vercel.json`.
3. Add the environment variables above, then deploy (or redeploy after adding them).

### 4. Verify

1. `https://<your-app>.vercel.app/api/health` → `{"status":"ok","adminConfigured":true}`.
2. Log in, reload the page (still logged in), log out (logged out).
3. Settings: change the password; other sessions are signed out, the current one stays.
4. Number Settings: save; Generator shows `DEMO-…` codes continuing from the saved number.
5. Function logs (Vercel → Deployments → Functions) show no `[api] Startup failed` lines.

### Notes

- The login rate limiter counts per function instance (memory), so on Vercel the limit is per instance, not global.
- Never commit `.env`, `data/admin.json`, `data/number-settings.json` or a database URL; the files are in `.gitignore`.
- A `DATABASE_URL` in your local `.env` makes `npm run dev` use that database — use a separate Neon branch for
  local work, not production.
- `npm test` uses JSON files in a temp folder and an in-memory Postgres emulator (pg-mem); it never needs `DATABASE_URL`.
- `render.yaml` is no longer used by this setup.
