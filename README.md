# Fitness Tracker

Fitness Tracker runs a React frontend, FastAPI backend, and PostgreSQL in Docker Compose.

## Run locally

From the repository root in PowerShell, copy the example configuration:

```powershell
Copy-Item .env.example .env
```

Set a local database password in `.env` before first startup. PostgreSQL uses those credentials when it initializes the named volume. Then start the stack:

```powershell
docker compose up --build -d
```

The backend runs Alembic migrations during startup. Open [Fitness Tracker](http://127.0.0.1:8080), choose **Create an account**, then sign in with the exact username and password you registered. Usernames are case-sensitive, and registration stays open for additional users.

Refreshing keeps you signed in. Signing out deletes your session from PostgreSQL. Sessions have no server-side expiration and the browser cookie uses its normal session lifetime. Before serving the app over HTTPS, set `AUTH_SECURE_COOKIE=true` in `.env`.

The [health endpoint](http://127.0.0.1:8080/api/health) is available without signing in. It returns HTTP 200 when FastAPI can query PostgreSQL.

## Test on a phone

Connect your phone to the same local network as your PC. On the PC, run `ipconfig` and set `FRONTEND_BIND_ADDRESS` in `.env` to the active Ethernet or Wi-Fi adapter's IPv4 address. Run `docker compose up -d`, then open `http://<PC IPv4 address>:8080` on your phone. Use a throwaway password over local HTTP.

If the page is unreachable, check whether your VPN permits LAN traffic and whether Windows Firewall allows TCP 8080 on the private network. To restore localhost access, set `FRONTEND_BIND_ADDRESS=127.0.0.1` and rerun `docker compose up -d`.

## Verify failure and recovery

1. Run `docker compose stop database` and confirm that the health endpoint returns HTTP 503.
2. Run `docker compose start database`. Once `docker compose ps` shows the database as healthy, confirm that the health endpoint returns HTTP 200.
3. Run `docker compose down` when finished. The named volume retains database data across restarts.
