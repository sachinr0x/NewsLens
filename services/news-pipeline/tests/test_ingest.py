import json
import os
import subprocess
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
from uuid import UUID, uuid4

import psycopg
from psycopg import sql
from pytest import fixture

from newslens_pipeline.ingest import import_fixtures
from newslens_pipeline.evaluate_stories import evaluate
from newslens_pipeline.stories import correct_story, process_stories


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


def test_story_processing_keeps_ids_and_respects_operator_corrections(catalog_database, tmp_path):
    path = Path(__file__).resolve().parents[1] / "newslens_pipeline" / "demo.json"
    assert import_fixtures(catalog_database, path)["inserted"] == 11
    assert process_stories(catalog_database) == dict(processed=11, created=9, assigned=2, pinned=0)
    assert process_stories(catalog_database)["processed"] == 0

    group = catalog_database.execute(
        """
        SELECT a.id, a.provider_article_id, m.story_id, a.topic_slug
        FROM newslens.eligible_articles a JOIN newslens.story_members m ON m.article_id = a.id
        WHERE a.provider_article_id IN ('libraries-after-hours', 'quiet-desks', 'maple-square-library-reprint')
        ORDER BY a.provider_article_id
        """
    ).fetchall()
    assert len(group) == 3
    assert len({row[2] for row in group}) == 1
    assert {row[3] for row in group} == {"civic-life"}
    article_id, _, story_id, _ = group[-1]

    split = correct_story(catalog_database, "split", article_id, None)
    assert split["fromStory"] == str(story_id)
    split_id = split["toStory"]

    document = json.loads(path.read_text(encoding="utf-8"))
    document["articles"] = [row for row in document["articles"] if row["id"] == "quiet-desks"]
    document["articles"][0]["headline"] = "Maple Square Library pilot draws evening visitors"
    edited = tmp_path / "edit.json"
    edited.write_text(json.dumps(document), encoding="utf-8")
    assert import_fixtures(catalog_database, edited)["updated"] == 1
    assert process_stories(catalog_database)["pinned"] == 1
    member = catalog_database.execute(
        "SELECT story_id, manual FROM newslens.story_members WHERE article_id = %s", (article_id,),
    ).fetchone()
    assert str(member[0]) == split_id and member[1]

    moved = correct_story(catalog_database, "move", article_id, story_id)
    assert moved["fromStory"] == split_id and moved["toStory"] == str(story_id)
    assert catalog_database.execute(
        "SELECT redirect_to FROM newslens.stories WHERE id = %s", (split_id,),
    ).fetchone()[0] == story_id
    copies = catalog_database.execute(
        """
        SELECT count(DISTINCT a.source_id), count(DISTINCT a.reporting_source_id)
        FROM newslens.eligible_articles a JOIN newslens.story_members m ON m.article_id = a.id
        WHERE m.story_id = %s
        """,
        (story_id,),
    ).fetchone()
    assert copies == (3, 2)

    split_again = correct_story(catalog_database, "split", article_id, None)
    merge = correct_story(catalog_database, "merge", UUID(split_again["toStory"]), story_id)
    assert merge["toStory"] == str(story_id)
    assert catalog_database.execute("SELECT count(*) FROM newslens.story_corrections").fetchone()[0] == 4


def test_lexical_matcher_on_labeled_regression_cases():
    path = Path(__file__).resolve().parents[1] / "evaluation" / "articles.json"
    result = evaluate(path)
    assert result["lexical"]["precision"] >= 0.9
    assert result["lexical"]["recall"] >= 0.8
    assert result["lexical"]["f1"] > result["baselineTopicAndTime"]["f1"]
