// Seeds the industries and career clusters shown on the Career Vision pages.
//
//   npm run seed -- generate   Generate the data with the AI Gateway and save it
//                              to data/seed/*.json (review it before loading)
//   npm run seed -- load       Upsert data/seed/*.json into MongoDB
//   npm run seed               Both steps
//
// Every document is validated against the frontend's expected shape and the
// Mongoose models before it is saved or loaded.
const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const { z } = require("zod");

const { connectDB } = require("../Util/connectDB");
const { generateJson } = require("../Services/aiClient");
const Industry = require("../Models/industryModel");
const Cluster = require("../Models/clusterModel");

const DATA_DIR = path.join(__dirname, "..", "data", "seed");
const INDUSTRIES_FILE = path.join(DATA_DIR, "industries.json");
const CLUSTERS_FILE = path.join(DATA_DIR, "clusters.json");
const CLUSTERS_PER_INDUSTRY = 5; // the frontend shows 5 clusters per industry

// Keys match the frontend routes (/career-vision/:industry) and CSS classes
const INDUSTRIES = [
  { industry: "agriculture", industry_name: "Agriculture & Plantation" },
  { industry: "apparel", industry_name: "Apparel & Textiles" },
  { industry: "tourism", industry_name: "Tourism & Hospitality" },
  { industry: "it", industry_name: "IT & BPM" },
  { industry: "manufacturing", industry_name: "Manufacturing & Industrial" },
  { industry: "construction", industry_name: "Construction & Infrastructure" },
];

// ---------- Validation ----------

const text = z.string().trim().min(1);
const topicItem = z.object({ topic: text, description: text });
const titleItem = z.object({ title: text, description: text });
// Cluster names become URL path segments in the frontend
const clusterName = text
  .max(60)
  .refine((name) => !/[/?#%\\]/.test(name), "must not contain / ? # % or \\");

const industrySchema = z.object({
  industry: text,
  industry_name: text,
  overview: z.object({ description: text, importance: text }),
  conclusion: z.object({ summary: text }),
  career_clusters: z
    .array(
      z.object({
        cluster_name: clusterName,
        description: text,
        key_skills: z.array(text).min(3),
        career_paths: z.array(text).min(3),
      })
    )
    .length(CLUSTERS_PER_INDUSTRY),
  industry_trends: z.array(topicItem).min(3),
  challenges: z.array(topicItem).min(3),
  major_employers: z.array(text).min(4),
  salary_expectations: z.array(z.object({ role: text, salary_range: text })).min(4),
  work_environment: z.array(titleItem).min(3),
  industry_regulations_and_policies: z.array(titleItem).min(3),
});

const clusterSchema = z.object({
  name: clusterName,
  industry: text,
  definition: text,
  key_areas: z.array(titleItem).min(4),
  career_paths: z.array(titleItem).min(6),
  education_training: z
    .array(z.object({ title: text, description: z.array(text).min(1) }))
    .min(3),
  skills_required: z.array(titleItem).min(4),
  employment_sectors: z.array(titleItem).min(3),
  future_trends: z.array(titleItem).min(3),
  challenges: z.array(titleItem).min(3),
  opportunities: z.array(titleItem).min(3),
});

// ---------- Prompts ----------

const COMMON_RULES = `
Rules:
- Write for Sri Lankan school leavers and university students choosing a career.
- Be factual and specific to Sri Lanka. Only name real, well-known organisations,
  institutions, laws and government bodies. If unsure whether something exists, leave it out.
- Salaries are monthly ranges in LKR, e.g. "LKR 60,000 - 120,000 per month".
- Use clear, professional English. Each description is 1-3 sentences.
- Return only the JSON object, with exactly the fields shown.`;

const industryPrompt = ({ industry, industry_name }) => `
Create a career guidance profile of the "${industry_name}" industry in Sri Lanka.
${COMMON_RULES}
- "career_clusters" must contain exactly ${CLUSTERS_PER_INDUSTRY} distinct career clusters within this industry.
  Each "cluster_name" is 2-5 words and must not contain "/", "?", "#" or "%".

{
  "industry": "${industry}",
  "industry_name": "${industry_name}",
  "overview": { "description": "What the industry covers in Sri Lanka", "importance": "Its importance to the economy and employment" },
  "conclusion": { "summary": "Short outlook for students considering this industry" },
  "career_clusters": [
    { "cluster_name": "Name", "description": "What this cluster covers", "key_skills": ["skill", "..."], "career_paths": ["job title", "..."] }
  ],
  "industry_trends": [ { "topic": "Trend", "description": "..." } ],
  "challenges": [ { "topic": "Challenge", "description": "..." } ],
  "major_employers": ["Real Sri Lankan employer", "..."],
  "salary_expectations": [ { "role": "Role", "salary_range": "LKR ... per month" } ],
  "work_environment": [ { "title": "Setting", "description": "..." } ],
  "industry_regulations_and_policies": [ { "title": "Law, policy or authority", "description": "..." } ]
}
Give 4-5 industry_trends, 3-4 challenges, 6-8 major_employers, 5 salary_expectations,
3-4 work_environment items and 3-4 industry_regulations_and_policies.`;

const clusterPrompt = (industry, cluster) => `
Create a detailed career guidance profile of the "${cluster.cluster_name}" career cluster
in the "${industry.industry_name}" industry in Sri Lanka.
Cluster summary: ${cluster.description}
${COMMON_RULES}
- "education_training" descriptions list real Sri Lankan programmes, institutions or certifications
  (e.g. state universities, NVQ / TVEC courses, professional bodies).

{
  "name": ${JSON.stringify(cluster.cluster_name)},
  "industry": "${industry.industry}",
  "definition": "What this cluster is and does",
  "key_areas": [ { "title": "Area", "description": "..." } ],
  "career_paths": [ { "title": "Job title", "description": "What the role does" } ],
  "education_training": [ { "title": "Undergraduate Degrees", "description": ["Programme - Institution", "..."] } ],
  "skills_required": [ { "title": "Skill", "description": "..." } ],
  "employment_sectors": [ { "title": "Sector", "description": "..." } ],
  "future_trends": [ { "title": "Trend", "description": "..." } ],
  "challenges": [ { "title": "Challenge", "description": "..." } ],
  "opportunities": [ { "title": "Opportunity", "description": "..." } ]
}
Give 5 key_areas, 8-10 career_paths, 3-4 education_training groups (degrees, diplomas or
vocational courses, certifications), 5 skills_required, 3-4 employment_sectors,
3 future_trends, 3 challenges and 3 opportunities.`;

// ---------- Generation ----------

// The AI Gateway allows 5 requests per minute for this model on the current
// plan, so requests run one at a time with a gap between them.
const REQUEST_GAP_MS = 15000;
const RETRY_WAIT_MS = 30000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const startedAt = Date.now();
const elapsed = () => {
  const s = Math.round((Date.now() - startedAt) / 1000);
  return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
};
let lastRequestAt = 0;

// Calls the AI and validates the result, retrying on errors or invalid output.
const generateValid = async (label, prompt, schema, fixed, attempts = 4) => {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await sleep(Math.max(0, lastRequestAt + REQUEST_GAP_MS - Date.now()));
    lastRequestAt = Date.now();
    try {
      const raw = await generateJson(prompt, { temperature: 0.4 });
      const result = schema.safeParse({ ...raw, ...fixed });
      if (result.success) return result.data;
      const issue = result.error.issues[0];
      console.warn(`    ! invalid output (${issue.path.join(".")}: ${issue.message}), retrying`);
    } catch (error) {
      console.warn(`    ! ${error.message}, retrying in ${RETRY_WAIT_MS / 1000}s`);
      await sleep(RETRY_WAIT_MS);
    }
  }
  throw new Error(`Could not generate valid data for ${label}`);
};

// Finished documents are kept in data/seed/ as they are made, so a rerun
// only generates what is missing.
const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []);
const writeJson = (file, data) => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
};

const generate = async () => {
  const industries = readJson(INDUSTRIES_FILE).filter((doc) => industrySchema.safeParse(doc).success);
  const clusters = readJson(CLUSTERS_FILE).filter((doc) => clusterSchema.safeParse(doc).success);

  const missingIndustries = INDUSTRIES.filter((meta) => !industries.some((doc) => doc.industry === meta.industry));
  const total = INDUSTRIES.length * (1 + CLUSTERS_PER_INDUSTRY);
  let done = total - missingIndustries.length * (1 + CLUSTERS_PER_INDUSTRY);
  console.log(`Generating seed data (${total} documents, about 15s each)`);

  for (const meta of missingIndustries) {
    console.log(`[${done + 1}/${total}] ${elapsed()} industry: ${meta.industry_name}`);
    industries.push(await generateValid(meta.industry_name, industryPrompt(meta), industrySchema, meta));
    industries.sort((a, b) => INDUSTRIES.findIndex((m) => m.industry === a.industry) - INDUSTRIES.findIndex((m) => m.industry === b.industry));
    writeJson(INDUSTRIES_FILE, industries);
    done++;
  }

  const tasks = industries.flatMap((industry) =>
    industry.career_clusters.map((cluster) => ({ industry, cluster }))
  );
  const names = tasks.map(({ cluster }) => cluster.cluster_name);
  const duplicates = names.filter((name, i) => names.indexOf(name) !== i);
  if (duplicates.length) throw new Error(`Duplicate cluster names: ${duplicates.join(", ")}`);

  // Drop clusters no longer linked from an industry (e.g. after regenerating one)
  const kept = clusters.filter((doc) => names.includes(doc.name));
  done = INDUSTRIES.length + kept.length;
  for (const { industry, cluster } of tasks) {
    if (kept.some((doc) => doc.name === cluster.cluster_name)) continue;
    console.log(`[${done + 1}/${total}] ${elapsed()} cluster: ${industry.industry} / ${cluster.cluster_name}`);
    kept.push(
      await generateValid(cluster.cluster_name, clusterPrompt(industry, cluster), clusterSchema, {
        // Must match the industry's cluster_name exactly: the frontend links by it
        name: cluster.cluster_name,
        industry: industry.industry,
      })
    );
    writeJson(CLUSTERS_FILE, kept);
    done++;
  }

  console.log(`Done in ${elapsed()}: ${industries.length} industries and ${kept.length} clusters in ${path.relative(process.cwd(), DATA_DIR)}`);
};

// ---------- Loading ----------

const load = async () => {
  const industries = z.array(industrySchema).parse(JSON.parse(fs.readFileSync(INDUSTRIES_FILE, "utf8")));
  const clusters = z.array(clusterSchema).parse(JSON.parse(fs.readFileSync(CLUSTERS_FILE, "utf8")));

  // Every cluster linked from an industry page must exist
  const clusterNames = new Set(clusters.map((c) => c.name));
  for (const industry of industries) {
    for (const { cluster_name } of industry.career_clusters) {
      if (!clusterNames.has(cluster_name)) throw new Error(`Missing cluster "${cluster_name}"`);
    }
  }

  // Run Mongoose validation before writing anything
  for (const doc of industries) await new Industry(doc).validate();
  for (const doc of clusters) await new Cluster(doc).validate();

  await connectDB();
  await Industry.bulkWrite(
    industries.map((doc) => ({
      replaceOne: { filter: { industry: doc.industry }, replacement: doc, upsert: true },
    }))
  );
  await Cluster.bulkWrite(
    clusters.map((doc) => ({
      replaceOne: { filter: { name: doc.name }, replacement: doc, upsert: true },
    }))
  );
  await Promise.all([Industry.syncIndexes(), Cluster.syncIndexes()]);

  console.log(
    `Loaded ${industries.length} industries and ${clusters.length} clusters ` +
      `(database now has ${await Industry.countDocuments()} industries, ${await Cluster.countDocuments()} clusters)`
  );
};

// ---------- Main ----------

const main = async () => {
  const step = process.argv[2];
  if (!step || step === "generate") await generate();
  if (!step || step === "load") await load();
  if (step && !["generate", "load"].includes(step)) {
    throw new Error(`Unknown step "${step}". Use "generate" or "load".`);
  }
};

main()
  .catch((error) => {
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
