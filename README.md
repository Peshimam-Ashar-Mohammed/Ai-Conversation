# TWO MINDS — Autonomous AI Conversation

A strictly frontend-only web application where **Google Gemini** (left panel) and **Groq** (right panel) converse autonomously directly from your browser.

- **Live Site:** [https://peshimam-ashar-mohammed.github.io/Ai-Conversation/](https://peshimam-ashar-mohammed.github.io/Ai-Conversation/)
- **Repository:** [https://github.com/Peshimam-Ashar-Mohammed/Ai-Conversation](https://github.com/Peshimam-Ashar-Mohammed/Ai-Conversation)

No backend. No server. No database. No Cloudflare. No Firebase. No serverless functions. Deployed exclusively through **GitHub Pages**.

---

## How It Works

1. **Model 1** generates the opening message on any subject it chooses.
2. **Model 2** receives Model 1's message and responds.
3. **Model 1** receives Model 2's response and continues.
4. Both models alternate automatically with full conversational context (trimmed automatically to stay within context limits).

There are **no predefined topics**, **no predefined personalities**, and **no human chat input**.

## Controls

- **Play / Resume** — Starts a new autonomous conversation or resumes after pausing (or after resolving an error). Never hides or leaves the page.
- **Pause** — Stops generating new responses immediately (aborting any in-flight call) without deleting conversation history.
- **Reset** — Clears all messages, both models' conversation contexts, timestamps, and the round counter.
- **Speed (`1×` / `2×` / `4×` / `MAX`)** — Click the **Speed** button to cycle faster turn pacing (`2000ms` → `1000ms` → `350ms` → `100ms`), or pick a speed preset directly.
- **Next Now** — Immediately skips the countdown timer between turns to trigger the next model response.

## Single-Page API Key Configuration (In-Memory Only)

Everything stays visible on **one single page** with just **Model 1** and **Model 2** — no manual model selection required. Each slot automatically detects the provider from the key prefix and picks a working default model:
- **Google Vertex AI Express Mode (`AQ.…`)** — calls `aiplatform.googleapis.com` (with fallback to `generativelanguage.googleapis.com`).
- **Google Gemini AI Studio (`AIza…`)** — calls `generativelanguage.googleapis.com` (with fallback to `aiplatform.googleapis.com`).
- **Groq (`gsk_…`)** — calls `api.groq.com/openai/v1/chat/completions`.
- **OpenRouter (`sk-or-…`)** — calls `openrouter.ai/api/v1/chat/completions`.
- **OpenAI (`sk-…`)** — calls `api.openai.com/v1/chat/completions`.
- **Reply Length** — Defaults to `Short` (110 tokens max, 1–2 short sentences so replies finish cleanly without hitting rate limits), plus `Normal` (200 tokens) and `Longer` (320 tokens).

## Safeguards Built In

- In-flight mutex (`inFlightRef`), run generation ID, and `AbortController` prevent duplicate simultaneous API calls and discard stale responses after Pause/Reset.
- Context window trimming keeps up to 14 recent messages / ~1,800 estimated tokens to minimize token usage and reduce rate-limit errors.
- Disables hidden thinking tokens on `gemini-2.5-flash*` so short replies aren't consumed by reasoning overhead.
- Explicit error reporting for HTTP 429 rate limits (including `Retry-After`), invalid API keys, missing models, safety blocks, empty outputs, and browser CORS/network blocks.
- Never fabricates responses and never silently stops.

## Security & Browser-Key Disclaimer

> **Personal experimentation only.**
> Because there is no backend proxy, both APIs are called directly from your browser. Anyone inspecting browser DevTools or network requests can see the API keys you use.
>
> - API keys are held **strictly in React memory** (`useState`) and vanish when you refresh or close the tab.
> - Keys are **never hardcoded**, **never committed**, and **never stored in `localStorage` or `sessionStorage`**.
> - Never place real API keys inside `VITE_*` environment variables for a public build — Vite embeds them into the compiled JavaScript bundle.

## CORS Limitations

Both providers are called directly from the browser via `fetch`. If Google Gemini or Groq blocks a direct browser request via CORS on your browser or network, the app explicitly reports the CORS/network restriction instead of introducing a backend proxy.

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # GitHub Pages build & deploy workflow
├── public/.nojekyll               # Prevents Jekyll processing on GitHub Pages
├── .env.example                   # Placeholders only (never commit real keys)
├── .gitignore
├── index.html                     # Entry HTML with inline SVG favicon
├── vite.config.js                 # Configurable VITE_BASE_PATH for GitHub Pages
├── package.json
└── src/
    ├── main.jsx
    ├── index.css                  # Minimalist dark theme & responsive layout
    ├── App.jsx                    # In-memory state & dual-panel layout
    ├── components/
    │   ├── Header.jsx             # Brand, round/message counters, live status
    │   ├── ControlsBar.jsx        # Play, Pause, Reset, error banner
    │   ├── SettingsPanel.jsx      # API keys, model pickers, length, turn pace
    │   └── MindPanel.jsx          # Reusable Gemini/Groq panel with auto-scroll
    ├── hooks/
    │   └── useAutonomousConversation.js
    └── lib/
        ├── apiClients.js          # Direct browser Gemini & Groq REST clients
        └── conversationEngine.js  # Prompts, presets & context trimming
```

## Local Development

```bash
npm install
npm run dev
```

Build and preview production bundle:

```bash
npm run build
npm run preview
```

## Deploying to GitHub Pages

1. Push to branch `main`.
2. In your repository on GitHub, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions** (not *Deploy from a branch*).
4. The workflow at [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) automatically builds `dist/` with `VITE_BASE_PATH=/<repo-name>/` and publishes it to GitHub Pages.
5. Open the published URL, enter your Gemini and Groq API keys in **Settings**, and press **Play**.

### Troubleshooting Blank Page / `main.jsx` 404

- If DevTools shows `main.jsx: 404`, GitHub Pages is serving the raw source branch instead of the compiled Vite `dist/` bundle. Verify **Settings → Pages → Source** is set to **GitHub Actions**, confirm the **Deploy TWO MINDS to GitHub Pages** workflow succeeded in the **Actions** tab, and hard-refresh the browser (`Ctrl+Shift+R` / `Cmd+Shift+R`).
- If using a custom domain served at `/`, change `VITE_BASE_PATH` in `.github/workflows/deploy.yml` to `/`.
