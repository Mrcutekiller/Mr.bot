---
name: freellmapi
description: Connect and route across 87+ free LLM providers (Groq, Gemini, Cerebras, OpenRouter, NVIDIA NIM, Mistral, Hugging Face) using FreeLLMAPI's unified OpenAI-compatible /v1 endpoint.
---

# FreeLLMAPI Integration for Mr.bot

[FreeLLMAPI](https://github.com/tashfeenahmed/freellmapi) aggregates free tiers from 87+ LLM providers (Google Gemini, Groq, Cerebras, OpenRouter, Mistral, NVIDIA NIM, Hugging Face, Cloudflare, Cohere) behind one OpenAI-compatible `/v1` endpoint with automatic failover and per-key quota tracking.

## How to Connect FreeLLMAPI to Mr.bot

1. **Run FreeLLMAPI** (locally or via Docker):
   - Docker: `docker run -p 3000:3000 ghcr.io/tashfeenahmed/freellmapi`
   - Or clone `https://github.com/tashfeenahmed/freellmapi` and start its server.
2. **Connect to Mr.bot**:
   - In Mr.bot **Settings → API Keys → OpenAI-Compatible Endpoint** (or in `.env`):
     - Set `OPENAI_COMPAT_URL` to your FreeLLMAPI `/v1` URL (for example `http://127.0.0.1:3000/v1`).
     - Set `OPENAI_COMPAT_API_KEY` to your FreeLLMAPI router key.
3. **Automatic Failover**:
   - When one free-tier provider hits a rate limit, FreeLLMAPI automatically fails over to the next available free model so Mr.bot keeps replying smoothly 24/7.
