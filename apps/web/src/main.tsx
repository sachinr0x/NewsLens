import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useParams } from "react-router";
import { readCatalog, useCatalog } from "./catalog";
import type { Article, LatestPage } from "./catalog";
import "./styles.css";

const feedPath = "/api/v1/feed/latest?limit=6";
const publicationTime = new Intl.DateTimeFormat(undefined, {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
});

function ArticleMeta({ article }: { article: Article }) {
  return (
    <div className="article-meta">
      <span className="publication">{article.source.name}</span>
      <time dateTime={article.publishedAt}>{publicationTime.format(new Date(article.publishedAt))}</time>
      {article.isFixture && <span className="article-demo">Demo</span>}
    </div>
  );
}

function ArticleCard({ article, lead = false }: { article: Article; lead?: boolean }) {
  return (
    <article id={`article-${article.id}`} tabIndex={-1} className={lead ? "article article-lead" : "article"}>
      <ArticleMeta article={article} />
      <h2>{article.headline}</h2>
      {article.description && <p>{article.description}</p>}
      {article.isFixture
        ? <Link className="article-link" to={article.originalUrl} aria-label={`Open demo source for ${article.headline}`}>Open demo source</Link>
        : <a className="article-link" href={article.originalUrl} aria-label={`Read original article for ${article.headline}`}>Read original</a>}
    </article>
  );
}

function DemoNotice() {
  return <aside className="demo-note"><strong>Demo edition</strong><span>Illustrative articles from fictional publications.</span></aside>;
}

function FeedResults({ page }: { page: LatestPage }) {
  const [items, setItems] = useState(page.items);
  const [cursor, setCursor] = useState(page.nextCursor);
  const [moreState, setMoreState] = useState<"idle" | "loading" | "error">("idle");
  const [announcement, setAnnouncement] = useState("");
  const [focusArticle, setFocusArticle] = useState<string>();
  const moreRequest = useRef<AbortController | null>(null);

  useEffect(() => () => moreRequest.current?.abort(), []);
  useEffect(() => {
    if (focusArticle) document.getElementById(`article-${focusArticle}`)?.focus();
  }, [focusArticle]);

  async function loadMore() {
    if (!cursor || moreRequest.current) return;
    const controller = new AbortController();
    moreRequest.current = controller;
    setMoreState("loading");
    try {
      const next = await readCatalog<LatestPage>(`${feedPath}&cursor=${encodeURIComponent(cursor)}`, controller.signal);
      const seen = new Set(items.map((item) => item.id));
      const additional = next.items.filter((item) => !seen.has(item.id));
      setItems([...items, ...additional]);
      setCursor(next.nextCursor);
      setMoreState("idle");
      setFocusArticle(additional[0]?.id);
      setAnnouncement(additional.length === 1 ? "One more article loaded." : `${additional.length} more articles loaded.`);
    } catch {
      if (!controller.signal.aborted) setMoreState("error");
    } finally {
      moreRequest.current = null;
    }
  }

  if (!items.length) {
    return <section className="message"><h2>No articles yet</h2><p>Check back after the next import.</p></section>;
  }

  const [lead, ...rest] = items;
  return (
    <>
      {items.some((item) => item.isFixture) && <DemoNotice />}
      <div className={rest.length ? "edition-grid" : "edition-grid single"}>
        <ArticleCard key={lead.id} article={lead} lead />
        {rest.length > 0 && <div className="side-articles">{rest.slice(0, 3).map((article) => <ArticleCard key={article.id} article={article} />)}</div>}
      </div>
      {rest.length > 3 && <div className="more-articles">{rest.slice(3).map((article) => <ArticleCard key={article.id} article={article} />)}</div>}
      <p role="status" className="screen-reader">{announcement}</p>
      {cursor && (
        <div className="pagination">
          {moreState === "error" && <p role="alert">More articles couldn’t be loaded. Try again.</p>}
          <button type="button" onClick={() => void loadMore()} disabled={moreState === "loading"}>
            {moreState === "loading" ? "Loading articles…" : "Load more articles"}
          </button>
        </div>
      )}
    </>
  );
}

function Latest() {
  const { state, retry } = useCatalog<LatestPage>(feedPath);
  useEffect(() => { document.title = "Latest | NewsLens"; }, []);
  return (
    <>
      <div className="page-heading">
        <h1>Latest<span aria-hidden="true">.</span></h1>
        <p>Publication times are shown in your local timezone.</p>
      </div>
      {state.status === "loading" && (
        <div className="loading" role="status">
          <span className="screen-reader">Loading latest articles</span>
          <div className="loading-lead" aria-hidden="true" />
          <div className="loading-list" aria-hidden="true"><div /><div /><div /></div>
        </div>
      )}
      {state.status === "error" && (
        <section className="message">
          <h2 role="alert">Latest articles are unavailable</h2>
          <p>The feed couldn’t be reached. Try again in a moment.</p>
          <button type="button" onClick={retry}>Try again</button>
        </section>
      )}
      {state.status === "ready" && <FeedResults page={state.data} />}
    </>
  );
}

function DemoArticle() {
  const { id } = useParams();
  const { state, retry } = useCatalog<Article>(`/api/v1/articles/${encodeURIComponent(id ?? "")}`);
  const headline = state.status === "ready" && state.data.isFixture ? state.data.headline : "Demo article";
  useEffect(() => { document.title = `${headline} | NewsLens`; }, [headline]);
  return (
    <section className="source-page">
      <Link className="back-link" to="/">Back to Latest</Link>
      {state.status === "loading" && <p role="status">Loading demo article…</p>}
      {state.status === "ready" && state.data.isFixture && (
        <article className="source-article">
          <DemoNotice />
          <ArticleMeta article={state.data} />
          <h1>{state.data.headline}</h1>
          {state.data.description && <p>{state.data.description}</p>}
        </article>
      )}
      {((state.status === "error" && (state.httpStatus === 404 || state.httpStatus === 400))
          || (state.status === "ready" && !state.data.isFixture)) && (
        <div className="message"><h1>Demo article unavailable</h1><p>This item may have been removed.</p></div>
      )}
      {state.status === "error" && state.httpStatus !== 404 && state.httpStatus !== 400 && (
        <div className="message">
          <h1 role="alert">Demo article unavailable</h1>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      )}
    </section>
  );
}

function App() {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (previousPath.current !== pathname) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      previousPath.current = pathname;
    }
  }, [pathname]);

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="masthead">
          <Link className="brand" to="/" aria-label="NewsLens home"><span className="lens" aria-hidden="true" />NewsLens</Link>
          <nav aria-label="Primary"><NavLink to="/" end>Latest</NavLink></nav>
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1} ref={main}>
        <Routes>
          <Route path="/" element={<Latest />} />
          <Route path="/demo/articles/:id" element={<DemoArticle />} />
          <Route path="*" element={<section className="message"><h1>Page unavailable</h1><Link to="/">Back to Latest</Link></section>} />
        </Routes>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>,
);
