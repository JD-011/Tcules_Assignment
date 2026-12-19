# Followthrough

Turn meeting notes into trackable action items with a small React and Express app. Tasks are stored in Redis and grouped by the name entered on the welcome screen. Gemini extracts the task, owner, and deadline when those details are present in the notes.

## Get started

1. Install Node.js 20 or newer and Docker Desktop.
2. Add your Gemini API key to `GEMINI_API_KEY` in `.env`. Create a key in [Google AI Studio](https://aistudio.google.com/apikey). The model defaults to `gemini-3.8-flash`; change `GEMINI_MODEL` if needed.
3. Start Redis:

   ```sh
   docker compose up -d
   ```

4. Install dependencies and start the app:

   ```sh
   npm install
   npm run dev
   ```

5. Open the Vite URL shown in the terminal (usually `http://localhost:5173`).

The API is available at `http://localhost:3001`. To build the frontend and serve it through Express, run `npm run build` and then `npm start`.

## Deploy

The production setup uses Vercel for the React frontend, Render for the Express API, and a managed Redis provider such as Upstash. The API remains a normal Node service; Vercel serves only the static frontend.

### 1. Create a managed Redis database

Create a Redis database and copy its TLS connection URL (typically `rediss://...`). The API uses the Node Redis client and expects this connection URL, not a REST token.

### 2. Deploy the API on Render

1. Connect this GitHub repository to Render and create a Blueprint from the repository's `render.yaml`.
2. When prompted, enter `REDIS_URL` and `GEMINI_API_KEY` in Render's dashboard. Do not put these secrets in GitHub or Vercel.
3. Wait for the service to deploy and note its URL, for example `https://followthrough-api.onrender.com`.
4. In the Render service's environment settings, update `FRONTEND_ORIGINS` to the exact Vercel site origin (for example `https://followthrough.vercel.app`, with no trailing slash). Include additional Vercel preview origins only if needed, comma-separated, then redeploy.

The API health check is available at `/api/health`.
The Blueprint requests Render's Free web-service plan. Free services can spin down when idle, so the first request after inactivity may take a while.

### 3. Deploy the frontend on Vercel

1. Import the same repository into Vercel.
2. Keep the Root Directory at the repository root. The root `vercel.json` configures the install command, build command, and `client/dist` output directory.
3. Add `VITE_API_URL` to the Vercel project's Production and Preview environment variables. Set it to the Render API URL with no trailing slash.
4. Deploy the Vercel project. If you change `VITE_API_URL`, create a new deployment for the change to take effect.

`VITE_API_URL` is public frontend configuration; never put API keys or Redis credentials in a `VITE_` variable. The local Vite proxy remains enabled for local development.

## Notes

- The name is a workspace label, not authentication. Anyone who can reach the public API can use another name to access that workspace; do not store confidential notes until authentication is added.
- Redis stores each person's tasks separately. The Compose setup enables append-only persistence in a named volume.
- Gemini is only called when extracting notes. Tasks can still be viewed and edited if the Gemini key is not configured.
- The `.env` file is local configuration; do not share or commit API keys.
