import { useEffect } from "react";
import { Link, useParams } from "react-router";
import { ArticleCard, DemoNotice, PublishedTime } from "./article-card";
import { useCatalog } from "./catalog";
import type { StoryDetail, StorySummary } from "./catalog";

function CoverageCounts({ story }: { story: StorySummary }) {
  return (
    <ul className="coverage-counts" aria-label="Coverage totals">
      <li><strong>{story.publicationCount}</strong> {story.publicationCount === 1 ? "publication" : "publications"}</li>
      <li><strong>{story.knownOriginCount}</strong> known reporting {story.knownOriginCount === 1 ? "origin" : "origins"}</li>
    </ul>
  );
}

function StoryError({ retry }: { retry: () => void }) {
  return (
    <div className="message">
      <h2 role="alert">Coverage couldn’t be loaded</h2>
      <button type="button" onClick={retry}>Try again</button>
    </div>
  );
}

export function Stories() {
  const { state, retry } = useCatalog<{ items: StorySummary[] }>("/api/v1/stories");
  useEffect(() => { document.title = "Stories | NewsLens"; }, []);
  return (
    <>
      <div className="page-heading">
        <h1>Stories<span aria-hidden="true">.</span></h1>
        <p>Explore how different publications covered an event.</p>
      </div>
      {state.status === "loading" && <p role="status">Loading stories…</p>}
      {state.status === "error" && <StoryError retry={retry} />}
      {state.status === "ready" && (
        <>
          {state.data.items.some((story) => story.isFixture) && <DemoNotice />}
          {state.data.items.length === 0 && <section className="message"><h2>No stories yet</h2><p>Check back after articles are grouped.</p></section>}
          <ul className="story-index">
            {state.data.items.map((story) => (
              <li key={story.id}>
                <div className="article-context">
                  {story.topic && <span className="topic-label">{story.topic.name}</span>}
                  {story.isFixture && <span className="article-demo">Demo</span>}
                </div>
                <h2><Link to={`/stories/${story.id}`}>{story.headline}</Link></h2>
                <CoverageCounts story={story} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export function StoryPage() {
  const { id } = useParams();
  const { state, retry } = useCatalog<StoryDetail>(`/api/v1/stories/${encodeURIComponent(id ?? "")}`);
  const headline = state.status === "ready" ? state.data.headline : "Story coverage";
  useEffect(() => { document.title = `${headline} | NewsLens`; }, [headline]);

  return (
    <div className="story-page">
      <Link className="back-link" to="/stories">Back to Stories</Link>
      {state.status !== "ready" && <h1>Story coverage</h1>}
      {state.status === "loading" && <p role="status">Loading story coverage…</p>}
      {state.status === "error" && (state.httpStatus === 400 || state.httpStatus === 404
        ? <div className="message"><h2>Story unavailable</h2><p>There’s no eligible coverage for this story.</p></div>
        : <StoryError retry={retry} />)}
      {state.status === "ready" && <StoryCoverage story={state.data} />}
    </div>
  );
}

function StoryCoverage({ story }: { story: StoryDetail }) {
  return (
    <>
      <header className="story-header">
        {story.isFixture && <DemoNotice />}
        {story.topic && <span className="topic-label">{story.topic.name}</span>}
        <h1>{story.headline}</h1>
        <p className="headline-credit">Headline from <strong>{story.headlineSource}</strong></p>
        <CoverageCounts story={story} />
        <div className="story-dates">
          <span>First published <PublishedTime value={story.firstPublishedAt} /></span>
          <span>Latest coverage <PublishedTime value={story.lastPublishedAt} /></span>
        </div>
      </header>
      <section className="coverage-section" aria-labelledby="coverage-heading">
        <h2 id="coverage-heading">Compare coverage</h2>
        {story.publicationCount === 1 && <p>Coverage is currently available from one publication.</p>}
        <div className="coverage-grid">
          {story.articles.map((article) => <ArticleCard article={article} key={article.id} showStory={false} />)}
        </div>
      </section>
      <section className="coverage-section" aria-labelledby="timeline-heading">
        <h2 id="timeline-heading">Coverage timeline</h2>
        <ol className="coverage-timeline">
          {story.articles.map((article) => (
            <li key={article.id}>
              <PublishedTime value={article.publishedAt} />
              <a href={`#article-${article.id}`}>{article.source.name}</a>
              {article.reportingOrigin?.syndicated && <span>Syndicated from {article.reportingOrigin.name}</span>}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
