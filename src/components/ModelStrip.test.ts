import { describe, expect, it } from "vitest";

import type { InstanceInfo } from "@/state/store";

import { modelStripGroups } from "./ModelStrip";

const instance = (instanceId: string, state: "available" | "unavailable", options: InstanceInfo["models"]["options"]): InstanceInfo => ({
  instanceId,
  driverKind: "openai-compat",
  displayName: instanceId,
  snapshot: { state },
  models: { default: options[0]?.id ?? "", options },
} as InstanceInfo);

describe("available model groups", () => {
  it("shows discovered custom models with connected providers ahead of unavailable models", () => {
    const groups = modelStripGroups([
      instance("custom-api", "available", [{ id: "hosted-model", label: "Hosted model", custom: true }]),
      instance("needs-sign-in", "unavailable", [{ id: "other-model", label: "Other model" }]),
    ]);

    expect(groups.map((group) => [group.label, group.chips.map((chip) => chip.model)])).toEqual([
      ["Connected", ["hosted-model"]],
      ["Not connected", ["other-model"]],
    ]);
  });
});
