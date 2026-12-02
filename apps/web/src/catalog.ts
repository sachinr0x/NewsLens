import { useEffect, useState } from "react";

export interface Article {
  id: string;
  headline: string;
  description: string | null;
  publishedAt: string;
  source: { id: string; name: string };
  originalUrl: string;
  isFixture: boolean;
  storyId: string | null;
  topic: { slug: string; name: string } | null;
  reportingOrigin: { id: string; name: string; syndicated: boolean } | null;
}

export interface StorySummary {
  id: string;
  headline: string;
  headlineSource: string;
  topic: Article["topic"];
  publicationCount: number;
  knownOriginCount: number;
  firstPublishedAt: string;
  lastPublishedAt: string;
  isFixture: boolean;
}

export interface StoryDetail extends StorySummary {
  articles: Article[];
}

export interface LatestPage {
  items: Article[];
  nextCursor: string | null;
}

type LoadState<T> = { status: "loading" } | { status: "ready"; data: T }
  | { status: "error"; httpStatus?: number };

class CatalogError extends Error {
  readonly httpStatus: number;

  constructor(httpStatus: number) {
    super("Catalog request failed");
    this.httpStatus = httpStatus;
  }
}

export async function readCatalog<T>(path: string, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(8_000);
  const response = await fetch(path, {
    headers: { Accept: "application/json" },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    throw new CatalogError(response.status);
  }
  return response.json();
}

export function useCatalog<T>(path: string) {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void readCatalog<T>(path, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setState({ status: "ready", data }); },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", httpStatus: error instanceof CatalogError ? error.httpStatus : undefined });
        }
      },
    );
    return () => controller.abort();
  }, [path, attempt]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  }

  return { state, retry };
}
