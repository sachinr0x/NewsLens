from uuid import UUID

from psycopg import Connection
from psycopg.rows import dict_row

from .clustering import EVENT_WINDOW, VERSION, Document, choose_story, classify_topic


def process_stories(connection: Connection) -> dict[str, int]:
    counts = {"processed": 0, "created": 0, "assigned": 0, "pinned": 0}
    with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
        # Share the importer lock so text and its processed hash describe one revision.
        cursor.execute("SELECT pg_advisory_xact_lock(114653471, 2)")
        cursor.execute(
            """
            SELECT a.id, a.headline, a.description, a.published_at, a.content_hash,
                   m.story_id, m.manual
            FROM newslens.eligible_articles a
            LEFT JOIN newslens.story_members m ON m.article_id = a.id
            WHERE a.is_fixture AND (
              a.topic_slug IS NULL OR m.processed_hash IS DISTINCT FROM a.content_hash
              OR m.algorithm_version IS DISTINCT FROM %s
            )
            ORDER BY a.published_at, a.id
            """,
            (VERSION,),
        )
        for row in cursor.fetchall():
            article = to_document(row)
            topic = classify_topic(article)
            if row["manual"]:
                story_id = row["story_id"]
                counts["pinned"] += 1
            else:
                story_id = choose_story(article, candidates(cursor, article))
                if not story_id and row["story_id"] and is_only_member(cursor, row["story_id"], article.id):
                    story_id = row["story_id"]
                if story_id:
                    counts["assigned"] += 1
                else:
                    story_id = create_story(cursor)
                    counts["created"] += 1
            cursor.execute("UPDATE newslens.articles SET topic_slug = %s WHERE id = %s", (topic, article.id))
            cursor.execute(
                """
                INSERT INTO newslens.story_members (article_id, story_id, processed_hash, algorithm_version)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (article_id) DO UPDATE
                SET story_id = EXCLUDED.story_id, processed_hash = EXCLUDED.processed_hash,
                    algorithm_version = EXCLUDED.algorithm_version
                """,
                (article.id, story_id, row["content_hash"], VERSION),
            )
            counts["processed"] += 1
    return counts


def to_document(row: dict) -> Document:
    return Document(str(row["id"]), row["headline"], row["description"], row["published_at"])


def candidates(cursor, article: Document) -> list[tuple[str, Document]]:
    cursor.execute(
        """
        WITH recent AS (
          SELECT a.id, a.headline, a.description, a.published_at, m.story_id,
                 row_number() OVER (
                   PARTITION BY m.story_id, COALESCE(a.reporting_source_id, a.source_id)
                   ORDER BY (a.reporting_source_id = a.source_id) DESC NULLS LAST, a.published_at, a.id
                 ) AS origin_rank
          FROM newslens.eligible_articles a
          JOIN newslens.story_members m ON m.article_id = a.id AND m.processed_hash = a.content_hash
          JOIN newslens.stories s ON s.id = m.story_id AND s.redirect_to IS NULL
          WHERE a.is_fixture AND a.id <> %s AND a.published_at BETWEEN %s AND %s
        )
        SELECT id, headline, description, published_at, story_id
        FROM recent WHERE origin_rank = 1 ORDER BY published_at DESC, id DESC LIMIT 180
        """,
        (article.id, article.published_at - EVENT_WINDOW, article.published_at + EVENT_WINDOW),
    )
    return [(str(row["story_id"]), to_document(row)) for row in cursor.fetchall()]


def is_only_member(cursor, story_id: UUID, article_id: str) -> bool:
    cursor.execute(
        """
        SELECT NOT EXISTS (
          SELECT 1 FROM newslens.story_members m
          JOIN newslens.eligible_articles a ON a.id = m.article_id
          WHERE m.story_id = %s AND a.id <> %s
        ) AS only_member
        """,
        (story_id, article_id),
    )
    return cursor.fetchone()["only_member"]


def create_story(cursor) -> UUID:
    cursor.execute("INSERT INTO newslens.stories DEFAULT VALUES RETURNING id")
    return cursor.fetchone()["id"]


def correct_story(connection: Connection, action: str, subject: UUID, target: UUID | None) -> dict:
    with connection.transaction(), connection.cursor(row_factory=dict_row) as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(114653471, 2)")
        if action == "merge":
            require_active_story(cursor, subject)
            require_active_story(cursor, target)
            if subject == target:
                raise ValueError("Source and destination stories must differ")
            cursor.execute(
                "UPDATE newslens.story_members SET story_id = %s, manual = true WHERE story_id = %s",
                (target, subject),
            )
            cursor.execute("UPDATE newslens.stories SET redirect_to = %s WHERE id = %s", (target, subject))
            previous, article_id = subject, None
        else:
            cursor.execute(
                """
                SELECT m.story_id FROM newslens.story_members m
                JOIN newslens.eligible_articles a ON a.id = m.article_id
                WHERE m.article_id = %s AND a.is_fixture
                """,
                (subject,),
            )
            member = cursor.fetchone()
            if not member:
                raise ValueError("Article has no eligible story membership")
            previous, article_id = member["story_id"], subject
            if action == "split":
                if is_only_member(cursor, previous, str(subject)):
                    raise ValueError("Article is already the only eligible member")
                target = create_story(cursor)
            else:
                require_active_story(cursor, target)
            if previous == target:
                raise ValueError("Article already belongs to the destination story")
            cursor.execute(
                "UPDATE newslens.story_members SET story_id = %s, manual = true WHERE article_id = %s",
                (target, subject),
            )
            if action == "move":
                cursor.execute(
                    """
                    UPDATE newslens.stories s SET redirect_to = %s
                    WHERE s.id = %s AND NOT EXISTS (
                      SELECT 1 FROM newslens.story_members m WHERE m.story_id = s.id
                    )
                    """,
                    (target, previous),
                )

        cursor.execute(
            """
            INSERT INTO newslens.story_corrections (action, from_story, to_story, article_id)
            VALUES (%s, %s, %s, %s)
            """,
            (action, previous, target, article_id),
        )
    return {"action": action, "fromStory": str(previous), "toStory": str(target)}


def require_active_story(cursor, story_id: UUID | None) -> None:
    cursor.execute("SELECT id FROM newslens.stories WHERE id = %s AND redirect_to IS NULL", (story_id,))
    if not cursor.fetchone():
        raise ValueError("Story does not exist or has been merged")
