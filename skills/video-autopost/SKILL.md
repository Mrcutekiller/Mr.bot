---
name: video-autopost
description: Create free AI videos, edit them for TikTok/Instagram/YouTube with ffmpeg, and publish or schedule them automatically via Buffer.
---

# Video Creation & Social Autopost Workflow

When the user asks you to create a video, edit a clip, or autopost to TikTok, Instagram, or YouTube (including on a schedule while they are offline):

1. **Generate the raw clip (free Hugging Face AI)**:
   - Call `generate_video` with a vivid English prompt.
   - Supported free models: `Wan-AI/Wan2.1-T2V-1.3B` (default), `Lightricks/LTX-Video` (fast), or `zai-org/CogVideoX-2b`.

2. **Edit for social media (`edit_video`)**:
   - Call `edit_video` on the generated `.mp4` path:
     - Set `aspect: "9:16"` for TikTok, Instagram Reels, or YouTube Shorts (or `"16:9"` for standard YouTube).
     - Optionally trim (`startSeconds`, `durationSeconds`), add `textOverlay` captions, `merge` multiple clips, or mix `audio`.

3. **Post or schedule via Buffer**:
   - First call `buffer_list_channels` to discover the user's connected TikTok, Instagram, and YouTube `channelIds`.
   - Then call `buffer_post` with `channelIds`, `text` (caption + hashtags), and either `now: true` or `scheduledAt`.

4. **Autopost on a schedule (works 24/7 even when offline)**:
   - If the user asks to autopost daily, weekly, or on a recurring schedule, create a routine (`create_trigger` with `when="schedule"`) whose instructions run steps 1–3 automatically.
