# Fitness Tracker

The Docker foundation serves a browser page that checks whether FastAPI can query PostgreSQL.

## Run locally

From the repository root in PowerShell, copy the example configuration:

```powershell
Copy-Item .env.example .env
```

Set a local database password in `.env` before first startup. PostgreSQL uses those credentials when it initializes the named volume. Then start the stack:

```powershell
docker compose up --build -d
```

Open [Fitness Tracker](http://127.0.0.1:8080). The page checks [the health endpoint](http://127.0.0.1:8080/api/health) through the same address. A working connection displays **Database connected** and the endpoint returns HTTP 200.

## Verify failure and recovery

1. Run `docker compose stop database` and refresh the page. It displays **Database connection unavailable** and the endpoint returns HTTP 503.
2. Run `docker compose start database`. Once `docker compose ps` shows the database as healthy, refresh and check that **Database connected** returns.
3. Run `docker compose down` when finished. The named volume retains database data across restarts.
