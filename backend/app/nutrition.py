import re
from decimal import Decimal
from typing import Annotated

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Path, Response
from psycopg.rows import dict_row
from pydantic import BaseModel, Field, StringConstraints, field_validator

from app.auth import AuthenticatedAccount, require_account, require_auth_request

router = APIRouter(prefix="/api/nutrition/foods", tags=["nutrition"])
CurrentAccount = Annotated[AuthenticatedAccount, Depends(require_account)]
NutrientAmount = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=3)]


class FoodInput(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    serving_label: Annotated[
        str, StringConstraints(min_length=1, max_length=80)
    ] = "serving"
    serving_grams: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=3)]
    calories: NutrientAmount
    protein_grams: NutrientAmount
    carb_grams: NutrientAmount
    fat_grams: NutrientAmount

    @field_validator("serving_label", mode="before")
    @classmethod
    def normalize_serving_label(cls, value: object) -> object:
        if value is None:
            return "serving"
        if isinstance(value, str):
            # Earlier versions suggested labels like "1 slice".
            return re.sub(r"^\d+(?:[.,]\d+)?(?:\s+|$)", "", value.strip()) or "serving"
        return value


class Food(FoodInput):
    id: int


@router.get("")
def list_foods(account: CurrentAccount, response: Response) -> list[Food]:
    with psycopg.connect(row_factory=dict_row) as connection:
        rows = connection.execute(
            """
            SELECT id, name, serving_label, serving_grams, calories, protein_grams,
                   carb_grams, fat_grams
            FROM foods WHERE user_id = %s
            ORDER BY lower(name), id
            """,
            (account.id,),
        ).fetchall()
    response.headers["Cache-Control"] = "no-store"
    return [Food.model_validate(row) for row in rows]


@router.post("", status_code=201, dependencies=[Depends(require_auth_request)])
def create_food(food: FoodInput, account: CurrentAccount) -> Food:
    with psycopg.connect(row_factory=dict_row) as connection:
        row = connection.execute(
            """
            INSERT INTO foods (
                user_id, name, serving_label, serving_grams, calories, protein_grams,
                carb_grams, fat_grams
            ) VALUES (
                %(user_id)s, %(name)s, %(serving_label)s, %(serving_grams)s,
                %(calories)s, %(protein_grams)s, %(carb_grams)s, %(fat_grams)s
            )
            RETURNING id, name, serving_label, serving_grams, calories, protein_grams,
                      carb_grams, fat_grams
            """,
            {**food.model_dump(), "user_id": account.id},
        ).fetchone()
    return Food.model_validate(row)


@router.put("/{food_id}", dependencies=[Depends(require_auth_request)])
def update_food(
    food_id: Annotated[int, Path(gt=0, le=2**63 - 1)],
    food: FoodInput,
    account: CurrentAccount,
) -> Food:
    with psycopg.connect(row_factory=dict_row) as connection:
        row = connection.execute(
            """
            UPDATE foods SET name = %(name)s, serving_label = %(serving_label)s,
                serving_grams = %(serving_grams)s, calories = %(calories)s,
                protein_grams = %(protein_grams)s, carb_grams = %(carb_grams)s,
                fat_grams = %(fat_grams)s
            WHERE id = %(food_id)s AND user_id = %(user_id)s
            RETURNING id, name, serving_label, serving_grams, calories, protein_grams,
                      carb_grams, fat_grams
            """,
            {**food.model_dump(), "food_id": food_id, "user_id": account.id},
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Food not found")
    return Food.model_validate(row)
