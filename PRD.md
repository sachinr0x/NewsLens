# NewsLens product requirements

## Goal

Help English-language readers discover events relevant to them and see how different publications cover the same event. Start with readers in India and abroad who want a concise daily overview, and students and researchers who need to trace coverage to its original sources.

## Reader journeys

| Reader need | MVP behavior | Acceptance |
|---|---|---|
| Browse without an account | Latest and Trending, with topic, source, and region controls where available | A guest can open a story or article and follow the original source link on desktop or mobile. |
| Compare coverage | Story pages group coverage and distinguish publisher, publication time, and known reporting origin | A labeled demo shows independent coverage and a syndicated copy, with accurate counts and provenance. |
| Understand an article quickly | Background-generated briefs from sufficient permitted text | Briefs show AI disclosure and input coverage. Article metadata remains visible during failure. |
| Personalize without losing control | Google sign-in, optional onboarding, editable interests, feedback, bookmarks, and a For You explanation | Two profiles receive different feeds, and privacy actions preserve account isolation. |
| Find and revisit material | Search articles and stories, follow curated bundles, and open saved items | Search and saved articles return visible data only. |
| Understand source labels | Show attributed licensed publication ratings, disagreements, or an unrated or inapplicable state | Every displayed rating has provenance and political context. |
| Manage account data | Control behavioral history, reset personalization, export relevant data, or delete the account | Private endpoints require the owning session and deletion invalidates it. |

## Requirements

- Support approved content ingestion, validation, normalization, deduplication, attribution, and storage with rights-aware retention.
- Classify topics, incrementally cluster event coverage, and provide correction controls. Keep basic operational health, job inspection, and content removal available to operators.
- Support keyboard and mobile navigation. Target WCAG 2.2 AA and p95 feed API latency under 500 ms on a defined local load profile.
- Treat 30-minute refresh and 8–12 sources as targets subject to permissions and quotas. Provide a reproducible fixture mode with no provider credentials.
- Measure clustering precision and recall, factual fidelity on reviewed briefs, and source concentration in the recommendation feed. Validate that users can identify two sources, a story recommendation reason, and an AI brief in a small user study.
- Require automated coverage for primary journeys, security boundaries, and ingestion failures. Document local setup, deployment prerequisites, evaluation results, known limits, and the demonstration workflow.

## Deferred

Advanced analytics, bookmark collections, user bundles, newsletters, offline reading, payments, multilingual processing, native apps, social features, and a public API. External providers, hosted AI, public deployment, ratings, and full text have approval checkpoints.
