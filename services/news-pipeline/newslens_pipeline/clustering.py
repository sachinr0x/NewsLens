"""Deterministic topic and event matching on eligible English metadata."""

import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import cached_property


VERSION = "lexical-v2"
EVENT_WINDOW = timedelta(hours=72)
AMBIGUITY_MARGIN = 0.06
STOP_WORDS = set("""
    a about after against all also an and are as at be been before being between but by can could
    did do does during each for from had has have how in into is it its may more new of on one or our
    out over said she so some than that the their them then there these they this those through to
    under up use very was we were what when where which while who will with would you
""".split())
ALIASES = {
    "hours": "hour", "evenings": "evening", "late": "evening",
    "opens": "open", "opening": "open", "opened": "open", "extended": "extend",
    "extends": "extend", "extension": "extend", "trials": "pilot", "trial": "pilot",
    "desks": "desk", "maps": "map", "mapping": "map", "routes": "route",
    "buses": "bus", "trees": "tree", "schools": "school", "students": "student",
    "gardens": "garden", "flooding": "flood", "fairs": "fair", "books": "book",
    "reopens": "open", "reopening": "open",
}
TOPIC_TERMS = {
    "transport": {"transit", "bus", "rail", "train", "station", "platform", "route", "timetable"},
    "environment": {"shade", "heat", "tree", "seed", "rainfall", "climate", "water", "river", "flood"},
    "education": {"school", "classroom", "teacher", "lesson", "curriculum", "campus"},
    "civic-life": {"library", "neighbor", "residents", "workshop", "repair", "community", "council", "volunteer"},
    "technology": {"software", "robot", "internet", "network", "technology", "satellite"},
}
EVENT_CUES = (
    frozenset({"evening", "hour"}), frozenset({"book", "fair"}),
    frozenset({"bus", "map"}), frozenset({"bus", "reroute"}),
    frozenset({"shade", "heat"}), frozenset({"tree", "inventory"}),
    frozenset({"river", "cleanup"}), frozenset({"river", "flood"}),
)
ENTITY_PATTERN = re.compile(r"(?<!\w)(?:[A-Z][a-z][\w-]*\s+){1,4}[A-Z][a-z][\w-]*")


def terms(text: str) -> list[str]:
    text = re.sub(r"\bafter[ -]hours\b|\bafter dark\b", "evening hour", text.casefold())
    words = re.findall(r"[^\W_]+", text)
    return [ALIASES.get(word, word) for word in words if word not in STOP_WORDS and len(word) > 1]


@dataclass(frozen=True)
class Document:
    id: str
    headline: str
    description: str | None
    published_at: datetime

    @cached_property
    def headline_terms(self) -> Counter:
        return Counter(terms(self.headline))

    @cached_property
    def term_counts(self) -> Counter:
        return self.headline_terms + self.headline_terms + Counter(terms(self.description or ""))

    @cached_property
    def entities(self) -> set[str]:
        phrases = (terms(match.group()) for text in (self.headline, self.description or "")
                   for match in ENTITY_PATTERN.finditer(text))
        return {" ".join(phrase) for phrase in phrases if len(phrase) > 1}

    @cached_property
    def cues(self) -> set[frozenset[str]]:
        return {cue for cue in EVENT_CUES if cue.issubset(self.term_counts)}


def classify_topic(document: Document) -> str:
    scores = {topic: sum(document.headline_terms[word] * 2 + int(word in document.term_counts)
                         for word in vocabulary)
              for topic, vocabulary in TOPIC_TERMS.items()}
    best = max(scores, key=scores.__getitem__)
    return best if scores[best] else "general"


def choose_story(document: Document, candidates: list[tuple[str, Document]]) -> str | None:
    recent = [(story_id, other) for story_id, other in candidates
              if abs(document.published_at - other.published_at) <= EVENT_WINDOW]
    if not recent:
        return None

    counts = Counter(document.term_counts.keys())
    for _, other in recent:
        counts.update(other.term_counts.keys())
    size = len(recent) + 1
    idf = {term: 1 + math.log((1 + size) / (1 + count)) for term, count in counts.items()}
    vector = normalized_vector(document, idf)

    groups: dict[str, list[float]] = defaultdict(list)
    for story_id, other in recent:
        # Callers supply candidates in a stable order. Bound comparisons per story.
        if len(groups[story_id]) >= 3:
            continue
        groups[story_id].append(pair_score(document, other, vector, idf))

    qualified = []
    for story_id, scores in groups.items():
        matches = sorted((score for score in scores if score > 0), reverse=True)
        if len(matches) >= min(2, len(scores)):
            qualified.append((sum(matches[:2]) / min(2, len(matches)), story_id))
    qualified.sort(reverse=True)
    if not qualified or (len(qualified) > 1 and qualified[0][0] - qualified[1][0] < AMBIGUITY_MARGIN):
        return None
    return qualified[0][1]


def normalized_vector(document: Document, idf: dict[str, float]) -> dict[str, float]:
    weighted = {term: (1 + math.log(count)) * idf[term] for term, count in document.term_counts.items()}
    norm = math.sqrt(sum(weight ** 2 for weight in weighted.values()))
    return {term: weight / norm for term, weight in weighted.items()}


def pair_score(document: Document, other: Document, vector: dict[str, float], idf: dict[str, float]) -> float:
    common_entities = document.entities & other.entities
    if (document.entities and other.entities and not common_entities
            or document.cues and other.cues and not document.cues & other.cues):
        return 0

    shared = document.term_counts.keys() & other.term_counts.keys()
    entity_words = {word for entity in common_entities for word in entity.split()}
    if len(shared - entity_words) < (2 if common_entities else 3):
        return 0

    other_vector = normalized_vector(other, idf)
    cosine = sum(vector[word] * other_vector[word] for word in sorted(shared))
    threshold = 0.27 if common_entities else 0.42
    return cosine if cosine >= threshold else 0
