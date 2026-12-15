# Lean Reviewer

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

A native macOS desktop application that opens **Lean 4** code on the left and presents synchronized, human-readable mathematical prose (Markdown + rendered LaTeX math) on the right—along with an interactive Lean 4 syntax tutor and live Lean 4 kernel verification.

Created by **Moran Koren**.

## Features

- **Side-by-Side Synchronized Reading**: Click or hover any Lean 4 line, declaration, or proof tactic on the left to highlight and scroll to its mathematical explanation on the right—and vice versa.
- **Interactive Lean 4 Syntax & Proof-State Tutor (`Learn Syntax`)**:
  - Click any Lean keyword, tactic, binder (`{x : T}`, `[Group G]`, `⟨...⟩`, `?_`, `.mp/.mpr`), or Unicode symbol (`∀`, `∃`, `∣`, `ℝ`) for instant offline explanations, syntax patterns, and examples.
  - Ask contextual AI questions about any selected line (*"Why curly braces here?"*, *"What is the proof state before and after this tactic?"*).
- **Live Lean 4 Kernel Verification & Soundness Audit (`Verify & Audit`, `⌘⇧V`)**:
  - Runs your local `lean` or `lake env lean` directly on the open buffer (including unsaved edits in **Edit** mode) and highlights compiler diagnostics inline in the gutter.
  - Instant offline static audit for `sorry`/`admit`, custom `axiom`s, `unsafe`, and truncated `ℕ` subtraction.
  - Optional **AI Soundness Audit** to check whether formal Lean statements faithfully match the claimed mathematics.
- **Flexible AI Backends (Subscriptions, Local Models, or API Keys)**:
  - **Model Subscriptions (No API key)**: Claude Pro/Max (`claude` CLI), ChatGPT Plus/Pro (`codex` CLI), Google/Gemini (`gemini` CLI).
  - **Local Models (Free & Offline)**: Local **Ollama** with automatic model detection, plus keyless localhost OpenAI-compatible servers (LM Studio, `mlx_lm.server`).
  - **Direct API Keys**: Google Gemini, OpenAI, and Anthropic Claude.
- **3 Detail Levels**: `Overview` (high-level intuition), `Standard` (paper/textbook exposition), and `Line-by-Line` (tactic-by-tactic walkthrough).
- **Export**: Save reviews to portable **Markdown (`.md`, `⌘E`)** or standalone compilable **LaTeX (`.tex`, `⌘⇧E`)**.

## Building from Source (macOS)

Requirements: Node.js 22.12+, Xcode Command Line Tools (`swiftc`), and optionally Lean 4 (`elan`) for live kernel verification.

```bash
npm install
npm test
npm run build:app
```

This creates a signed native macOS bundle at `dist-app/Lean Reviewer.app`.

To install into Applications:

```bash
rm -rf "/Applications/Lean Reviewer.app"
cp -R "dist-app/Lean Reviewer.app" "/Applications/Lean Reviewer.app"
```

## License & Attribution

Licensed under the **Apache License, Version 2.0** — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

If you use Lean Reviewer in research, formalization, or teaching, you can cite it via [CITATION.cff](CITATION.cff) (or GitHub's **Cite this repository** button).

## Support Maintenance

Lean Reviewer is free and open source. Voluntary contributions help support ongoing maintenance, Lean 4 / Mathlib compatibility updates, and Apple Developer notarization for signed macOS releases.

<!-- Add your public receiving address(es) / ENS name below when ready:
| Network | Address |
| :--- | :--- |
| **Ethereum / Base / Arbitrum / Optimism (ETH & USDC)** | `yourname.eth` (`0x...`) |
| **Bitcoin (BTC)** | `bc1...` |
-->
