CREATE TABLE newslens.topics (
  slug text PRIMARY KEY,
  name text NOT NULL
);

INSERT INTO newslens.topics (slug, name) VALUES
  ('civic-life', 'Civic life'),
  ('transport', 'Transport'),
  ('environment', 'Environment'),
  ('education', 'Education'),
  ('technology', 'Technology'),
  ('general', 'General');

ALTER TABLE newslens.articles
  ADD COLUMN topic_slug text REFERENCES newslens.topics(slug),
  ADD COLUMN reporting_source_id uuid REFERENCES newslens.sources(id);

CREATE TABLE newslens.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  redirect_to uuid REFERENCES newslens.stories(id),
  CHECK (id <> redirect_to)
);

CREATE TABLE newslens.story_members (
  article_id uuid PRIMARY KEY REFERENCES newslens.articles(id) ON DELETE CASCADE,
  story_id uuid NOT NULL REFERENCES newslens.stories(id),
  processed_hash text NOT NULL,
  algorithm_version text NOT NULL,
  manual boolean NOT NULL DEFAULT false
);

CREATE INDEX story_members_story_idx ON newslens.story_members (story_id, article_id);

CREATE TABLE newslens.story_corrections (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action text NOT NULL CHECK (action IN ('move', 'split', 'merge')),
  from_story uuid NOT NULL REFERENCES newslens.stories(id),
  to_story uuid NOT NULL REFERENCES newslens.stories(id),
  article_id uuid REFERENCES newslens.articles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE VIEW newslens.eligible_articles AS
SELECT a.*, source.id AS source_id, source.name AS source_name,
       integration.kind = 'fixture' AS is_fixture,
       origin.name AS reporting_source_name, topic.name AS topic_name
FROM newslens.articles a
JOIN newslens.source_integrations integration ON integration.id = a.integration_id
JOIN newslens.sources source ON source.id = integration.source_id
LEFT JOIN newslens.sources origin ON origin.id = a.reporting_source_id
LEFT JOIN newslens.topics topic ON topic.slug = a.topic_slug
WHERE a.visible AND integration.enabled AND integration.storage_allowed AND integration.display_allowed
  AND a.rights_version = integration.rights_version
  AND (a.expires_at IS NULL OR a.expires_at > now());
