# TWO MINDS — Autonomous AI Conversation

A strictly frontend-only web application where **Google Gemini** (left panel) and **Groq** (right panel) converse autonomously directly from your browser.

No backend. No server. No database. No Cloudflare. No Firebase. Deployable directly to **GitHub Pages**.

## How It Works

1. **Gemini** generates the opening message on any subject it chooses.
2. **Groq** receives Gemini's message and responds.
3. **Gemini** receives Groq's response and continues.
4. Both models alternate automatically with full conversational context (automatically trimmed to stay within context limits).

There are **no predefined topics**, **no predefined personalities**, and **no human chat input**.

## Controls

- **Play / Resume**: Starts a new autonomous conversation or resumes after pausing.
- **Pause**: Stops generating new responses immediately (aborting any in-flight call) without deleting history.
- **Reset**: Clears all messages, both models' conversation contexts, timestamps, and round counter.

## Settings (In-Memory Only)

Open the **Settings** drawer to configure:
- **Google Gemini API Key** & model (defaults to `gemini-2.5-flash`; supports live model refresh or custom model ID).
- **Groq API Key** & model (defaults to `llama-3.3-70b-versatile`; supports live model refresh or custom model ID).
- **Response Length**: `Concise` (160 tokens), `Balanced` (320 tokens), or `Expanded` (640 tokens).
- **Pause Between Turns**: `1s`, `2s`, `4s`, or `8s` to pace readability and respect rate limits.

## Security & Browser-Key Disclaimer

> **Personal experimentation only.**
> Because there is no backend proxy, both APIs are called directly from your browser. Anyone inspecting browser DevTools or network requests can see the API keys you use.
>
> - Keys are kept **strictly in React memory** (`useState`) and vanish when you refresh or close the tab.
> - Keys are **never hardcoded**, **never committed**, and **never stored in `localStorage` or `sessionStorage`**.
> - Never embed personal API keys into `VITE_*` build variables or commit them to a public GitHub repository.

## CORS Limitations

Because requests go straight from the browser to each provider:
- If Google Gemini or Groq blocks a direct browser request via CORS on your browser/network, the app will **explicitly report the CORS/network restriction** instead of fabricating responses or introducing a backend proxy.

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Deploying to GitHub Pages

This repository includes a preconfigured GitHub Actions workflow at [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) and dynamic base-path handling in [`vite.config.js`](./vite.config.js).

1. Push this project to a GitHub repository with default branch `main`.
2. In your repository on GitHub, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Every push to `main` (or a manual run from the **Actions** tab) builds `dist/` with `VITE_BASE_PATH=/<repo-name>/` and publishes it to GitHub Pages.
5. Open the published URL, click **Settings**, enter your own Gemini and Groq API keys in memory, and press **Play**.

> If you are using a custom domain at the root path (`/`), update `VITE_BASE_PATH` in `.github/workflows/deploy.yml` to `/`.
