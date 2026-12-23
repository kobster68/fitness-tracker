from typing import Annotated

import psycopg
from argon2 import PasswordHasher
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field, SecretStr
from psycopg.errors import UniqueViolation

router = APIRouter(prefix="/api/auth")
password_hasher = PasswordHasher()


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")
    password: Annotated[SecretStr, Field(min_length=12, max_length=128)]


def require_auth_request(
    request_marker: Annotated[str | None, Header(alias="X-Fitness-Request")] = None,
) -> None:
    # Cross-origin browser requests cannot send this header without CORS approval.
    if request_marker != "1":
        raise HTTPException(403, "Missing request header")


@router.post("/register", status_code=201, dependencies=[Depends(require_auth_request)])
def register(credentials: Credentials) -> Response:
    username = credentials.username.lower()
    password_hash = password_hasher.hash(credentials.password.get_secret_value())
    try:
        with psycopg.connect() as connection:
            connection.execute(
                "INSERT INTO users (username, password_hash) VALUES (%s, %s)",
                (username, password_hash),
            )
    except UniqueViolation:
        raise HTTPException(409, "That username is already taken") from None
    return Response(status_code=201)
