-- Import the verified Netlify visit total into netlify_visits before switching the Worker.
-- Historical page and day details already exist in visit_counts.
CREATE TABLE IF NOT EXISTS visit_total (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  netlify_visits INTEGER NOT NULL CHECK (netlify_visits >= 0),
  cloudflare_visits INTEGER NOT NULL DEFAULT 0 CHECK (cloudflare_visits >= 0)
);
