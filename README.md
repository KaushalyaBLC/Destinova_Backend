# Destinova Backend

The API behind [Destinova](https://destinova.project.chamathkaushalya.com), an AI career guidance platform for Sri Lankan students. It turns a student's background and answers into personalised higher education and career recommendations, and serves industry, career cluster and career information.

**Live:** https://destinova.project.chamathkaushalya.com · **Frontend:** https://github.com/KaushalyaBLC/Destinova_Frontend

## Tech stack

| Area          | Technology                                  |
| ------------- | ------------------------------------------- |
| Runtime       | Node.js 20+, Express 5                      |
| Database      | MongoDB (Mongoose)                          |
| AI            | Vercel AI Gateway (default model: Gemini 2.5 Flash) |
| Validation    | zod                                         |
| Security      | helmet, CORS allow-list, express-rate-limit |
| Hosting       | Vercel                                      |
| Quality       | ESLint, Node test runner, GitHub Actions CI |

## Project structure

```text
Controllers/   Request handlers (HTTP in, HTTP out)
Middleware/    Validation, rate limits, database check, error handling
Models/        Mongoose schemas
Routes/        Route definitions
Services/      AI client, prompt builders, database logic
Util/          Config, database connection, error type
Validation/    Request schemas (zod)
scripts/       One-off scripts (database seeding)
tests/         API tests
index.js       App entry point (exported for Vercel, listens when run directly)
```

## API

All errors use one format: `{ "error": { "code": "...", "message": "...", "details": [...] } }`.

| Method | Path                               | Description                                             |
| ------ | ---------------------------------- | ------------------------------------------------------- |
| GET    | `/health`                          | Service and database status                             |
| POST   | `/nova`                            | Generates career guidance from the student's form data and saves the submission |
| GET    | `/crystal/industry/:industry_name` | Industry details (case-insensitive)                     |
| GET    | `/crystal/cluster/:cluster_name`   | Career cluster details                                  |
| GET    | `/crystal/career/:career`          | AI-generated information about a career                 |

`POST /nova` body:

```json
{
  "personalData": { "name": "", "email": "", "telNo": "", "bday": "YYYY-MM-DD", "education": "preol | ol | preal | al | degree" },
  "educationDetails": { "ol": { "subject1": { "subject": "", "grade": "" } }, "al": {}, "preal": "", "degree": "" },
  "answers": { "answer1": "", "...": "", "answer15": "" }
}
```

Routes that call the AI are limited to 20 requests per 15 minutes per IP; other routes to 300.

## Local setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` from the template and fill in the values:
   ```bash
   cp .env.example .env
   ```
   | Variable             | Required | Description                                  |
   | -------------------- | -------- | -------------------------------------------- |
   | `MONGO_URI`          | yes      | MongoDB connection string                    |
   | `AI_GATEWAY_API_KEY` | yes      | Vercel AI Gateway API key                    |
   | `AI_MODEL`           | no       | Gateway model ID (default `google/gemini-2.5-flash`) |
   | `CORS_ORIGINS`       | no       | Comma-separated allowed origins (default: the Destinova frontend and localhost:5173) |
3. Start the server:
   ```bash
   npm run dev    # with auto-reload
   npm start      # plain
   ```
   The API runs at http://localhost:3000.

## Scripts

| Command                | Purpose                  |
| ---------------------- | ------------------------ |
| `npm test`             | Run the API tests        |
| `npm run lint`         | Lint the code            |
| `npm run seed:cluster` | Seed a sample career cluster |

## Deployment (Vercel)

Vercel detects the Express app from `index.js`; no `vercel.json` is needed.

1. Import the GitHub repository in Vercel.
2. Add `MONGO_URI` and `AI_GATEWAY_API_KEY` under Project Settings → Environment Variables.
3. In MongoDB Atlas → Network Access, allow `0.0.0.0/0` (Vercel has no fixed IPs).

Every push to `main` deploys to production; pull requests get preview deployments. GitHub Actions runs lint and tests on every push and pull request.

## License

MIT

## Contact

- **Email**: chamathkausshalyack@gmail.com
- **Website**: [Destinova](https://destinova.project.chamathkaushalya.com)
