import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface FeedbackEntry {
  id: string;
  name: string;
  rating: number;
  message: string;
  createdAt: number;
}

export class FeedbackStore {
  private readonly filePath: string;
  private entries: FeedbackEntry[] = [];

  constructor(dataDir: string) {
    this.filePath = join(dataDir, "feedback.json");
    this.load();
  }

  private load(): void {
    if (!existsSync(this.filePath)) {
      this.entries = [];
      return;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as { entries?: FeedbackEntry[] };
      this.entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    } catch {
      this.entries = [];
    }
  }

  private save(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify({ entries: this.entries.slice(0, 100) }, null, 2), "utf8");
  }

  list(limit = 12): FeedbackEntry[] {
    return this.entries.slice(0, limit);
  }

  add(input: { name?: string; rating?: number; message: string }): { ok: true; entry: FeedbackEntry } | { ok: false; error: string } {
    const message = input.message.trim();
    if (!message || message.length < 2) {
      return { ok: false, error: "Please write a short feedback message." };
    }
    if (message.length > 1000) {
      return { ok: false, error: "Feedback must be under 1000 characters." };
    }
    const rating = typeof input.rating === "number" && input.rating >= 1 && input.rating <= 5 ? Math.round(input.rating) : 5;
    const name = input.name?.trim().slice(0, 60) || "Anonymous";
    const entry: FeedbackEntry = {
      id: `fb_${randomUUID().slice(0, 8)}`,
      name,
      rating,
      message,
      createdAt: Date.now(),
    };
    this.entries.unshift(entry);
    this.save();
    return { ok: true, entry };
  }
}
