# Topic and event grouping

## Implementation

The fixture importer stores the original reporting publisher when known. Bundled fixtures use their own source by default. A reprint can explicitly name another source. Processing assigns one topical label from a small vocabulary and one story ID per article. It processes eligible fixtures with missing assignments, changed hashes, or an older algorithm version. The operator runs it after ingestion with `npm run stories:process`.

The matcher compares up to 180 prior assigned representatives within 72 hours of publication. It keeps one representative per known reporting origin per story, preferring the original publication where available. Terms are normalized and headline terms receive more weight. Inverse document frequency reduces the weight of common words in the candidate set. Cosine similarity compares the resulting vectors. Named phrases and event cues reject conflicting locations or activities, and distinct shared terms supply evidence beyond an entity name. When the top matching stories score within 0.06 of one another, the processor leaves a singleton. A story with several representatives needs corroborating similarity from at least two of them.

Assignments are transactional and share the importer lock. Each membership saves its input hash and algorithm version. Operators can pin corrections with `stories:correct move` or `split`. Merge moves memberships to a surviving ID and preserves the old story link as an alias. These operations write an audit record. Public coverage uses the same eligibility view as Latest and recalculates its title and counts after suppression, expiry, or rights changes.

## Alternatives and results

Topic plus publication time was the simplest baseline. It over-grouped distinct events involving the same organization. A compact local sentence encoder such as MiniLM could increase recall when articles paraphrase the same event. Embeddings still need time and event constraints, use extra CPU and memory, and require permissions for processing the input. This milestone uses deterministic rules and sparse weights with no added runtime dependency. A model should earn its place on a larger, separately labeled corpus before deployment. [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) · [Entity-aware news clustering research](https://aclanthology.org/2021.eacl-main.198/)

Run `npm run stories:evaluate` for the pairwise comparison using the [22 synthetic articles](../services/news-pipeline/evaluation/articles.json). A true pair consists of two items labeled as coverage of the same event. Precision measures how many predicted pairs were correct. Recall measures how many labeled pairs the algorithm found.

| Matcher | Precision | Recall | F1 | False merges | False splits |
|---|---:|---:|---:|---:|---:|
| Topic plus 72-hour time window | 16.4% | 90.0% | 27.7% | 46 | 1 |
| TF-IDF, entity and event cues, time window | 100.0% | 90.0% | 94.7% | 0 | 1 |

The matcher found 9 of 10 labeled pairs. The remaining split was between two differently worded school-garden reports. The evaluation set is synthetic and was used to diagnose the matcher. These results are a regression baseline. Evaluate real-world readiness separately on a larger independently labeled corpus with the required processing rights.

## Manual correction commands

```powershell
npm.cmd run stories:correct -- split ARTICLE_UUID
npm.cmd run stories:correct -- move ARTICLE_UUID STORY_UUID
npm.cmd run stories:correct -- merge OLD_STORY_UUID SURVIVING_STORY_UUID
```

Use the IDs from the story URL and article JSON. Try edits on a separate development database during testing. The story index lists up to 20 by default. The comparison page shows eligible members in publication order, and credits a headline to the publication that supplied it.
