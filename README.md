# Lettuche AI

A premium black-and-purple AI assistant starter built with Next.js, the OpenAI Responses API, and optional Supabase authentication/chat history.

## What's included

- Responsive chat interface with a mobile-first layout
- Streaming AI responses through a server route
- Guest chat (no account needed)
- Optional email/password accounts with Supabase
- Saved chat history for signed-in users
- PWA manifest and app icon
- SQL schema with row-level security policies

## Requirements

- Node.js 20.9 or newer
- An OpenAI API key for real AI responses
- A Supabase project for sign-up/login and cloud chat history (optional for guest-only testing)

## Run locally

1. Extract this ZIP.
2. Open a terminal in the `lettuche-ai` folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env.local`.
5. Add your OpenAI API key to `OPENAI_API_KEY`.
6. Start the app:

   ```bash
   npm run dev
   ```

7. Open http://localhost:3000.

## Enable accounts and saved conversations

1. Create a project at https://supabase.com.
2. In Project Settings / API, copy the Project URL and publishable (or anon) key into `.env.local`.
3. Open the Supabase SQL Editor and run the contents of `supabase-schema.sql`.
4. In Supabase Authentication settings, configure the allowed site URL and email confirmation settings.
5. Restart the Next.js development server.

If Supabase variables are not set, the chat still works as a guest once the OpenAI API key is configured; account features remain unavailable.

## Configure the AI model

Set `OPENAI_MODEL` in `.env.local` to a model enabled for your API account. The starter defaults to `gpt-5.5`. API usage is billed separately by the AI provider; ChatGPT subscriptions do not include API credits.

## Deploy

Deploy this as a Next.js application on a host that supports Next.js server routes (for example, Netlify with its Next.js runtime, or Vercel). Add the same environment variables in the host's environment-variable settings. Do not put `OPENAI_API_KEY` in any `NEXT_PUBLIC_` variable and never commit `.env.local`.

## Before opening to the public

This is a first working starter, not a finished production service. Add server-side rate limiting, abuse monitoring, usage limits, privacy/terms pages, account deletion/export, and appropriate logging controls before public launch. Guest access currently has no persistent identity or built-in rate limit. Consider CAPTCHA or another anti-abuse control on public endpoints.

## Helpful official docs

- OpenAI Responses API streaming: https://developers.openai.com/api/docs/guides/streaming-responses
- Supabase Next.js Auth: https://supabase.com/docs/guides/auth/quickstarts/nextjs
