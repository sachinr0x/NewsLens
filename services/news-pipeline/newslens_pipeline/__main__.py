import argparse
import json
import os
import sys
from pathlib import Path

import psycopg

from .ingest import import_fixtures


def main() -> int:
    parser = argparse.ArgumentParser(description="Import project-owned NewsLens demonstration articles")
    parser.add_argument("--file", type=Path, default=Path(__file__).with_name("demo.json"))
    args = parser.parse_args()

    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        parser.exit(1, "DATABASE_URL is required. See .env.example.\n")

    try:
        with psycopg.connect(database_url, connect_timeout=5) as connection:
            result = import_fixtures(connection, args.file)
    except (OSError, ValueError) as error:
        print(f"Could not read fixture input ({type(error).__name__}). Check the file format.", file=sys.stderr)
        return 1
    except psycopg.Error:
        print("Fixture import failed. Check PostgreSQL connectivity and run the migrations.", file=sys.stderr)
        return 1

    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
