import json
from datetime import datetime
from itertools import combinations
from pathlib import Path

from .clustering import EVENT_WINDOW, Document, choose_story, classify_topic


def evaluate(path: Path) -> dict:
    records = json.loads(path.read_text(encoding="utf-8"))
    documents = [
        Document(str(index), record["headline"], record["description"],
                 datetime.fromisoformat(record["publishedAt"]))
        for index, record in enumerate(records)
    ]
    predicted: dict[str, str] = {}
    topic_baseline: dict[str, str] = {}
    latest_by_topic: dict[str, Document] = {}
    chronological = sorted(documents, key=lambda doc: (doc.published_at, doc.id))
    for index, document in enumerate(chronological):
        by_origin = {}
        for previous in reversed(chronological[:index]):
            if document.published_at - previous.published_at > EVENT_WINDOW:
                break
            origin = records[int(previous.id)].get("origin", previous.id)
            key = (predicted[previous.id], origin)
            representative = by_origin.get(key)
            if not representative or ((previous.id != origin, previous.published_at, previous.id)
                                      < (representative.id != origin, representative.published_at, representative.id)):
                by_origin[key] = previous
        candidates = sorted(
            ((story_id, previous) for (story_id, _), previous in by_origin.items()),
            key=lambda item: (item[1].published_at, item[1].id),
            reverse=True,
        )
        predicted[document.id] = choose_story(document, candidates[:180]) or document.id
        topic = classify_topic(document)
        previous = latest_by_topic.get(topic)
        topic_baseline[document.id] = (topic_baseline[previous.id] if previous
                                       and document.published_at - previous.published_at <= EVENT_WINDOW
                                       else document.id)
        latest_by_topic[topic] = document

    expected = {str(index): record["event"] for index, record in enumerate(records)}
    return {
        "articles": len(records),
        "baselineTopicAndTime": scores(expected, topic_baseline),
        "lexical": scores(expected, predicted),
    }


def scores(expected: dict[str, str], assigned: dict[str, str]) -> dict:
    true_pairs = predicted_pairs = matched = 0
    false_merges = []
    false_splits = []
    for first, second in combinations(expected, 2):
        same_event = expected[first] == expected[second]
        same_story = assigned[first] == assigned[second]
        true_pairs += same_event
        predicted_pairs += same_story
        matched += same_event and same_story
        if same_story and not same_event:
            false_merges.append([first, second])
        if same_event and not same_story:
            false_splits.append([first, second])
    precision = matched / predicted_pairs if predicted_pairs else 0
    recall = matched / true_pairs if true_pairs else 0
    return {
        "precision": precision, "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0,
        "matchedPairs": matched, "expectedPairs": true_pairs, "predictedPairs": predicted_pairs,
        "falseMerges": false_merges, "falseSplits": false_splits,
    }
