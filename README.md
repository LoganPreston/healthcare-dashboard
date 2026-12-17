# Preston Health

This is a patient management dashboard for a medical practice to use to learn about patients, identify patients who need attention, and take notes on patient care.

Built with React, FastAPI, and PostgreSQL.

![Preston Health dashboard with patient counts by condition](image.png)

## Quick start

You need Docker with Docker Compose.

```sh
docker compose up --build
```

When every service reports healthy, open:

- The app: http://localhost:8080
- The API docs: http://localhost:8000/docs

On first start, the API seeds the database with 150 fake patients. To start over with a fresh database, run `docker compose down -v`, then start again.

Every setting has a default, so a `.env` file is optional. To change ports or credentials, copy `.env.example` to `.env` and edit it.

If you use Colima, clone the repo inside your home folder. Colima only shares that folder with Docker, and Postgres reads its schema from `db/init` through a bind mount.

## Local development

To run the backend and frontend outside Docker, with hot reload:

1. Start Postgres:

   ```sh
   docker compose up -d db
   ```

2. Start the API on port 8000. It needs [uv](https://docs.astral.sh/uv/).

   ```sh
   uv sync
   uv run fastapi dev app/main.py
   ```

3. Start the frontend on port 5173. It needs Node.js 24.

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

   Vite forwards `/api` requests to the API, the same way nginx does in Docker.

### Tests and checks

The backend tests need the Postgres container running. They create a separate `healthcare_test` database, so your development data isn't touched.

```sh
uv run pytest
```

The tests cover the patient and note endpoints, including validation, search, filtering, sorting, paging, and error responses, plus the summary builder.

For the frontend, from `frontend/`:

```sh
npm run lint
npm run typecheck
npm run format:check
```

## Project structure

```text
app/                FastAPI backend
  main.py           App setup, connection pool, and seeding on startup
  models.py         Pydantic models: request and response shapes, with validation
  queries/          SQL for patients and notes
  routers/          Endpoints
  summary.py        Patient summary generation
  seed.py           Fake patient data
db/init/            Schema, run by Postgres on first start
tests/              Backend tests
frontend/src/
  api/              Fetch client, types, and TanStack Query hooks
  components/       Patient list, profile, form, and notes components
  components/ui/    shadcn/ui components
  pages/            One component per route
```

## API overview

Documentation is provided by FastAPI's docs at `/docs`.

## Architecture and decisions

### Backend

I chose to use psycopg for direct SQL queries due to SQL giving me finer control over the queries. If I need to tune a query in the future, editing in SQL is faster, easier, and going to get results I want faster than working through an ORM.

An example of this is patients and their allergies. Patients load with their allergies and reactions in one query: Postgres nests them as JSON with `json_agg`, which avoids an extra query per patient, and Pydantic validates the result straight into the response models.

Each request gets one pooled connection, used as one transaction. If anything in a request fails, everything it wrote is rolled back. That matters most for updating a patient, which impacts multiple tables.

Validation happens in the Pydantic models, with matching database constraints as a backstop. Deletes cascade from a patient to their allergies, reactions, and notes. Invalid input gets a 422 response with a message per field, which the frontend shows next to the matching input.

Search, filters, and sorting build their SQL with psycopg's `sql` module. Every value is a query parameter, and each sort option maps to a fixed `ORDER BY` clause, so user input never reaches the SQL text.

The schema lives in plain SQL files in `db/init`, which Postgres runs on first start. I considered a migration tool (goose), but with no deployed data, init scripts are simpler, and resetting the database costs nothing since the seed regenerates. Once real data exists, I'd move to migrations. Goose also felt like a bit out of scope / bounds since that's coming from my experience with Go, and there might be a better alternative for this repo, so that was another reason I left it as a simple init script.

The patient summary is template-based rather than generated. It's deterministic, easy to test, and needs no API key or network access. This would be an interesting expansion, but would need more guardrails, testing, and validation.

On startup, the API seeds 150 realistic, repeatable fake patients when the database is empty. Every contact detail uses reserved fake ranges, like 800-555-01xx phone numbers and `example.com` emails, and every record passes the same validation as the API.

### Data model

A few decisions worth calling out:

- I used UUIDs as primary keys rather than sequential integers, so patient IDs can't be guessed or enumerated.
- Allergies were their own tables because the reaction is also important clinical information, and this is a robust way to normalize reactions. It also provides a way to document if allergies simply do not exist vs not documented, which is important clinical context.
- Patient status is a condition scale: critical, serious, fair, good, and undetermined; it answers "how's my patient doing" and works as a triage filter. Sorting by condition goes by severity, not alphabetically, and new patients start as undetermined until someone assesses them.
- Phone numbers are stored like `+18005550100`, so supporting other countries later only changes validation, not stored data.
- A database trigger keeps `updated_at` current on every update, so no query can forget to set it.
- Some limitations: US phone number format, which felt like a reasonable bound that's easily extensible in the future; the delete endpoints are hard deletes, I'd likely consider a soft (hide) and hard delete option in a future iteration of this work.

### Frontend

I used URL query parameters to persist some data (search, filter, sort, etc.) and simple useState for straightforward complexity. No global store was needed because query params survive the refresh, and server data lives in the TanStack Query cache, which felt like a robust solution for everything else I might need a global store for.

Search is debounced, lets old results stay visible while loading to not block view / interrupt the user, and stale requests are cancelled appropriately. Paging is handled server side, so the browser only has to render one page.

I have handwritten API types, which will have to be kept in lockstep with the backend, just as a scope restriction for now. In a future iteration, I would look into generating those from the docs with a tool like openapi-typescript to avoid drifting from the backend.

Forms use React Hook Form with Zod to mirror the server's validation, and server errors land on the appropriate fields. Components use shadcn/ui, built on Radix primitives. The component code lives in the repo, so I can read and change it, and Radix handles keyboard and screen reader behavior for dialogs and dropdowns.

TypeScript is pinned to 6.0, because typescript-eslint doesn't support TypeScript 7 yet. Robust, type-aware lint rules from ESLint that I was familiar with were worth more than 7's faster type checking for this project.


### Containers

Both images use multi-stage builds. The API image installs locked dependencies with uv and runs as a non-root user. The frontend image builds the app with Node, then serves the static files from nginx.

nginx also forwards `/api` to the API, the same way Vite does in development, so the browser only talks to one origin and no CORS setup is needed. Health checks order startup: Postgres, then the API, which seeds on first start, then the frontend.

## Stretch goals

- **Search and filters in the URL:** the patient list keeps its search, condition filter, sort, and page in the query string. A refresh keeps the view, the Back button steps through changes, and a link like `/patients?status=critical&sort=-last_visit` opens the same view for someone else.
- **Tests:** the backend has 66 pytest tests covering the patient and note endpoints, including validation, search, filtering, sorting, paging, and error responses, plus the summary builder. They run against a separate test database. To run them, see [Tests and checks](#tests-and-checks).

## Trade-offs and next steps

Things I'd do next, roughly in priority order:

- **Migrations:** move from init scripts to goose (or some other tool) once the schema has to change under real data.
- **Authentication and roles:** the spec expects multiple user types, so access control comes first to make sure access is appropriate.
- **Soft delete and an audit log:** medical records usually need both, rather than hard deletes.
- **A stats endpoint for the dashboard:** the tiles reuse the list endpoint, one request per condition. That's fine at this size, but one `GROUP BY` query would replace them.
- **Coded clinical terms:** standard vocabularies for allergens/conditions, instead of free-text conditions and allergens. This would help with providing suggestions more robustly as well as better typo handling (or users typing "other").
- **Generated API types:** so frontend types can't drift from the backend.
- **Frontend tests:** the backend has tests; the frontend relies on types and linting so far.
- **Form polish:** a warning before leaving a form with unsaved changes.
- **Scale:** a trigram index for name search, and international phone numbers with the phonenumbers library.

## Tools used

Claude Code for learning, development assistance, and formatting.

UI components in `frontend/src/components/ui` are from shadcn/ui (MIT License).
