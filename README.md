# KaydenGPT

KaydenGPT is a Next.js workspace for asking questions, writing, planning, and creating images. It streams replies, supports follow-up questions and Markdown, and runs without an account. Use **Create image** to describe a picture, then download the result. Guest chat history and images aren’t saved when you reload or start a new chat.

## Develop locally

1. Install project dependencies with `npm ci`.
2. Run `netlify dev --port 8889` from the linked project to preview the app and its server route.
3. Open `http://localhost:8889`.

You can run `npm run dev` for UI development without Netlify. The chat route needs an AI provider available in the server runtime to return live answers.

## Deploy

The project uses the Netlify Next.js runtime. The `/api/chat` route uses Netlify AI Gateway on Netlify and defaults to `gpt-5.4-mini`. An optional server-side `OPENAI_MODEL` override must name a model available in the configured provider. The `/api/image` route generates images through the same gateway using `gemini-3.1-flash-image`. The app does not browse the web, so time-sensitive answers should be verified independently.

The starter archive and SQL schema are reference files, not active authentication or chat storage. Before opening the deployment to unmanaged public traffic, review AI usage limits and add rate limiting appropriate to your deployment.
