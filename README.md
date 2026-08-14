# The Revision Canvas

A focused, source-aware Machine Learning tutor interface built for the Scholera Front-End Developer Internship take-home assignment.

Rather than being a generic chatbot, The Revision Canvas connects every tutor response to course materials. Students can inspect the exact lecture slide, review formulas and speaker notes, stream local mock tutor answers, and switch to a dense Exam Eve revision summary.

## Features

- Dual-pane desktop layout:
  - Left: slide and source inspector
  - Right: tutor conversation
- Mobile-first chat layout with a bottom-sheet slide inspector.
- Markdown rendering with:
  - Bold text
  - Code blocks
  - Tables
  - Lists
- KaTeX rendering for inline and display mathematics.
- Clickable citations such as `Lecture 2 · Slide 9`.
- Local lecture JSON fetching and exact slide inspection.
- Speaker notes, bullet points, formulas, and figure descriptions.
- Character-by-character mock streaming through `mock-stream.mjs`.
- Stop Generating control.
- Delayed-response indicator after four seconds.
- Retry UI for simulated stream failures.
- Empty and preloaded conversation presets.
- Exam Eve Mode:
  - Pin tutor messages.
  - Review a compact collection of key concepts, equations, and citations.

## Technology

- HTML5
- CSS3
- Vanilla JavaScript (ES6 Modules)
- Tailwind CSS CDN
- Marked.js CDN
- KaTeX CDN
- Local JSON data files
- No React, Vue, TypeScript, build tools, backend, or API key

## Run locally

A local server is required because the application fetches JSON files and imports `mock-stream.mjs`.

### Option 1: VS Code Live Server

1. Open the `scholera-tutor` folder in VS Code.
2. Install the **Live Server** extension.
3. Right-click `index.html`.
4. Select **Open with Live Server**.

### Option 2: Python local server

Open a terminal inside the project folder and run:

```bash
python -m http.server 5500