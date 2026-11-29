CREATE TABLE newslens.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  website_url text NOT NULL
);

CREATE TABLE newslens.source_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL REFERENCES newslens.sources(id),
  kind text NOT NULL CHECK (kind IN ('fixture', 'rss', 'api')),
  enabled boolean NOT NULL DEFAULT false,
  storage_allowed boolean NOT NULL DEFAULT false,
  display_allowed boolean NOT NULL DEFAULT false,
  rights_version text NOT NULL,
  UNIQUE (source_id, kind)
);

CREATE TABLE newslens.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES newslens.source_integrations(id),
  provider_article_id text NOT NULL,
  original_url text NOT NULL,
  canonical_url text NOT NULL UNIQUE,
  headline text NOT NULL,
  description text,
  published_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  content_hash text NOT NULL,
  rights_version text NOT NULL,
  expires_at timestamptz,
  visible boolean NOT NULL DEFAULT true,
  UNIQUE (integration_id, provider_article_id)
);

CREATE INDEX articles_latest_visible_idx
  ON newslens.articles (published_at DESC, id DESC)
  WHERE visible;

