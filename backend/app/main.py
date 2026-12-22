import psycopg
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI(title="Fitness Tracker")


@app.get("/api/health")
def health() -> JSONResponse:
    try:
        with psycopg.connect() as connection:
            connection.execute("SELECT 1")
    except psycopg.Error:
        return JSONResponse({"status": "unavailable"}, status_code=503)

    return JSONResponse({"status": "ok"})
