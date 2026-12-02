import argparse
import json
import os
import sys
from pathlib import Path
from uuid import UUID

import psycopg

from .stories import correct_story, process_stories
from .evaluate_stories import evaluate


def main() -> int:
    parser = argparse.ArgumentParser(description="Process or correct eligible fixture stories")
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("process")
    evaluate_parser = commands.add_parser("evaluate")
    evaluate_parser.add_argument(
        "--file", type=Path,
        default=Path(__file__).resolve().parents[1] / "evaluation" / "articles.json",
    )
    commands.add_parser("split").add_argument("subject", metavar="ARTICLE_ID", type=UUID)
    commands.add_parser("move").add_argument("subject", metavar="ARTICLE_ID", type=UUID)
    commands.add_parser("merge").add_argument("subject", metavar="FROM_STORY_ID", type=UUID)
    for action in ("move", "merge"):
        commands.choices[action].add_argument("target", metavar="TO_STORY_ID", type=UUID)
    args = parser.parse_args()

    if args.action == "evaluate":
        print(json.dumps(evaluate(args.file), indent=2))
        return 0

    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        parser.exit(1, "DATABASE_URL is required. See .env.example.\n")
    try:
        with psycopg.connect(database_url, connect_timeout=5) as connection:
            result = (process_stories(connection) if args.action == "process"
                      else correct_story(connection, args.action, args.subject, getattr(args, "target", None)))
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    except psycopg.Error:
        print("Story operation failed. Check PostgreSQL connectivity and migrations.", file=sys.stderr)
        return 1
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
