-- Full-text search (Phase 4, H5, ADR-041).
--
-- Prisma can't describe these, so they are written by hand (like the topic
-- name index in L2). Prisma ignores functions and expression indexes, so
-- `prisma migrate diff` stays empty.
--
-- Language-neutral: the 'simple' configuration lowercases words and nothing
-- else (no stemming, no stop words), so English, Amharic, Afaan Oromo and any
-- other language are indexed word for word. Queries use prefix matching.
--
-- Ethiopic punctuation (፠ ፡ ። ፣ ፤ ፥ ፦ ፧ ፨, U+1360–U+1368) is turned into
-- spaces first. Whether Postgres splits words on it depends on the
-- database's locale: under LC_CTYPE=C, "ዓለም፡ትምህርት።" is one word. Translating
-- first gives the same result on every server.

CREATE FUNCTION cp_search_vector(input TEXT) RETURNS tsvector
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN to_tsvector('simple'::regconfig, translate(coalesce(input, ''), '፠፡።፣፤፥፦፧፨', '         '));

-- Journal entries: the title counts most (A), the rest of the text next (B).
CREATE FUNCTION cp_activity_search(title TEXT, description TEXT, learned TEXT, practiced TEXT, confused_by TEXT, next_steps TEXT) RETURNS tsvector
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN setweight(cp_search_vector(title), 'A')
      || setweight(cp_search_vector(coalesce(description, '') || ' ' || coalesce(learned, '') || ' ' || coalesce(practiced, '') || ' ' || coalesce(confused_by, '') || ' ' || coalesce(next_steps, '')), 'B');

-- Library entries: title (A); author, site and description or note (B); text read from a file (C).
CREATE FUNCTION cp_resource_search(title TEXT, author TEXT, domain TEXT, description TEXT, extracted_text TEXT) RETURNS tsvector
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN setweight(cp_search_vector(title), 'A')
      || setweight(cp_search_vector(coalesce(author, '') || ' ' || coalesce(domain, '') || ' ' || coalesce(description, '')), 'B')
      || setweight(cp_search_vector(extracted_text), 'C');

CREATE INDEX "learning_activity_search_idx" ON "learning_activity"
  USING gin (cp_activity_search("title", "description", "learned", "practiced", "confusedBy", "nextSteps"));

CREATE INDEX "resource_search_idx" ON "resource"
  USING gin (cp_resource_search("title", "author", "domain", "description", "extractedText"));

CREATE INDEX "topic_search_idx" ON "topic"
  USING gin (cp_search_vector("name"));
