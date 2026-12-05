# KaydenGPT

KaydenGPT is a Next.js AI assistant. It streams answers with a smooth word-by-word reveal and can:

- **Chat** with three models: Fast, Smart, and Deep reasoning.
- **Search the web** and show the sources it used.
- **Read photos, PDFs, Word documents, and text files.** You can take a photo with the camera, upload files, drag them in, or paste them.
- **Create and edit images.** Image mode stays on after each image, so follow-up prompts like “make it night time” refine the last picture.
- **Talk by voice.** You can dictate into the message box, or open a voice conversation and hear the replies read aloud.
- **Use tools** to calculate, write code, translate, write, and summarize.
- **Keep chat history.** Chats are saved, searchable, and can be renamed or deleted.
- **Support accounts.** You can register, sign in, reset your password, and set a profile and custom instructions.
- **Remember you.** It saves useful facts and preferences between chats. You can view or delete them in Settings.

Without an account, chats and settings are saved in the browser on that device. Signing in moves them into your account, so they sync across devices.

## How it works

- AI runs through Netlify AI Gateway, so no API keys are stored in the code or the browser.
  - **Chat:** `gpt-5.4-mini` (Fast) or `gpt-5.5` (Smart and Deep reasoning), using OpenAI's built-in web search.
  - **Images:** `gemini-3.1-flash-image`.
- Accounts use Netlify Identity.
- Conversations, memories, and profile settings are stored in Netlify Database (Postgres, via Drizzle). The schema is in `db/schema.ts` and migrations are in `netlify/database/migrations`.
- Uploaded files and generated images are stored in Netlify Blobs. They're served from `/api/files/<id>` at addresses that can't be guessed.
- Voice uses the browser's built-in speech recognition and speech synthesis.

## Develop locally

1. Install dependencies with `npm ci`.
2. Run `netlify dev --port 8889` from the linked project, then open `http://localhost:8889`.

Netlify Identity doesn't run under `netlify dev`, so sign-in and account-synced features only work on a deployed site. Guest mode works locally.

Before opening the site to heavy public traffic, review AI usage limits and consider adding rate limiting.
