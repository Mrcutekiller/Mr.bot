/** The mascot's poses, one per state, taken from the character sheet: the same triangular body, white shell, navy limbs
 * and green eyes, posed rather than redrawn. Each pose is a set of limb and face offsets, so a state change is a morph
 * of the one body instead of a swap to a different picture.
 *
 * Limb rotation is in degrees from hanging straight down, positive meaning away from the body. So 90 is a straight arm
 * out to the side, 165 is straight up, and a negative value crosses in front of the chest. */

export type BotMascotMood =
  | "idle"
  | "thinking"
  | "working"
  | "teaching"
  | "success"
  | "error"
  | "sleeping"
  | "celebrating"
  | "confused"
  | "sad";

export interface LimbPose {
  /** Degrees from hanging down; positive swings away from the body. */
  rotate: number;
  /** Pixels the limb is drawn up into the shoulder or hip. */
  lift: number;
}

export interface FacePose {
  /** Eye scale, 1 is open. */
  open: number;
  /** Mouth curve: 1 is a wide smile, -1 is a frown, 0 is flat. */
  smile: number;
  /** Mouth opening in pixels, for talking and shouting. */
  jaw: number;
  /** Brows angled up (surprise) or down (anger). */
  brow: number;
  /** Eyes look up and to the side, for thinking. */
  lookUp: number;
}

export interface MascotPose {
  mood: BotMascotMood;
  leftArm: LimbPose;
  rightArm: LimbPose;
  leftLeg: LimbPose;
  rightLeg: LimbPose;
  face: FacePose;
  /** Whole-body lean in degrees. */
  lean: number;
  /** How far the body floats, in pixels. */
  float: number;
  /** Loop length in seconds; 0 means the pose holds still. */
  beat: number;
}

const face = (open: number, smile: number, jaw: number, brow: number, lookUp = 0): FacePose => ({ open, smile, jaw, brow, lookUp });
const limb = (rotate: number, lift = 0): LimbPose => ({ rotate, lift });

export const MASCOT_POSES: Record<BotMascotMood, MascotPose> = {
  idle: {
    mood: "idle",
    leftArm: limb(10), rightArm: limb(10), leftLeg: limb(3), rightLeg: limb(3),
    face: face(1, 0.55, 0, 0), lean: 0, float: 6, beat: 3.4,
  },
  thinking: {
    mood: "thinking",
    leftArm: limb(6), rightArm: limb(-74, 30), leftLeg: limb(2), rightLeg: limb(4),
    face: face(0.78, -0.05, 0, 0.4, 1), lean: -3, float: 4, beat: 2.6,
  },
  working: {
    mood: "working",
    leftArm: limb(38, 10), rightArm: limb(38, 10), leftLeg: limb(4), rightLeg: limb(4),
    face: face(0.92, 0.2, 0, 0.5), lean: 4, float: 2, beat: 0.62,
  },
  teaching: {
    mood: "teaching",
    leftArm: limb(14), rightArm: limb(128, 26), leftLeg: limb(5), rightLeg: limb(2),
    face: face(1, 0.75, 8, 0.1), lean: -2, float: 5, beat: 1.5,
  },
  success: {
    mood: "success",
    leftArm: limb(142, 24), rightArm: limb(142, 24), leftLeg: limb(4), rightLeg: limb(4),
    face: face(0.3, 1, 12, 0.25), lean: 0, float: 12, beat: 0.9,
  },
  error: {
    mood: "error",
    leftArm: limb(64, 12), rightArm: limb(64, 12), leftLeg: limb(-7), rightLeg: limb(7),
    face: face(1.18, -0.9, 16, -0.85), lean: 0, float: 3, beat: 0.42,
  },
  sleeping: {
    mood: "sleeping",
    leftArm: limb(4, -8), rightArm: limb(4, -8), leftLeg: limb(2), rightLeg: limb(2),
    face: face(0.07, 0.2, 0, 0), lean: 9, float: 2, beat: 4.6,
  },
  celebrating: {
    mood: "celebrating",
    leftArm: limb(166, 30), rightArm: limb(166, 30), leftLeg: limb(-14), rightLeg: limb(14),
    face: face(0.26, 1, 18, 0.3), lean: 0, float: 16, beat: 0.72,
  },
  confused: {
    mood: "confused",
    leftArm: limb(48, 8), rightArm: limb(-22), leftLeg: limb(3), rightLeg: limb(3),
    face: face(1, -0.2, 5, 0.65, 0.6), lean: 6, float: 5, beat: 2.2,
  },
  sad: {
    mood: "sad",
    leftArm: limb(3, -12), rightArm: limb(3, -12), leftLeg: limb(2), rightLeg: limb(2),
    face: face(0.7, -0.85, 3, 0.75), lean: -6, float: 1, beat: 3.8,
  },
};

/** The state a running turn is in, from what the app is actually doing. `null` means nothing is happening, and the
 * mascot stays out of the way. */
export type BotActivity = "streaming" | "thinking" | "tool" | "success" | "error" | null;

export function activityMood(activity: BotActivity): BotMascotMood | null {
  switch (activity) {
    case "streaming": return "teaching";
    case "thinking": return "thinking";
    case "tool": return "working";
    case "success": return "success";
    case "error": return "error";
    default: return null;
  }
}
