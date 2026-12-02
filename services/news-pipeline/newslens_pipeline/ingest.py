import sys
from pathlib import Path

from psycopg import Connection
from psycopg.rows import dict_row

from .fixtures import Article, Source, normalize_article, read_fixtures


def import_fixtures(connection: Connection, path: Path) -> dict[str, int]:
    sources, records = read_fixtures(path)
    result = {"inserted": 0, "updated": 0, "unchanged": 0, "rejected": 0}

    with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
        # Serialize fixture runs while matching two unique identities before writing.
        cursor.execute("SELECT pg_advisory_xact_lock(114653471, 2)")
        integrations = {source.slug: register_source(cursor, source) for source in sources.values()}

        for index, record in enumerate(records, start=1):
            try:
                article = normalize_article(record, sources)
                integration = integrations[article.source.slug]
                if not integration["enabled"] or not integration["storage_allowed"]:
                    raise ValueError("Source integration is disabled for ingestion")
                origin_id = integrations[article.reporting_source_slug]["source_id"]
                outcome = upsert_article(cursor, article, integration, origin_id)
            except ValueError as error:
                result["rejected"] += 1
                print(f"Fixture record {index} skipped ({error})", file=sys.stderr)
            else:
                result[outcome] += 1
    return result


def register_source(cursor, source: Source) -> dict:
    cursor.execute(
        """
        INSERT INTO newslens.sources (slug, name, website_url)
        VALUES (%s, %s, %s)
        ON CONFLICT (slug) DO NOTHING
        """,
        (source.slug, source.name, source.website_url),
    )
    cursor.execute(
        """
        INSERT INTO newslens.source_integrations
            (source_id, kind, enabled, storage_allowed, display_allowed, rights_version)
        SELECT id, 'fixture', true, true, true, 'fixture-v1'
        FROM newslens.sources WHERE slug = %s
        ON CONFLICT (source_id, kind) DO NOTHING
        """,
        (source.slug,),
    )
    cursor.execute(
        """
        SELECT i.id, i.source_id, i.enabled, i.storage_allowed, i.rights_version
        FROM newslens.source_integrations i
        JOIN newslens.sources s ON s.id = i.source_id
        WHERE s.slug = %s AND i.kind = 'fixture'
        FOR UPDATE OF i
        """,
        (source.slug,),
    )
    return cursor.fetchone()


def upsert_article(cursor, article: Article, integration: dict, origin_id) -> str:
    cursor.execute(
        """
        SELECT id, integration_id, content_hash, rights_version
        FROM newslens.articles
        WHERE canonical_url = %s OR (integration_id = %s AND provider_article_id = %s)
        FOR UPDATE
        """,
        (article.canonical_url, integration["id"], article.provider_id),
    )
    matches = cursor.fetchall()
    if len(matches) > 1 or (matches and matches[0]["integration_id"] != integration["id"]):
        raise ValueError("Conflicting article identity")

    rights_version = integration["rights_version"]
    content_hash = article.content_hash
    fields = (
        article.original_url, article.canonical_url, article.headline, article.description,
        article.published_at, content_hash, rights_version, origin_id,
    )

    if not matches:
        cursor.execute(
            """
            INSERT INTO newslens.articles (
                original_url, canonical_url, headline, description, published_at,
                content_hash, rights_version, reporting_source_id, integration_id, provider_article_id
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (*fields, integration["id"], article.provider_id),
        )
        return "inserted"

    existing = matches[0]
    if existing["content_hash"] == content_hash and existing["rights_version"] == rights_version:
        return "unchanged"

    cursor.execute(
        """
        UPDATE newslens.articles
        SET original_url = %s, canonical_url = %s, headline = %s, description = %s,
            published_at = %s, content_hash = %s, rights_version = %s,
            reporting_source_id = %s, topic_slug = NULL, updated_at = now()
        WHERE id = %s
        """,
        (*fields, existing["id"]),
    )
    return "updated"
