# Lettuche AI

A black-and-purple AI assistant built with Next.js and the OpenAI Responses API.

## What's included

- Responsive chat interface with a mobile-first layout
- Streaming AI responses through a server route
- Guest chat (no account needed)
- PWA manifest and app icon

The deployed app runs in guest mode and doesn’t save conversations. The original starter archive contains the optional Supabase account and chat-history example; it isn’t part of the deployed app.

## Requirements

- Node.js 20.9 or newer
- An OpenAI API key for real AI responses

## Run locally

1. Open a terminal in the project folder and install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` and set `OPENAI_API_KEY` for real chat responses.
3. Start the app:

   ```bash
   npm run dev
   ```

4. Open http://localhost:3000.

## Configure the AI model

Set `OPENAI_MODEL` in `.env.local` to a model enabled for your API account. The starter defaults to `gpt-5.5`. API usage is billed separately by the AI provider; ChatGPT subscriptions do not include API credits.

## Deploy

Deploy this as a Next.js application on a host that supports Next.js server routes (for example, Netlify with its Next.js runtime, or Vercel). Add the same environment variables in the host's environment-variable settings. Do not put `OPENAI_API_KEY` in any `NEXT_PUBLIC_` variable and never commit `.env.local`.

## Before opening to the public

This is a first working starter, not a finished production service. Add server-side rate limiting, abuse monitoring, usage limits, privacy/terms pages, account deletion/export, and appropriate logging controls before public launch. Guest access currently has no persistent identity or built-in rate limit. Consider CAPTCHA or another anti-abuse control on public endpoints.

## Helpful official docs

- OpenAI Responses API streaming: https://developers.openai.com/api/docs/guides/streaming-responses
