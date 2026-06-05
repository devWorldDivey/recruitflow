require("dotenv").config();
const express  = require("express");
const cors     = require("cors");
const multer   = require("multer");
const path     = require("path");
const { Pool } = require("pg");

const app = express();
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static("uploads"));

// ── DB config ─────────────────────────────────────────────
const DB_CONFIG = {
  host:     process.env.DB_HOST || "localhost",
  port:     parseInt(process.env.DB_PORT) || 5432,
  user:     process.env.DB_USER || "rfuser",
  password: process.env.DB_PASS || "rfpass123",
};

// ── Master DB (company registry) ──────────────────────────
const masterPool = new Pool({ ...DB_CONFIG, database: "recruitflow_master" });

// ── Per-company connection pool cache ─────────────────────
const pools = {};
function getPool(dbName) {
  if (!pools[dbName]) {
    pools[dbName] = new Pool({ ...DB_CONFIG, database: dbName });
  }
  return pools[dbName];
}

// ── Middleware: resolve company from header ────────────────
async function withCompany(req, res, next) {
  const slug = req.headers["x-company"] || req.query.company;
  if (!slug) return res.status(400).json({ error: "x-company header required" });
  try {
    const { rows } = await masterPool.query(
      "SELECT * FROM companies WHERE slug=$1", [slug]
    );
    if (!rows.length) return res.status(404).json({ error: "Company not found" });
    req.company = rows[0];
    req.db = getPool(rows[0].db_name);
    next();
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

// ── File uploads ──────────────────────────────────────────
const upload = multer({
  storage: multer.diskStorage({
    destination: "uploads/",
    filename: (req, file, cb) =>
      cb(null, Date.now() + "-" + file.originalname.replace(/\s/g, "_")),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// ── Optional: AI + Email ───────────────────────────────────
let ai = null;
if (process.env.CLAUDE_API_KEY) {
  try {
    const Anthropic = require("@anthropic-ai/sdk");
    ai = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  } catch (e) {}
}

let mailer = null;
if (process.env.SMTP_HOST && process.env.SMTP_PASS) {
  try {
    const nodemailer = require("nodemailer");
    mailer = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  } catch (e) {}
}

// ─────────────────────────────────────────────────────────
//  COMPANY MANAGEMENT ROUTES (no company header needed)
// ─────────────────────────────────────────────────────────

// Health check
app.get("/api/health", async (req, res) => {
  try {
    await masterPool.query("SELECT 1");
    res.json({ status: "ok", ai: !!ai, email: !!mailer, version: "1.0.0" });
  } catch (e) {
    res.status(500).json({ status: "error", message: e.message });
  }
});

// List all companies
app.get("/api/companies", async (req, res) => {
  try {
    const { rows } = await masterPool.query(
      "SELECT id, slug, name, has_demo, created_at FROM companies ORDER BY created_at DESC"
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Create a new company
app.post("/api/companies", async (req, res) => {
  const { name, with_demo } = req.body;
  if (!name) return res.status(400).json({ error: "name is required" });

  const slug   = name.toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  const dbName = "rf_" + slug;
  const { Client } = require("pg");
  const fs = require("fs");

  try {
    // Check if already exists
    const exists = await masterPool.query("SELECT id FROM companies WHERE slug=$1", [slug]);
    if (exists.rows.length) return res.status(409).json({ error: "Company with this name already exists" });

    // CREATE DATABASE must run outside a transaction — use raw Client
    const client = new Client({ ...DB_CONFIG, database: "recruitflow_master" });
    await client.connect();
    await client.query(`CREATE DATABASE ${dbName}`);
    await client.query(`GRANT ALL PRIVILEGES ON DATABASE ${dbName} TO ${DB_CONFIG.user}`);
    await client.end();

    // Apply schema to new company database
    const schema = fs.readFileSync("/app/db/schema.sql", "utf8");
    const companyPool = getPool(dbName);
    await companyPool.query(schema);

    // Apply seed data if requested
    if (with_demo) {
      const seed = fs.readFileSync("/app/db/seed.sql", "utf8");
      await companyPool.query(seed);
    }

    // Register in master
    const { rows } = await masterPool.query(
      "INSERT INTO companies (slug, name, db_name, has_demo) VALUES ($1,$2,$3,$4) RETURNING *",
      [slug, name, dbName, !!with_demo]
    );

    res.status(201).json(rows[0]);
  } catch (e) {
    // Clean up if partially created
    try {
      const cleanClient = new Client({ ...DB_CONFIG, database: "recruitflow_master" });
      await cleanClient.connect();
      await cleanClient.query(`DROP DATABASE IF EXISTS ${dbName}`);
      await cleanClient.end();
    } catch (_) {}
    res.status(500).json({ error: e.message });
  }
});

// Delete a company
app.delete("/api/companies/:slug", async (req, res) => {
  const { slug } = req.params;
  if (slug === "demo") return res.status(400).json({ error: "Cannot delete the demo company" });

  try {
    const { rows } = await masterPool.query("SELECT * FROM companies WHERE slug=$1", [slug]);
    if (!rows.length) return res.status(404).json({ error: "Company not found" });

    const dbName = rows[0].db_name;

    // Close pool if open
    if (pools[dbName]) { await pools[dbName].end(); delete pools[dbName]; }

    // DROP DATABASE must run outside a transaction — use raw Client
    const { Client } = require("pg");
    const dropClient = new Client({ ...DB_CONFIG, database: "recruitflow_master" });
    await dropClient.connect();
    await dropClient.query(`DROP DATABASE IF EXISTS ${dbName}`);
    await dropClient.end();

    // Remove from registry
    await masterPool.query("DELETE FROM companies WHERE slug=$1", [slug]);

    res.json({ ok: true, message: `${rows[0].name} deleted` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─────────────────────────────────────────────────────────
//  ALL ROUTES BELOW REQUIRE x-company HEADER
// ─────────────────────────────────────────────────────────

// ── Jobs ──────────────────────────────────────────────────
app.get("/api/jobs", withCompany, async (req, res) => {
  const { rows } = await req.db.query(
    `SELECT *, (SELECT COUNT(*) FROM applicants WHERE job_id=job_openings.job_id) as applicant_count
     FROM job_openings ORDER BY created_at DESC`
  );
  res.json(rows);
});

app.post("/api/jobs", withCompany, async (req, res) => {
  const { job_id, title, department, location, job_type, description, requirements, salary, closing_date } = req.body;
  const { rows } = await req.db.query(
    `INSERT INTO job_openings (job_id,title,department,location,job_type,description,requirements,salary,closing_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [job_id, title, department, location, job_type || "Full Time", description, requirements, salary, closing_date]
  );
  res.status(201).json(rows[0]);
});

app.put("/api/jobs/:jobId", withCompany, async (req, res) => {
  const fields = ["title","department","location","status","description","requirements","salary"];
  const updates = fields.filter(f => req.body[f] !== undefined);
  if (!updates.length) return res.json({ message: "Nothing to update" });
  const set = updates.map((f, i) => `${f}=$${i + 1}`).join(",");
  const vals = [...updates.map(f => req.body[f]), req.params.jobId];
  const { rows } = await req.db.query(
    `UPDATE job_openings SET ${set},updated_at=NOW() WHERE job_id=$${vals.length} RETURNING *`, vals
  );
  res.json(rows[0]);
});

// ── Applicants ────────────────────────────────────────────
app.get("/api/applicants", withCompany, async (req, res) => {
  const { stage, job_id, search } = req.query;
  let q = `SELECT a.*, ai.score as ai_score, ai.verdict as ai_verdict, ai.summary as ai_summary,
           ai.strengths, ai.gaps, ai.score_exp, ai.score_skills, ai.score_cv, ai.score_letter
           FROM applicants a
           LEFT JOIN ai_screenings ai ON ai.applicant_id=a.id
           WHERE 1=1`;
  const p = [];
  if (stage)  { p.push(stage);         q += ` AND a.stage=$${p.length}`; }
  if (job_id) { p.push(job_id);        q += ` AND a.job_id=$${p.length}`; }
  if (search) { p.push(`%${search}%`); q += ` AND (a.first_name ILIKE $${p.length} OR a.last_name ILIKE $${p.length} OR a.email ILIKE $${p.length})`; }
  q += " ORDER BY a.applied_at DESC";
  const { rows } = await req.db.query(q, p);
  res.json(rows);
});

app.get("/api/applicants/:id", withCompany, async (req, res) => {
  const { rows } = await req.db.query(
    `SELECT a.*, ai.score as ai_score, ai.verdict as ai_verdict, ai.summary as ai_summary,
     ai.strengths, ai.gaps FROM applicants a
     LEFT JOIN ai_screenings ai ON ai.applicant_id=a.id WHERE a.id=$1`, [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Not found" });
  const { rows: ivs } = await req.db.query("SELECT * FROM interviews WHERE applicant_id=$1 ORDER BY round", [req.params.id]);
  const { rows: nts } = await req.db.query("SELECT * FROM notes WHERE applicant_id=$1 ORDER BY created_at DESC", [req.params.id]);
  res.json({ ...rows[0], interviews: ivs, notes: nts });
});

app.post("/api/applicants/inbound", upload.single("cv"), withCompany, async (req, res) => {
  const { first_name, last_name, email, phone, country, position, cover_letter, unique_id } = req.body;
  if (!email || !first_name) return res.status(400).json({ error: "first_name and email required" });
  const uid = unique_id || `#${Date.now().toString().slice(-6)}`;
  const { rows } = await req.db.query(
    `INSERT INTO applicants (uid,first_name,last_name,email,phone,country,position,cover_letter,source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'email') RETURNING *`,
    [uid, first_name, last_name, email, phone, country, position, cover_letter]
  );
  if (req.file) {
    await req.db.query(
      "INSERT INTO cv_files (applicant_id,file_name,file_path,file_size) VALUES ($1,$2,$3,$4)",
      [rows[0].id, req.file.originalname, req.file.path, req.file.size]
    );
  }
  res.status(201).json({ ok: true, applicant_id: rows[0].id, uid });
});

app.post("/api/applicants", withCompany, async (req, res) => {
  const { first_name, last_name, email, phone, country, job_id, position, cover_letter } = req.body;
  const uid = `#${Date.now().toString().slice(-6)}`;
  const { rows } = await req.db.query(
    `INSERT INTO applicants (uid,first_name,last_name,email,phone,country,job_id,position,cover_letter,source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'manual') RETURNING *`,
    [uid, first_name, last_name, email, phone, country, job_id, position, cover_letter]
  );
  res.status(201).json(rows[0]);
});

app.put("/api/applicants/:id/stage", withCompany, async (req, res) => {
  const { stage } = req.body;
  const { rows } = await req.db.query(
    "UPDATE applicants SET stage=$1,updated_at=NOW() WHERE id=$2 RETURNING *", [stage, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Not found" });
  res.json(rows[0]);
});

app.post("/api/applicants/:id/notes", withCompany, async (req, res) => {
  const { note, by } = req.body;
  const { rows } = await req.db.query(
    "INSERT INTO notes (applicant_id,note,created_by) VALUES ($1,$2,$3) RETURNING *",
    [req.params.id, note, by || "HR"]
  );
  res.json(rows[0]);
});

// ── Interviews ────────────────────────────────────────────
app.get("/api/interviews", withCompany, async (req, res) => {
  const { rows } = await req.db.query(
    `SELECT i.*, a.first_name, a.last_name, a.position
     FROM interviews i JOIN applicants a ON a.id=i.applicant_id
     ORDER BY i.scheduled_date, i.scheduled_time`
  );
  res.json(rows);
});

app.post("/api/interviews", withCompany, async (req, res) => {
  const { applicant_id, round, interview_type, scheduled_date, scheduled_time, interviewer, mode } = req.body;
  const { rows } = await req.db.query(
    `INSERT INTO interviews (applicant_id,round,interview_type,scheduled_date,scheduled_time,interviewer,mode)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [applicant_id, round || 1, interview_type, scheduled_date, scheduled_time, interviewer, mode]
  );
  await req.db.query("UPDATE applicants SET stage='Interview' WHERE id=$1 AND stage='Screening'", [applicant_id]);
  res.status(201).json(rows[0]);
});

app.put("/api/interviews/:id/feedback", withCompany, async (req, res) => {
  const { feedback, rating_overall, recommendation } = req.body;
  const { rows } = await req.db.query(
    `UPDATE interviews SET feedback=$1,rating_overall=$2,recommendation=$3,status='Completed',updated_at=NOW()
     WHERE id=$4 RETURNING *`,
    [feedback, rating_overall, recommendation, req.params.id]
  );
  res.json(rows[0]);
});

// ── Stats & Settings ──────────────────────────────────────
app.get("/api/stats", withCompany, async (req, res) => {
  const [total, byStage] = await Promise.all([
    req.db.query("SELECT COUNT(*) FROM applicants"),
    req.db.query("SELECT stage, COUNT(*) as count FROM applicants GROUP BY stage"),
  ]);
  res.json({ total: parseInt(total.rows[0].count), by_stage: byStage.rows });
});

app.get("/api/settings", withCompany, async (req, res) => {
  const { rows } = await req.db.query("SELECT * FROM settings");
  const s = {};
  rows.forEach(r => s[r.key] = r.value);
  res.json({
    ...s,
    company_name: req.company.name,
    ai_enabled:   !!ai,
    email_enabled: !!mailer,
    smtp_pass_set: !!(process.env.SMTP_PASS),
    ai_api_key_set: !!(process.env.CLAUDE_API_KEY),
    db_name: req.company.db_name,
  });
});

app.put("/api/settings", withCompany, async (req, res) => {
  for (const [key, value] of Object.entries(req.body)) {
    await req.db.query(
      "INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2",
      [key, value]
    );
  }
  res.json({ ok: true, saved: Object.keys(req.body).length });
});

// ── Email send ────────────────────────────────────────────
app.post("/api/email/send", withCompany, async (req, res) => {
  if (!mailer) return res.status(400).json({ ok: false, error: "SMTP not configured" });
  const { to, subject, html } = req.body;
  try {
    await mailer.sendMail({
      from: `${req.company.name} HR <${process.env.EMAIL_FROM}>`,
      to, subject, html,
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Test connections ──────────────────────────────────────
app.post("/api/settings/test-email", async (req, res) => {
  if (!mailer) return res.json({ ok: false, error: "SMTP not configured" });
  try { await mailer.verify(); res.json({ ok: true, message: "SMTP connected" }); }
  catch (e) { res.json({ ok: false, error: e.message }); }
});

app.post("/api/settings/test-ai", async (req, res) => {
  if (!ai) return res.json({ ok: false, error: "Claude API key not set" });
  try {
    await ai.messages.create({ model: "claude-haiku-4-5-20251001", max_tokens: 5, messages: [{ role: "user", content: "Hi" }] });
    res.json({ ok: true, message: "Claude API connected" });
  } catch (e) { res.json({ ok: false, error: e.message }); }
});

// ─────────────────────────────────────────────────────────
//  START
// ─────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`  RecruitFlow API  — port ${PORT}`);
  console.log(`  AI     : ${ai     ? "✓ Claude enabled"    : "✗ No API key"}`);
  console.log(`  Email  : ${mailer ? "✓ SMTP configured"   : "✗ Not configured"}`);
  console.log("  Mode   : Multi-company (Manager.io style)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
});
