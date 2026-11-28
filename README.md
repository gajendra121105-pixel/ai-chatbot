# Noir

A monochrome AI chat app with a softly animated 3D orb, a one-time typed welcome title, and a responsive chat workspace. The browser talks only to this app's server; the Gemini API key stays on the server.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
```

Copy `.env.example` to `.env` and add a Google AI Studio API key:

```dotenv
# Paste the key created in Google AI Studio after the equals sign.
GOOGLE_AI_API_KEY=your_google_ai_studio_key
```

The server reads `GOOGLE_AI_API_KEY` from its environment in `src/server/ai/google-ai.js`. Do not add the key to frontend files or commit `.env`. For Render, add the key under **Dashboard → your service → Environment** using the same variable name.

Run the API server and the Vite UI in separate terminals:

```sh
npm run dev:server
npm run dev
```

Open the Vite URL printed in the second terminal. The Vite dev server proxies `/api` requests to the local Express server. Create a production build and serve it with:

```sh
npm run build
npm start
```

The API is stateless: `POST /api/chat` accepts the conversation and reply style with each request; conversation history stays in the browser. `GET /healthz` is the deployment health check. Without `GOOGLE_AI_API_KEY`, the UI still works and the API returns a clear configuration error.

## Deploy on Render with Docker

Push this project to GitHub, create a new **Blueprint** in Render, and select the repository. Render reads `render.yaml` and builds the production Docker image. Add `GOOGLE_AI_API_KEY` in the service's Environment settings when prompted. The container listens on Render's `PORT` (default `10000`), serves the built UI and API together, and exposes `/healthz` for health checks.

You can also build and run the image locally:

```sh
docker build -t noir-ai-chat .
docker run --rm -p 10000:10000 -e GOOGLE_AI_API_KEY=your_key noir-ai-chat
```

## Checks

```sh
npm test
npm run build
```
