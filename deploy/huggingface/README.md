---
title: Mr.bot
emoji: 🤖
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
---

# Mr.bot on Hugging Face Spaces

Run **Mr.bot** 24/7 for free on Hugging Face Spaces and use it from your phone (even when your PC is off).

## Setup Steps

1. Create a new **Docker Space** on [Hugging Face Spaces](https://huggingface.co/new-space) (choose **Docker** → **Blank**).
2. Push this repository to your Space, using `deploy/huggingface/Dockerfile` as the root `Dockerfile` and this file's YAML header in the Space's `README.md`.
3. In your Space's **Settings → Variables and secrets**, add your AI API keys as **Secrets**:
   - `HF_TOKEN` (for `Qwen/Qwen3.5-4B` / `Qwen/Qwen3.5-9B` text+image + free AI video)
   - `OMB_GROQ_API_KEY`
   - `OMB_GEMINI_CHAT_API_KEY`
   - `OMB_OPENROUTER_API_KEY`
   - `OPENAI_COMPAT_URL` (e.g. `https://apinex.bond/v1`) and `OPENAI_COMPAT_API_KEY`
   - `OMB_BUFFER_API_KEY` (for 24/7 TikTok / IG / YouTube autoposting)
   - `OMB_OWNER_EMAIL` and `OMB_OWNER_PASSWORD` (your private owner login)
   - `OMB_PUBLIC_URL` = `https://<your-username>-<your-space>.hf.space`
4. Wait for the Space to build and start.
5. Open `https://<your-username>-<your-space>.hf.space` on your phone's browser → **Add to Home Screen** to install **Mr.bot**!
