import json
import os
import subprocess
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from uuid import uuid4

import psycopg
from psycopg import sql
from pytest import fixture

from newslens_pipeline.ingest import import_fixtures


@fixture
def catalog_database():
    database_url = os.environ["DATABASE_URL"]
    name = "newslens_test_" + uuid4().hex
    parts = urlsplit(database_url)
    test_url = urlunsplit(parts._replace(path="/" + name))
    repo = Path(__file__).resolve().parents[3]

    with psycopg.connect(database_url, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        try:
            subprocess.run(
                ["node", "apps/api/scripts/migrate.ts"],
                cwd=repo,
                env={**os.environ, "DATABASE_URL": test_url},
                check=True,
            )
            with psycopg.connect(test_url, autocommit=True) as connection:
                yield connection
        finally:
            admin.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))


def test_fixture_import_preserves_identity_and_rejects_malformed_rows(catalog_database, tmp_path):
    path = tmp_path / "fixtures.json"
    article = {
        "source": "test-journal",
        "id": "library-update",
        "url": "https://test-journal.example.invalid/articles/library?edition=2&utm_source=demo",
        "headline": "The library opens late",
        "description": "A fictional schedule change.",
        "published_at": "2026-11-27T19:30:00.123456+05:30",
    }
    duplicates = [
        dict(article, id="bad-date", published_at="yesterday"),
        dict(article, id="bad-url", url="https://other.example.invalid/articles/library"),
        dict(article, id="missing-zone", published_at="2026-11-27T19:30:00"),
        dict(article, id="tracking-copy",
             url="https://TEST-JOURNAL.example.invalid:443/articles/library?edition=2&gclid=x#top"),
    ]
    document = {"sources": [{"slug": "test-journal", "name": "Test Journal"}],
                "articles": [article, *duplicates]}
    path.write_text(json.dumps(document), encoding="utf-8")
    assert import_fixtures(catalog_database, path) == dict(inserted=1, updated=0, unchanged=1, rejected=3)
    assert import_fixtures(catalog_database, path) == dict(inserted=0, updated=0, unchanged=2, rejected=3)

    original = catalog_database.execute(
        "SELECT id, headline, canonical_url, published_at FROM newslens.articles"
    ).fetchone()
    assert original[1:3] == (
        article["headline"], "https://test-journal.example.invalid/articles/library?edition=2",
    )
    assert original[3].isoformat() == "2026-11-27T14:00:00.123456+00:00"

    revised = dict(article, headline="Library pilot opens late on Fridays")
    document["articles"] = [revised]
    path.write_text(json.dumps(document), encoding="utf-8")
    assert import_fixtures(catalog_database, path) == dict(inserted=0, updated=1, unchanged=0, rejected=0)
    assert catalog_database.execute("SELECT id, headline FROM newslens.articles").fetchall() == [
        (original[0], revised["headline"]),
    ]

    catalog_database.execute("UPDATE newslens.source_integrations SET enabled = false")
    assert import_fixtures(catalog_database, path) == dict(inserted=0, updated=0, unchanged=0, rejected=1)
