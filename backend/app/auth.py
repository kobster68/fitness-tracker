from hashlib import sha256
from os import getenv
from secrets import token_urlsafe
from typing import Annotated

import psycopg
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field, SecretStr
from psycopg.errors import UniqueViolation

router = APIRouter(prefix="/api/auth")
password_hasher = PasswordHasher()
dummy_password_hash = password_hasher.hash(token_urlsafe())
cookie_name = "fitness_session"
secure_cookie = getenv("AUTH_SECURE_COOKIE", "false").lower() != "false"
SessionCookie = Annotated[str | None, Cookie(alias=cookie_name, max_length=43)]


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")
    password: Annotated[SecretStr, Field(min_length=8, max_length=128)]


class RegistrationCredentials(Credentials):
    username: str = Field(min_length=3, max_length=16, pattern=r"^[a-zA-Z0-9_]+$")


class Account(BaseModel):
    username: str


class AuthenticatedAccount(Account):
    id: int


def require_auth_request(
    request_marker: Annotated[str | None, Header(alias="X-Fitness-Request")] = None,
) -> None:
    # Cross-origin browser requests cannot send this header without CORS approval.
    if request_marker != "1":
        raise HTTPException(403, "Missing request header")


@router.post("/register", status_code=201, dependencies=[Depends(require_auth_request)])
def register(credentials: RegistrationCredentials) -> Response:
    username = credentials.username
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


@router.post("/login", dependencies=[Depends(require_auth_request)])
def login(credentials: Credentials, response: Response) -> Account:
    username = credentials.username
    password = credentials.password.get_secret_value()
    with psycopg.connect() as connection:
        user = connection.execute(
            "SELECT id, password_hash FROM users WHERE username = %s", (username,)
        ).fetchone()
        stored_hash = user[1] if user else dummy_password_hash
        try:
            password_hasher.verify(stored_hash, password)
        except VerifyMismatchError:
            raise HTTPException(401, "Incorrect username or password") from None
        if user is None:
            raise HTTPException(401, "Incorrect username or password")

        token = token_urlsafe(32)
        connection.execute(
            "INSERT INTO sessions (token_digest, user_id) VALUES (%s, %s)",
            (sha256(token.encode()).digest(), user[0]),
        )

    response.headers["Cache-Control"] = "no-store"
    response.set_cookie(
        cookie_name, token, httponly=True, secure=secure_cookie, samesite="lax"
    )
    return Account(username=username)


def require_account(session: SessionCookie = None) -> AuthenticatedAccount:
    if session:
        with psycopg.connect() as connection:
            user = connection.execute(
                """
                SELECT users.id, users.username
                FROM sessions JOIN users ON sessions.user_id = users.id
                WHERE sessions.token_digest = %s
                """,
                (sha256(session.encode()).digest(),),
            ).fetchone()
        if user:
            return AuthenticatedAccount(id=user[0], username=user[1])

    raise HTTPException(401, "Sign in required")


@router.get("/me")
def current_account(
    response: Response, account: Annotated[AuthenticatedAccount, Depends(require_account)]
) -> Account:
    response.headers["Cache-Control"] = "no-store"
    return Account(username=account.username)


@router.post("/logout", status_code=204, dependencies=[Depends(require_auth_request)])
def logout(session: SessionCookie = None) -> Response:
    if session:
        with psycopg.connect() as connection:
            connection.execute(
                "DELETE FROM sessions WHERE token_digest = %s",
                (sha256(session.encode()).digest(),),
            )
    response = Response(status_code=204, headers={"Cache-Control": "no-store"})
    response.delete_cookie(
        cookie_name, httponly=True, secure=secure_cookie, samesite="lax"
    )
    return response
