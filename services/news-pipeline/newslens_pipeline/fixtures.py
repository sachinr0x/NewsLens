import hashlib
import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
TRACKERS = {"fbclid", "gclid"}


@dataclass(frozen=True)
class Source:
    slug: str
    name: str

    @property
    def website_url(self) -> str:
        return f"https://{self.slug}.example.invalid"


@dataclass(frozen=True)
class Article:
    source: Source
    provider_id: str
    original_url: str
    canonical_url: str
    headline: str
    description: str | None
    published_at: datetime
    reporting_source_slug: str

    @property
    def content_hash(self) -> str:
        data = [self.canonical_url, self.headline, self.description, self.published_at.isoformat(),
                self.reporting_source_slug]
        encoded = json.dumps(data, ensure_ascii=False).encode("utf-8")
        return hashlib.sha256(encoded).hexdigest()


def read_fixtures(path: Path) -> tuple[dict[str, Source], list]:
    document = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(document, dict):
        raise ValueError("Expected a fixture object")

    source_records = document.get("sources")
    articles = document.get("articles")
    if not isinstance(source_records, list) or not isinstance(articles, list):
        raise ValueError("Expected sources and articles lists")

    sources = {}
    for record in source_records:
        if not isinstance(record, dict):
            raise ValueError("Expected a source object")
        slug = read_slug(record.get("slug"), "source slug")
        if slug in sources:
            raise ValueError("Duplicate source slug")
        sources[slug] = Source(slug, read_text(record.get("name"), "source name", 100))
    return sources, articles


def normalize_article(record: object, sources: dict[str, Source]) -> Article:
    if not isinstance(record, dict):
        raise ValueError("Expected an article object")
    slug = read_slug(record.get("source"), "source")
    if slug not in sources:
        raise ValueError("Unknown source")

    source = sources[slug]
    origin = read_slug(record.get("reporting_source", slug), "reporting source")
    if origin not in sources:
        raise ValueError("Unknown reporting source")
    original_url = read_text(record.get("url"), "URL", 2_048)
    description = record.get("description")
    return Article(
        source=source,
        provider_id=read_slug(record.get("id"), "article ID"),
        original_url=original_url,
        canonical_url=canonicalize_url(original_url, source),
        headline=read_text(record.get("headline"), "headline", 280),
        description=None if description is None else read_text(description, "description", 800),
        published_at=read_timestamp(record.get("published_at")),
        reporting_source_slug=origin,
    )


def read_slug(value: object, field: str) -> str:
    if not isinstance(value, str) or len(value) > 100 or not SLUG.fullmatch(value):
        raise ValueError(f"Invalid {field}")
    return value


def read_text(value: object, field: str, maximum: int) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > maximum:
        raise ValueError(f"Invalid {field}")
    if any(ord(char) < 32 or 0xD800 <= ord(char) <= 0xDFFF for char in value):
        raise ValueError(f"Invalid {field}")
    return value.strip()


def canonicalize_url(url: str, source: Source) -> str:
    if any(char.isspace() for char in url) or "\\" in url:
        raise ValueError("Invalid fixture URL")
    parts = urlsplit(url)
    expected_host = urlsplit(source.website_url).hostname
    if parts.scheme != "https" or parts.netloc.lower() not in {expected_host, f"{expected_host}:443"}:
        raise ValueError("Fixture URL does not match its source")
    if not parts.path.startswith("/articles/") or parts.path == "/articles/":
        raise ValueError("Missing fixture article path")
    query = parse_qsl(parts.query, keep_blank_values=True, max_num_fields=80)
    retained = [(key, value) for key, value in query
                if not key.lower().startswith("utm_") and key.lower() not in TRACKERS]
    return urlunsplit(("https", expected_host, parts.path, urlencode(retained), ""))


def read_timestamp(value: object) -> datetime:
    if not isinstance(value, str) or len(value) > 40 or "T" not in value:
        raise ValueError("Invalid publication timestamp")
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None:
            raise ValueError("Publication timestamp needs a timezone")
        return parsed.astimezone(UTC)
    except (ValueError, OverflowError) as error:
        raise ValueError("Invalid publication timestamp") from error
