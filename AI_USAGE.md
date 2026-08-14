
### `AI_USAGE.md`

```md
# AI Usage Reflection

## Overview

AI was used as a technical mentor and implementation assistant while building The Revision Canvas for the Scholera Front-End Developer Internship take-home assignment.

The project was intentionally implemented using only HTML, CSS, Vanilla JavaScript, standard browser ES modules, CDN libraries, and local JSON files.

## How AI was used

AI assistance was used to:

- Break the assignment into six manageable implementation phases.
- Suggest a browser-only architecture without React, Vue, TypeScript, bundlers, or backend services.
- Explain how to structure the dual-pane tutor interface.
- Help draft HTML, CSS, and JavaScript patterns for:
  - Markdown and KaTeX rendering
  - Citation buttons
  - Local JSON fetching
  - Slide inspector state
  - Mobile bottom-sheet behaviour
  - Character-by-character streaming
  - Cancellation and retry states
  - Exam Eve summary mode
- Suggest testing scenarios and documentation structure.
- Review likely edge cases, including slow responses, dropped streams, empty conversations, and citation mapping.

## My contribution and responsibility

I was responsible for:

- Understanding the assignment requirements and choosing the final scope.
- Creating and organizing the local project files.
- Copying, integrating, and reviewing the implementation.
- Running the application locally.
- Testing the desktop and mobile layouts.
- Testing source citations, lecture-slide loading, streaming, cancellation, errors, and Exam Eve Mode.
- Reviewing the documentation and ensuring it reflects the actual implementation.

I understand the application structure and can explain:

- Why the app uses a local server.
- How ES module imports are used.
- How citation text maps to lecture JSON files.
- How KaTeX and Marked.js are used.
- How the AbortController supports Stop Generating.
- Why `mock-stream.mjs` is useful for deterministic UI testing.
- The project limitations, including that tutor responses are local mock data rather than a live AI service.

## Integrity statement

AI assistance accelerated planning, technical explanation, and drafting. The final project still required my own review, implementation decisions, testing, and understanding. I have not represented mock streaming as a real AI API or hidden the use of AI assistance.