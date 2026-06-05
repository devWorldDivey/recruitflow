-- RecruitFlow Database Schema v1.0

CREATE TABLE IF NOT EXISTS job_openings (
  id            SERIAL PRIMARY KEY,
  job_id        VARCHAR(20) UNIQUE NOT NULL,
  title         VARCHAR(200) NOT NULL,
  department    VARCHAR(100),
  location      VARCHAR(150),
  job_type      VARCHAR(50) DEFAULT 'Full Time',
  status        VARCHAR(20) DEFAULT 'Open',
  description   TEXT,
  responsibilities TEXT,
  requirements  TEXT,
  salary        VARCHAR(100),
  posted_date   DATE DEFAULT CURRENT_DATE,
  closing_date  DATE,
  source_url    VARCHAR(300),
  created_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applicants (
  id            SERIAL PRIMARY KEY,
  uid           VARCHAR(20) UNIQUE,
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100),
  email         VARCHAR(200) NOT NULL,
  phone         VARCHAR(50),
  country       VARCHAR(100),
  job_id        VARCHAR(20) REFERENCES job_openings(job_id),
  position      VARCHAR(200),
  cover_letter  TEXT,
  stage         VARCHAR(30) DEFAULT 'Applied',
  source        VARCHAR(50) DEFAULT 'careers_website',
  applied_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cv_files (
  id            SERIAL PRIMARY KEY,
  applicant_id  INT REFERENCES applicants(id) ON DELETE CASCADE,
  file_name     VARCHAR(300),
  file_path     VARCHAR(500),
  file_size     INT,
  extracted_text TEXT,
  uploaded_at   TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_screenings (
  id            SERIAL PRIMARY KEY,
  applicant_id  INT REFERENCES applicants(id) ON DELETE CASCADE,
  score         INT,
  verdict       VARCHAR(20),
  summary       TEXT,
  strengths     JSONB DEFAULT '[]',
  gaps          JSONB DEFAULT '[]',
  score_exp     INT,
  score_skills  INT,
  score_cv      INT,
  score_letter  INT,
  screened_at   TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS interviews (
  id                   SERIAL PRIMARY KEY,
  applicant_id         INT REFERENCES applicants(id) ON DELETE CASCADE,
  round                INT DEFAULT 1,
  interview_type       VARCHAR(50),
  scheduled_date       DATE,
  scheduled_time       TIME,
  interviewer          VARCHAR(200),
  mode                 VARCHAR(30),
  status               VARCHAR(20) DEFAULT 'Scheduled',
  feedback             TEXT,
  rating_technical     INT,
  rating_communication INT,
  rating_culture_fit   INT,
  rating_overall       INT,
  recommendation       VARCHAR(20),
  created_at           TIMESTAMP DEFAULT NOW(),
  updated_at           TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS offers (
  id            SERIAL PRIMARY KEY,
  applicant_id  INT REFERENCES applicants(id) ON DELETE CASCADE,
  salary        VARCHAR(100),
  start_date    DATE,
  status        VARCHAR(20) DEFAULT 'Draft',
  sent_at       TIMESTAMP,
  expires_at    TIMESTAMP,
  accepted_at   TIMESTAMP,
  notes         TEXT,
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_log (
  id            SERIAL PRIMARY KEY,
  applicant_id  INT REFERENCES applicants(id),
  to_email      VARCHAR(200),
  subject       VARCHAR(300),
  template      VARCHAR(50),
  status        VARCHAR(20) DEFAULT 'sent',
  sent_at       TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_log (
  id            SERIAL PRIMARY KEY,
  applicant_id  INT REFERENCES applicants(id),
  action        VARCHAR(100),
  detail        TEXT,
  performed_by  VARCHAR(100) DEFAULT 'system',
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notes (
  id            SERIAL PRIMARY KEY,
  applicant_id  INT REFERENCES applicants(id) ON DELETE CASCADE,
  note          TEXT,
  created_by    VARCHAR(100) DEFAULT 'HR',
  created_at    TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  key   VARCHAR(100) PRIMARY KEY,
  value TEXT
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_app_stage   ON applicants(stage);
CREATE INDEX IF NOT EXISTS idx_app_job     ON applicants(job_id);
CREATE INDEX IF NOT EXISTS idx_app_email   ON applicants(email);
CREATE INDEX IF NOT EXISTS idx_ai_app      ON ai_screenings(applicant_id);
CREATE INDEX IF NOT EXISTS idx_iv_app      ON interviews(applicant_id);

-- Default settings
INSERT INTO settings (key,value) VALUES
  ('ai_shortlist_threshold','75'),
  ('ai_reject_threshold','35'),
  ('email_acknowledge_enabled','true'),
  ('stale_days_alert','5'),
  ('offer_expiry_days','5')
ON CONFLICT (key) DO NOTHING;
