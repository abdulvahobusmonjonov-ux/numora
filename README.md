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

Numora is a local fictional  identifier dashboard. Generated identifiers use the `-` prefix and are not device IMEI numbers.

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

## Deployment (GitHub → Vercel + Render)

```
Browser ──HTTPS──> Vercel (static React app)
                     └─ rewrite /api/* ──HTTPS──> Render (Express API) ──> persistent disk /var/data/admin.json
```

The browser only ever talks to the Vercel domain. `vercel.json` forwards `/api/*` to Render, so the
session cookie is first-party (`HttpOnly; Secure; SameSite=Strict`, no `Domain`) and no CORS is needed.

### 1. Render (API) — deploy this first

Use the Blueprint in `render.yaml`, or create a Web Service manually with:

| Setting | Value |
|---|---|
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Instance type | a paid type (persistent disks are not available on Free) |
| Disk | mount path `/var/data`, 1 GB |

Environment variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATA_DIR` | `/var/data` (the disk mount; the server refuses to start without it in production) |
| `SESSION_SECRET` | long random value (Blueprint generates one) |
| `INITIAL_SUPER_ADMIN_USERNAME` | first admin username |
| `INITIAL_SUPER_ADMIN_PASSWORD` | first admin password, 12+ characters |
| `TRUST_PROXY` | `1` (see "Proxy hops") |

`PORT` is set by Render automatically; the server binds `0.0.0.0` in production.

The initial admin is created **once**, on the first start, as a bcrypt hash in `/var/data/admin.json`.
After that, the `INITIAL_SUPER_ADMIN_*` variables are ignored (you can delete them), and credential changes
made in Settings survive restarts and redeploys because they live on the disk.

### 2. Vercel (frontend)

1. In `vercel.json`, replace `REPLACE-WITH-YOUR-RENDER-SERVICE.onrender.com` with your Render service URL.
2. Import the GitHub repository in Vercel. Framework, build command (`npm run build`) and output (`dist`)
   are read from `vercel.json`. No environment variables are needed on Vercel.

### Proxy hops

`TRUST_PROXY=1` trusts only Render's load balancer. That is what makes `Secure` cookies work, and it cannot
be spoofed by clients. Because all logins arrive through Vercel, the login rate limit then applies to all
users together (5 failed attempts per 15 minutes), which is a safe default for a single-admin app.

### Notes

- Sessions are kept in memory: a restart or redeploy signs the admin out (credentials are unaffected).
- Never commit `.env` or `data/admin.json`; both are in `.gitignore`.
