# Lean Reviewer

A native macOS desktop application that displays Lean 4 code on the left and translates it into synchronized, human-readable mathematical prose (Markdown + rendered LaTeX math) on the right.

## Features

- **Side-by-Side Synchronized View**: Click or hover any Lean 4 line, declaration, or proof tactic on the left to highlight and scroll to its mathematical explanation on the right—and vice versa.
- **Multi-Provider AI Translation**:
  - **Google Gemini** (`gemini-2.5-flash`, `gemini-2.5-pro`, …)
  - **OpenAI** (`gpt-4.1`, `gpt-4.1-mini`, `gpt-4o`, or OpenAI-compatible base URLs)
  - **Anthropic Claude** (`claude-sonnet-4`, …)
  - **Local Ollama** (100% offline/private with automatic local model discovery)
- **3 Detail Levels**:
  - **Overview**: High-level intuition and theorem statements
  - **Standard**: Textbook/paper-style mathematical exposition and logical proof steps
  - **Line-by-Line**: Pedagogical tactic-by-tactic walkthrough
- **Local File & Project Support**: Open individual `.lean` files (`⌘O`), browse entire Lean project folders (`⌘⇧O`), drag-and-drop `.lean` files, open `.lean` files from Finder, or paste code directly into a Scratchpad (`⌘N`).
- **Export**: Save reviews as portable Markdown (`.md`, `⌘E`) or standalone compilable LaTeX (`.tex`, `⌘⇧E`).
- **Local Disk Caching**: Translated reviews are cached by file content hash, detail level, and model so reopening files is instant.

## Building from Source

```bash
npm install
npm test
npm run build:app
```

The signed macOS bundle is generated at `dist-app/Lean Reviewer.app`.

To install into your Applications folder:

```bash
cp -R "dist-app/Lean Reviewer.app" "/Applications/Lean Reviewer.app"
```
