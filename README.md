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

### Render Environment Variables

For the included `render.yaml` Blueprint, open the `numora-api` Web Service in Render and go to **Environment**. Set or confirm the following variables. Render marks `sync: false` values for you to enter in its dashboard; never add real credentials to this README or to Git.

#### Required for the included Free-plan Blueprint

| Variable | Value / purpose | Where to get it |
|---|---|---|
| `NODE_ENV` | `production`; enables production cookie, host, and storage behavior. | Enter this exact value. The Blueprint sets it. |
| `DATABASE_URL` | PostgreSQL connection string used to persist the Super Admin and Number Settings. Required for this Blueprint; without it the app requires `DATA_DIR` on a persistent disk. | Create a PostgreSQL database (the documented setup uses Neon) and copy its connection string. Use the pooled connection string if the provider offers one, with `postgresql://` or `postgres://` and TLS enabled (Neon URLs normally include `?sslmode=require`). Add it as a secret in Render; do not paste it in GitHub or this file. |
| `SESSION_SECRET` | Random secret of at least 32 characters used to sign the session cookie. | Let the Blueprint generate it (`generateValue: true`). If entering manually, generate a fresh random value and keep it private. |
| `INITIAL_SUPER_ADMIN_USERNAME` | Username to create the first Super Admin if the database has no admin yet. | Choose a username 3–64 characters long using letters, numbers, `.`, `_`, or `-`. |
| `INITIAL_SUPER_ADMIN_PASSWORD` | Initial Super Admin password; only used if the database has no admin yet. It is stored as a bcrypt hash, not plain text. | Choose a unique password of at least 12 characters. Enter it as a secret in Render; do not commit it. |

The two `INITIAL_SUPER_ADMIN_*` values are required when bootstrapping a new database. Once a Super Admin exists, the server ignores them; changing them later does not change the stored account. If importing an existing admin with `npm run db:migrate`, the values are not needed for that existing account.

#### Optional or Render-provided variables

| Variable | When to set it | Value / source |
|---|---|---|
| `TRUST_PROXY` | Optional override. The Blueprint explicitly sets it; if omitted, production defaults to `1`. | Keep `1` for the standard Render proxy setup. See [Proxy hops](#proxy-hops) before changing it. |
| `DATA_DIR` | Alternative to `DATABASE_URL`, only when you attach a persistent disk. Not suitable for the included Free plan, which has no disk. | Set to the mounted disk path, such as `/var/data`, and ensure the disk is mounted there. The app stores JSON files in that directory. |
| `PORT` | Do not set manually for a normal Render Web Service. | Render supplies the listening port automatically. |
| `HOST` | Usually do not set. | The app defaults to `0.0.0.0` in production, as Render requires. |

The included Blueprint already sets `NODE_ENV`, `TRUST_PROXY`, and a generated `SESSION_SECRET`; enter `DATABASE_URL` and the initial Super Admin credentials when Render prompts for them. Do not configure both storage backends expecting them to sync: when `DATABASE_URL` is set, PostgreSQL is used and `DATA_DIR` is ignored.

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
