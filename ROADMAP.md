# NewsLens roadmap

The effort ranges assume one developer working close to full time. Approval, licensing, and provider setup can add elapsed time.

| Milestone | Effort | Review criteria |
|---|---:|---|
| 0. Research and feasibility | Completed in the initial assessment | Agree on the fixture-first approach, rights boundaries, and proposed architecture. |
| 1. Architecture and foundation | 2–3 days | Complete. Fresh PostgreSQL, tracked migrations, executable health probes, and passing foundation checks. |
| 2. Ingestion and Latest | 3–4 days | Complete. Rerunnable fixtures, stable identity for metadata updates, and a guest feed showing actual API data. External access requires separate approval. |
| 3. Topics and story clustering | 4–5 days | Ready for review. Topic labels, measured grouping quality, an operator correction CLI, and a responsive comparison of independent and syndicated coverage. |
| 4. AI summaries | 2–3 days | Run eligible async summaries, enforce a budget, disclose provenance, and show failure states. |
| 5. Accounts and ranking | 4–5 days | Verify Google sign-in, preferences, reactions, bookmarks, Trending, For You, and account privacy controls. |
| 6. Sources, bundles, and search | 2–3 days | Search articles and stories, follow curated bundles, and display attributed ratings or honest availability states. |
| 7. Hardening | 3–4 days | Evaluate accessibility, security, latency, content removal, and primary browser journeys. |
| 8. Challenge demo | 1–2 days | Demonstrate a reproducible workflow, document results, and obtain approval for any external deployment. |

Critical path: foundation, ingestion, Latest, clustering and comparison, personalization, and browser verification.
