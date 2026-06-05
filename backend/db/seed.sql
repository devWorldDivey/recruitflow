-- RecruitFlow Sample Data (loads on first run)

INSERT INTO job_openings (job_id,title,department,location,job_type,status,description,requirements,salary,closing_date)
VALUES
  ('JOB-001','Service Engineer','Operations','Dubai, UAE','Full Time','Open',
   'Seeking a skilled Service Engineer to install and maintain marine navigation products.',
   '["3+ years field service experience","Marine electronics background preferred"]',
   'Competitive + benefits','2026-07-31'),
  ('JOB-002','Sales Executive','Sales','Dubai, UAE','Full Time','Open',
   'Join our sales team to develop new business in the marine sector.',
   '["3+ years B2B sales","Strong English communication"]',
   'Competitive + commission','2026-07-31'),
  ('JOB-003','Customer Support Specialist','Support','Dubai, UAE','Full Time','Open',
   'Provide first-line technical and commercial support to marine customers.',
   '["2+ years customer support","ERP experience preferred"]',
   'AED 6,000-9,000','2026-06-30')
ON CONFLICT (job_id) DO NOTHING;

INSERT INTO applicants (uid,first_name,last_name,email,phone,country,job_id,position,stage,cover_letter)
VALUES
  ('#28541','Satheesh','Manimuthu','satheeshm997@gmail.com','+971509435120','India','JOB-003','Customer Support Specialist','Applied','8 years UAE marine experience. Available immediately.'),
  ('#28542','Ravi','Kumar','ravi.kumar@gmail.com','+971501234567','UAE','JOB-001','Service Engineer','Screening','6 years field service engineering in marine sector.'),
  ('#28530','Mohammed','Al Rashid','m.alrashid@gmail.com','+971502345678','UAE','JOB-001','Service Engineer','Interview','10 years VSAT and marine electronics experience.')
ON CONFLICT (uid) DO NOTHING;
