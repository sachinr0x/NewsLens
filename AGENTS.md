# NewsLens working instructions

NewsLens is an English-language, guest-first news discovery app with contextual feeds and multi-publication story comparison. Milestone 2 is ready for review. Review [ROADMAP.md](ROADMAP.md), [TASKS.md](TASKS.md), [PROGRESS.md](PROGRESS.md), and the relevant decision records before making changes.

## Architecture and engineering

- The API uses Node.js 24, Express, and TypeScript. PostgreSQL owns durable application state. The separate Python 3.12 process currently imports fixtures and will own ingestion and NLP. The web app uses React, TypeScript, and Vite.
- Use one numbered SQL migration history for both languages. Keep applied files immutable and use transactions for related writes. Use parameterized queries and validate API and provider inputs.
- Add components as a milestone needs them. Keep integration tests reproducible with local PostgreSQL and self-contained data. Run lint, type checks, and relevant tests and record actual results.
- Maintain the backlog and progress notes. Explain the problem, alternatives, data flow, how to run the feature, relevant security and cost implications, and interview questions after each milestone.

## Content, AI, and privacy

- Start with labeled, project-owned fixtures. Enable external content only after recording approved access, storage, display, processing, retention, and attribution terms. Defer full text and images unless separately approved.
- Preserve original links and publisher provenance. Distinguish publisher metadata, syndicated copies, AI summaries, and third-party ratings. Use unrated states where applicable.
- Keep untrusted external data away from executable contexts, tools, secrets, and user data. Summarize only permitted, sufficient input. Enforce model budgets and keep browsing available during AI outages.
- Default behavioral history collection off. Keep secrets and private data out of source control, logs, and test fixtures. Avoid inferring political beliefs from user interactions.

## Review checkpoints

Pause before starting a major milestone, changing the architecture or stack, enabling a provider, adding paid services, storing full text, changing privacy policy, introducing automated political classifications, destructive migrations or Git operations, publishing source code, deploying publicly, or introducing payments. Use local Git until publication is approved.

- The user runs all commits and pushes. Codex lists the exact files to stage and provides the staging, commit, and push commands for the user to run.
