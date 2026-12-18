// @vitest-environment happy-dom
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AnimatedBotLogo } from "./AnimatedBotLogo";

describe("AnimatedBotLogo teaching mode", () => {
  it("renders the teaching mascot with limbs and an accessible label", () => {
    const html = renderToString(createElement(AnimatedBotLogo, { teaching: true, speaking: true }));

    expect(html).toContain('data-teaching="true"');
    expect(html).toContain("Mr.bot teaching mascot with arms and legs");
    expect(html).toContain("mrbot-teaching-arm");
    expect(html).toContain("mrbot-teaching-leg");
  });

  it("keeps limbs opt-in for ordinary logo renders", () => {
    const html = renderToString(createElement(AnimatedBotLogo));

    expect(html).toContain('data-teaching="false"');
    expect(html).not.toContain("mrbot-teaching-arm");
  });
});
