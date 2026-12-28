import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.auth import router as auth_router
from app.food_log import router as food_log_router
from app.nutrition import router as nutrition_router

app = FastAPI(title="Fitness Tracker")
app.include_router(auth_router)
app.include_router(nutrition_router)
app.include_router(food_log_router)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, _error: RequestValidationError) -> JSONResponse:
    return JSONResponse({"detail": "Invalid request fields"}, status_code=422)


@app.get("/api/health")
def health() -> JSONResponse:
    try:
        with psycopg.connect() as connection:
            connection.execute("SELECT 1")
    except psycopg.Error:
        return JSONResponse({"status": "unavailable"}, status_code=503)

    return JSONResponse({"status": "ok"})
