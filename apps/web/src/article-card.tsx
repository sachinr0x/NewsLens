import { Link } from "react-router";
import type { Article } from "./catalog";

const publicationTime = new Intl.DateTimeFormat(undefined, {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
});

export function PublishedTime({ value }: { value: string }) {
  return <time dateTime={value}>{publicationTime.format(new Date(value))}</time>;
}

export function ArticleMeta({ article }: { article: Article }) {
  return (
    <div className="article-meta">
      <span className="publication">{article.source.name}</span>
      <PublishedTime value={article.publishedAt} />
      {article.isFixture && <span className="article-demo">Demo</span>}
    </div>
  );
}

export function ArticleCard({ article, lead = false, showStory = true }: {
  article: Article; lead?: boolean; showStory?: boolean;
}) {
  const Heading = showStory ? "h2" : "h3";
  return (
    <article id={`article-${article.id}`} tabIndex={-1} className={lead ? "article article-lead" : "article"}>
      <ArticleMeta article={article} />
      <Heading>{article.headline}</Heading>
      {article.description && <p>{article.description}</p>}
      {(article.topic || article.reportingOrigin?.syndicated) && (
        <div className="article-context">
          {article.topic && <span className="topic-label">{article.topic.name}</span>}
          {article.reportingOrigin?.syndicated && (
            <span className="syndication-label">Syndicated from {article.reportingOrigin.name}</span>
          )}
        </div>
      )}
      <div className="article-actions">
        {article.isFixture
          ? <Link className="article-link" to={article.originalUrl} aria-label={`Open demo source for ${article.headline}`}>Open demo source</Link>
          : <a className="article-link" href={article.originalUrl} aria-label={`Read original article for ${article.headline}`}>Read original</a>}
        {showStory && article.storyId && (
          <Link className="article-link" to={`/stories/${article.storyId}`} aria-label={`View story for ${article.headline}`}>View story</Link>
        )}
      </div>
    </article>
  );
}

export function DemoNotice() {
  return <aside className="demo-note"><strong>Demo edition</strong><span>Illustrative articles from fictional publications.</span></aside>;
}
