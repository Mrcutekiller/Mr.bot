import type { ToolCallContext, ToolCallResult } from "./agents-call.ts";
import type { Json } from "./agents-client.ts";

export const VIDEO_TOOL_NAMES: ReadonlySet<string> = new Set([
  "generate_video", "edit_video", "inspect_video_reference", "create_product_promo",
]);

export async function callVideoTool(name: string, args: Json, context: ToolCallContext): Promise<ToolCallResult> {
  const endpoints: Record<string, string> = {
    generate_video: "/api/internal/videos/generate",
    edit_video: "/api/internal/videos/edit",
    inspect_video_reference: "/api/internal/videos/inspect-reference",
    create_product_promo: "/api/internal/videos/create-promo",
  };
  const endpoint = endpoints[name];
  if (!endpoint) return { text: `Unknown video tool: ${name}.`, isError: true };
  const { ok, body } = await context.client.apiResponse(endpoint, {
    method: "POST",
    body: JSON.stringify({ fromBotId: context.botId, fromThreadId: context.threadId, ...args }),
  });
  if (ok && name === "inspect_video_reference" && Array.isArray(body.frames)) {
    const images = body.frames.flatMap((frame) => {
      if (!frame || typeof frame !== "object" || Array.isArray(frame)) return [];
      const { mimeType, data } = frame as Record<string, unknown>;
      if (mimeType !== "image/jpeg" || typeof data !== "string" || data.length > 1_500_000) return [];
      return [{ type: "image", mimeType, data }];
    });
    if (images.length > 0) {
      return {
        text: "",
        passthrough: {
          content: [
            { type: "text", text: String(body.text ?? "Reference video frames for visual style analysis.") },
            ...images,
          ],
        } as Json,
      };
    }
  }
  return ok
    ? { text: String(body.text ?? "Video ready.") }
    : { text: String(body.error ?? "Video operation failed."), isError: true };
}

export const VIDEO_TOOL_DEFINITIONS = [
  {
    name: "generate_video",
    description:
      "Create a short AI video (.mp4) from a text prompt using free open-source Hugging Face models (such as Wan-AI/Wan2.1-T2V-1.3B, Lightricks/LTX-Video, or zai-org/CogVideoX-2b). The video is saved and attached to your reply.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        prompt: { type: "string", minLength: 1, maxLength: 4000, description: "Visual description of the video scene, motion, and style in English." },
        model: { type: "string", minLength: 1, maxLength: 200, description: "Optional Hugging Face text-to-video model ID (defaults to Wan-AI/Wan2.1-T2V-1.3B)." },
      },
      required: ["prompt"],
    },
  },
  {
    name: "inspect_video_reference",
    description:
      "Inspect a user-supplied reference video before making a product promo. Extracts three representative frames as images the model can actually see, plus the reference dimensions and duration. Use this to infer pacing, typography, UI staging, color, camera movement, and transitions. Treat it as visual inspiration only: do not copy its product, wording, logo, footage, or soundtrack. The reference stays on this PC.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        input: { type: "string", minLength: 1, maxLength: 1000, description: "Path to a user-provided reference MP4, MOV, M4V, WebM, or MKV in a shared folder." },
      },
      required: ["input"],
    },
  },
  {
    name: "create_product_promo",
    description:
      "Create and attach a finished short-form product promo MP4, not a design or storyboard. Use real UI screenshots or screen recordings of the product as 3 to 8 scenes; for a website, inspect it in the browser and capture its real UI, or ask for screenshots/screen recordings. The render is a light stage: a hook card, then each scene as the product's own screen cropped to its window and set beside a chapter label, a short accent rule and a huge tight-leading headline, then a call-to-action card with the wordmark. Beats are joined with real transitions and finished with a grade and auto exposure. Use this whenever someone asks for a promo, launch video, ad, teaser, or 'show my app/product' video for their own product, and also when they point at a reference video they like and want the same feel for their own product: call inspect_video_reference first, read its pacing, hierarchy, motion and transition language, then apply that language to the product's own UI without copying the reference's content, copy, or artwork. Two styles: 'studio-split' puts the screen in the upper half with the headline below, for vertical; 'cinematic' (the default) sets the screen beside the headline. Build an original fast hook, then actual product proof, then a clear CTA, usually 12 to 30 seconds. Do not invent results, testimonials, prices, or features, and never fabricate product UI. Use user-owned footage and licensed audio only; do not fetch current copyrighted TikTok songs. By default render without music; only choose musicVibe when a matching real local licensed track exists. The finished video is rendered on this PC and attached to the reply.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        scenes: {
          type: "array",
          minItems: 3,
          maxItems: 8,
          description: "Three to eight ordered real product UI screenshots or video clips. Use the actual product, not generated substitute screens.",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              asset: { type: "string", minLength: 1, maxLength: 1000, description: "Path to a real product screenshot (PNG, JPEG, WebP) or user-owned screen recording/video." },
              durationSeconds: { type: "number", minimum: 2, maximum: 12, description: "How long this scene contributes to the promo." },
              caption: { type: "string", maxLength: 120, description: "Short benefit-led caption for this scene. The hook and CTA are applied to the first and final scenes." },
              headline: { type: "string", maxLength: 120, description: "studio-split only: the giant headline set beside this screen. The hook becomes the first scene's headline when omitted." },
              kicker: { type: "string", maxLength: 40, description: "studio-split only: the small label above the headline, such as the product category." },
              step: { type: "number", minimum: 0, maximum: 7, description: "studio-split only: which step of `steps` this scene is on; defaults to the scene's position." },
              startSeconds: { type: "number", minimum: 0, maximum: 86400, description: "For video scenes, optional source start time." },
              effects: {
                type: "array",
                maxItems: 3,
                items: { type: "string", enum: ["dolly-zoom", "rack-focus", "blades-slice", "layer-explode", "clone-row", "day-dial", "orbit-ring", "impact-frame", "sketch-words", "press-front", "paper-tear", "blow-away", "post-wall", "letter-dive", "comment-drop", "predict-keys", "head-stock", "banknote"] },
                description: "Optional named effects for this scene. Prefer restraint for readable product UI.",
              },
            },
            required: ["asset", "durationSeconds"],
          },
        },
        hook: { type: "string", minLength: 1, maxLength: 100, description: "Original opening hook grounded in the product's real benefit." },
        callToAction: { type: "string", minLength: 1, maxLength: 100, description: "Final action and destination, such as 'Try the workspace at example.com'. It becomes the studio-split end card's tagline when no tagline is given." },
        style: { type: "string", enum: ["cinematic", "studio-split"], description: "studio-split: white stage, giant headline left, floating rounded card right, step bar, logo end card. cinematic: graded screen-recording cut with captions." },
        steps: { type: "array", maxItems: 6, items: { type: "string", maxLength: 24 }, description: "studio-split only: step bar labels in order, such as ['Read', 'Split', 'Run', 'Ship']." },
        logo: { type: "string", minLength: 1, maxLength: 1000, description: "studio-split only: path to the product's logo image (PNG, JPEG, WebP) for the end card." },
        wordmark: { type: "string", minLength: 1, maxLength: 40, description: "studio-split only: the product name set beside the logo on the end card." },
        tagline: { type: "string", minLength: 1, maxLength: 120, description: "studio-split only: the line under the logo on the end card." },
        accent: { type: "string", maxLength: 20, description: "studio-split only: accent colour for the active step and the headline's final period, as #RRGGBB." },
        aspect: { type: "string", enum: ["9:16", "16:9", "1:1"], description: "9:16 for TikTok, Reels, and Shorts; defaults to vertical." },
        transitions: {
          type: "array",
          maxItems: 7,
          items: { type: "string", enum: ["cut", "dissolve", "fade-black", "whip-pan", "slide-left", "slide-up", "zoom-punch", "blur-dissolve", "wipe-left", "circle-open", "glitch-slice"] },
          description: "Transition into each scene after the first; defaults to dissolve.",
        },
        grade: { type: "string", enum: ["none", "cinematic", "teal-orange", "warm-film", "cool-noir", "vibrant", "muted", "high-key", "low-key", "vintage"], description: "Cohesive finish grade; cinematic by default." },
        autoEnhance: { type: "boolean", description: "Correct exposure and white balance before the final grade; true by default." },
        audio: { type: "string", minLength: 1, maxLength: 1000, description: "Optional user-owned licensed audio file path." },
        musicVibe: { type: "string", maxLength: 120, description: "Optional mood match to a real local licensed track. No internet/TikTok audio is fetched." },
        musicVolume: { type: "number", minimum: 0, maximum: 1, description: "Music volume, default 0.28 with automatic voice ducking." },
      },
      required: ["scenes", "hook", "callToAction"],
    },
  },
  {
    name: "edit_video",
    description:
      "Edit video on this PC with professional clip-by-clip correction, real transitions, restrained colour grading, readable captions, and a properly ducked music mix. Build a cut from multiple clips with dissolve, whip pan, zoom punch, blur dissolve, wipe, circle open, glitch slice, or fade through black; choose effects per clip (dolly zoom, rack focus, blades slice, layer explode, clone row, day dial, orbit ring, impact frame, sketch words, press front, paper tear, blow away, post wall, letter dive, comment drop, predict keys, head stock, banknote); and apply cinematic, teal and orange, warm film, cool noir, vibrant, muted, high key, low key, or vintage grading. Music matching searches only real audio files in folders shared with the app. It does not fetch or claim current trending copyrighted songs; ask for an accessible licensed audio file if no match exists. Runs live on this PC and attaches the finished video to your reply.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        input: { type: "string", minLength: 1, maxLength: 1000, description: "Path of the first input video file." },
        aspect: { type: "string", enum: ["9:16", "16:9", "1:1"], description: "Target aspect ratio (9:16 for TikTok/Reels/Shorts)." },
        startSeconds: { type: "number", minimum: 0, maximum: 86400, description: "Start time in seconds to trim the first clip from." },
        durationSeconds: { type: "number", exclusiveMinimum: 0, maximum: 3600, description: "Duration in seconds to keep from the first clip." },
        textOverlay: { type: "string", maxLength: 300, description: "Caption or title text to burn onto the video." },
        captionStyle: {
          type: "string",
          enum: ["bold-center", "karaoke", "lower-third", "title-card", "ticker"],
          description: "How the caption is typeset. Defaults to lower-third.",
        },
        effects: {
          type: "array",
          maxItems: 6,
          items: { type: "string", enum: ["dolly-zoom", "rack-focus", "blades-slice", "layer-explode", "clone-row", "day-dial", "orbit-ring", "impact-frame", "sketch-words", "press-front", "paper-tear", "blow-away", "post-wall", "letter-dive", "comment-drop", "predict-keys", "head-stock", "banknote"] },
          description: "Named effects applied to the first clip, in order.",
        },
        grade: {
          type: "string",
          enum: ["none", "cinematic", "teal-orange", "warm-film", "cool-noir", "vibrant", "muted", "high-key", "low-key", "vintage"],
          description: "Colour grade applied to the whole cut.",
        },
        autoEnhance: { type: "boolean", description: "Correct exposure and white balance on each clip before grading. Defaults to true; set false to preserve original lighting." },
        effectsByClip: {
          type: "array",
          maxItems: 21,
          items: {
            type: "array",
            maxItems: 6,
            items: { type: "string", enum: ["dolly-zoom", "rack-focus", "blades-slice", "layer-explode", "clone-row", "day-dial", "orbit-ring", "impact-frame", "sketch-words", "press-front", "paper-tear", "blow-away", "post-wall", "letter-dive", "comment-drop", "predict-keys", "head-stock", "banknote"] },
          },
          description: "Effects for each clip in order, starting with input and followed by merge clips. Use this instead of effects when multiple clips need different treatments.",
        },
        audio: { type: "string", minLength: 1, maxLength: 1000, description: "Optional path to an audio file or a video file whose soundtrack should be mixed under the cut." },
        musicVibe: { type: "string", maxLength: 120, description: "Describe the mood ('old school funk', 'viral upbeat'). Finds a matching real audio file in the user's shared folders. If none matches, ask for a licensed track path; never invent or fetch copyrighted trending music." },
        musicVolume: { type: "number", minimum: 0, maximum: 1, description: "How loud the music sits under the original audio, 0 to 1. Defaults to 0.28 with automatic voice ducking." },
        replaceAudio: { type: "boolean", description: "Drop the original audio and keep only the music." },
        merge: {
          type: "array",
          maxItems: 20,
          items: { type: "string", minLength: 1, maxLength: 1000 },
          description: "Additional clips appended after the first, in order.",
        },
        transitions: {
          type: "array",
          maxItems: 20,
          items: { type: "string", enum: ["cut", "dissolve", "fade-black", "whip-pan", "slide-left", "slide-up", "zoom-punch", "blur-dissolve", "wipe-left", "circle-open", "glitch-slice"] },
          description: "Transition into each additional clip, in order. Defaults to dissolve.",
        },
        fadeInSeconds: { type: "number", minimum: 0, maximum: 5, description: "Fade the finished cut in from black over this many seconds." },
        fadeOutSeconds: { type: "number", minimum: 0, maximum: 5, description: "Fade the finished cut to black over this many seconds." },
      },
      required: ["input"],
    },
  },
];
