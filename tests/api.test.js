// API tests: run with `npm test`. The AI gateway and MongoDB are stubbed,
// so no network access or credentials are needed.
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

process.env.NODE_ENV = "test";
process.env.AI_GATEWAY_API_KEY = "test-key";

// Stub the database connection before the app loads it
const connectDBPath = require.resolve(path.join(__dirname, "../Util/connectDB"));
require.cache[connectDBPath] = {
  id: connectDBPath,
  filename: connectDBPath,
  loaded: true,
  exports: { connectDB: async () => {}, disconnectDB: async () => {} },
};

const Customer = require("../Models/customerModel");
const Answers = require("../Models/answersModel");
const Industry = require("../Models/industryModel");
const app = require("../index");

let server;
let baseUrl;
let aiCalls;
let saved;
let aiReply;
const realFetch = global.fetch;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  global.fetch = realFetch;
  server.close();
});

beforeEach(() => {
  aiCalls = [];
  saved = [];
  aiReply = { status: 200, content: JSON.stringify({ enoughInformation: "true", passion: "x" }) };

  // Stub the AI gateway; let requests to the local test server through
  global.fetch = async (url, options) => {
    if (String(url).startsWith(baseUrl)) return realFetch(url, options);
    aiCalls.push({ url, body: JSON.parse(options.body), headers: options.headers });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: aiReply.content } }] }),
      { status: aiReply.status }
    );
  };

  Customer.findOneAndUpdate = async (filter, update) => {
    saved.push(["Customer", filter, update.$set]);
    return { _id: "customer-1" };
  };
  Answers.create = async (doc) => {
    saved.push(["Answers", doc]);
    return doc;
  };
});

// Same shape the Destinova frontend sends
const validPayload = () => ({
  personalData: {
    name: "Test User",
    email: "Test@Example.com",
    telNo: "077 123 4567",
    bday: "2006-05-01",
    education: "ol",
    ip: "1.2.3.4",
  },
  educationDetails: {
    ol: { subject1: { subject: "Maths", grade: "A" }, subject2: { subject: "", grade: "" } },
    preal: "",
    al: { subject1: { subject: "", grade: "" } },
    degree: "",
  },
  answers: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`answer${i + 1}`, `ans ${i + 1}`])),
  ip: "1.2.3.4",
});

const postNova = (body, raw) =>
  fetch(`${baseUrl}/nova`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });

test("GET / and /health respond", async () => {
  assert.equal((await fetch(`${baseUrl}/`)).status, 200);
  const health = await (await fetch(`${baseUrl}/health`)).json();
  assert.equal(health.status, "ok");
});

test("POST /nova returns the AI result and saves the submission", async () => {
  const res = await postNova(validPayload());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { enoughInformation: "true", passion: "x" });

  // AI request goes through Vercel AI Gateway with the prompt data
  assert.equal(aiCalls.length, 1);
  assert.match(aiCalls[0].url, /ai-gateway\.vercel\.sh/);
  assert.equal(aiCalls[0].headers.Authorization, "Bearer test-key");
  const prompt = aiCalls[0].body.messages[0].content;
  assert.match(prompt, /Maths/);
  assert.match(prompt, /ans 15/);
  assert.doesNotMatch(prompt, /077 123 4567|example\.com/i, "contact details must not go to the AI");

  // Customer saved with the normalised data; birthday from "bday"
  const [, filter, customer] = saved.find(([model]) => model === "Customer");
  assert.deepEqual(filter, { telNo: "077 123 4567" });
  assert.equal(customer.email, "test@example.com");
  assert.equal(customer.bDay, "2006-05-01");
  assert.equal(customer.education, "Completed GCE O/L");
  assert.notEqual(customer.ip, "1.2.3.4", "IP must come from the request, not the body");

  const [, answers] = saved.find(([model]) => model === "Answers");
  assert.equal(answers.customerId, "customer-1");
  assert.equal(answers.answer15, "ans 15");
});

test("POST /nova rejects invalid data with 400", async () => {
  const cases = [
    {},
    { ...validPayload(), personalData: { ...validPayload().personalData, telNo: { $ne: null } } },
    { ...validPayload(), personalData: { ...validPayload().personalData, email: "not-an-email" } },
    { ...validPayload(), personalData: { ...validPayload().personalData, education: "phd" } },
  ];
  for (const body of cases) {
    const res = await postNova(body);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, "VALIDATION_ERROR");
  }
  assert.equal(aiCalls.length, 0);
  assert.equal(saved.length, 0);
});

test("POST /nova returns 400 for malformed JSON", async () => {
  const res = await postNova(null, "{bad json");
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, "INVALID_JSON");
});

test("POST /nova returns 502 when the AI fails, and saves nothing", async () => {
  aiReply = { status: 500, content: "" };
  const res = await postNova(validPayload());
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, "AI_ERROR");
  assert.equal(saved.length, 0);
});

test("POST /nova still returns the result when saving fails", async () => {
  Customer.findOneAndUpdate = async () => {
    throw new Error("db down");
  };
  const res = await postNova(validPayload());
  assert.equal(res.status, 200);
});

test("GET /crystal/industry is case-insensitive and 404s when missing", async () => {
  const queries = [];
  Industry.findOne = (filter) => {
    queries.push(filter);
    return { lean: async () => (filter.industry === "construction" ? { industry: "construction" } : null) };
  };
  assert.equal((await fetch(`${baseUrl}/crystal/industry/Construction`)).status, 200);
  assert.deepEqual(queries[0], { industry: "construction" });

  const missing = await fetch(`${baseUrl}/crystal/industry/unknown`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, "INDUSTRY_NOT_FOUND");
});

test("GET /crystal/career returns AI data", async () => {
  aiReply.content = JSON.stringify({ is_career: true, career_title: "Engineer" });
  const res = await fetch(`${baseUrl}/crystal/career/Engineer`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).career_title, "Engineer");
});

test("unknown routes return 404 JSON", async () => {
  const res = await fetch(`${baseUrl}/nope`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, "NOT_FOUND");
});

test("CORS allows the Destinova frontend only", async () => {
  const allowed = await fetch(`${baseUrl}/`, { headers: { Origin: "https://destinova.project.chamathkaushalya.com" } });
  assert.equal(allowed.headers.get("access-control-allow-origin"), "https://destinova.project.chamathkaushalya.com");
  const blocked = await fetch(`${baseUrl}/`, { headers: { Origin: "https://evil.example" } });
  assert.equal(blocked.headers.get("access-control-allow-origin"), null);
});
