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

## Notes

- The name is a workspace label, not authentication. Anyone with access to the app can enter another name.
- Redis stores each person's tasks separately. The Compose setup enables append-only persistence in a named volume.
- Gemini is only called when extracting notes. Tasks can still be viewed and edited if the Gemini key is not configured.
- The `.env` file is local configuration; do not share or commit API keys.
