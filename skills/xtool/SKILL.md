---
name: xtool
description: Build, sign, and deploy native iOS apps without Xcode using xtool (https://github.com/xtool-org/xtool). Use when the user asks to create, build, package, or run an iOS app on iPhone/iPad from Windows, Linux, or macOS.
---

# iOS App Builder with xtool

[xtool](https://github.com/xtool-org/xtool) lets Mr.bot create, compile, sign, and install native Swift / SwiftUI iOS apps on Windows, Linux, and macOS without requiring Xcode.

## Capabilities

1. **Create & Scaffold iOS Apps**:
   - Initialize a SwiftPM iOS app project (`xtool new <AppName>` or SwiftPM + `xtool.yml`).
   - Build SwiftUI views, navigation, animations, local storage, and API integrations.
2. **Build, Sign & Deploy**:
   - Authenticate with Apple ID / provisioning (`xtool auth`).
   - Build and run on a connected iOS device (`xtool dev`) or produce an `.ipa` package (`xtool dev --build-only` / `xtool package`).
3. **Design & Motion**:
   - Pair with `awesome-design-md` for cohesive iOS design tokens and `web-motion-effects` for intentional SwiftUI spring/matchedGeometry/parallax/liquid-glass animations suited to the app's purpose.
