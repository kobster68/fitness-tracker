from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Path, Response
from psycopg.rows import dict_row
from pydantic import BaseModel, Field

from app.auth import require_auth_request
from app.nutrition import CurrentAccount, FoodInput

router = APIRouter(prefix="/api/nutrition/log", tags=["nutrition"])
RecordId = Annotated[int, Field(gt=0, le=2**63 - 1)]
EntryId = Annotated[int, Path(gt=0, le=2**63 - 1)]
write_request = [Depends(require_auth_request)]


class Portion(BaseModel):
    amount: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=3)]
    unit: Literal["servings", "grams"]


class NewEntry(Portion):
    food_id: RecordId
    meal_id: RecordId | None = None


class NutritionTotals(BaseModel):
    calories: Decimal = Decimal(0)
    protein_grams: Decimal = Decimal(0)
    carb_grams: Decimal = Decimal(0)
    fat_grams: Decimal = Decimal(0)


class LogEntry(Portion):
    id: int
    food: FoodInput
    grams: Decimal
    servings: Decimal
    nutrition: NutritionTotals


class Meal(BaseModel):
    id: int
    entries: list[LogEntry]


class DailyLog(BaseModel):
    meals: list[Meal]
    totals: NutritionTotals


def describe_entry(row: dict) -> LogEntry:
    food = FoodInput.model_validate(row)
    portion = Portion.model_validate(row)
    servings = portion.amount if portion.unit == "servings" else portion.amount / food.serving_grams
    grams = portion.amount if portion.unit == "grams" else portion.amount * food.serving_grams
    nutrition = NutritionTotals(**{
        nutrient: (getattr(food, nutrient) * servings).quantize(Decimal("0.001"))
        for nutrient in NutritionTotals.model_fields
    })
    return LogEntry(
        id=row["id"], food=food, **portion.model_dump(),
        grams=grams.quantize(Decimal("0.001")),
        servings=servings.quantize(Decimal("0.000001")),
        nutrition=nutrition,
    )


@router.get("/{log_date}")
def get_log(log_date: date, account: CurrentAccount, response: Response) -> DailyLog:
    with psycopg.connect(row_factory=dict_row) as connection:
        rows = connection.execute(
            """
            SELECT entries.*
            FROM meals JOIN food_log_entries AS entries ON meals.id = entries.meal_id
            WHERE meals.user_id = %s AND meals.log_date = %s
            ORDER BY meals.id, entries.id
            """,
            (account.id, log_date),
        ).fetchall()
    meals: dict[int, list[LogEntry]] = {}
    totals = dict.fromkeys(NutritionTotals.model_fields, Decimal(0))
    for row in rows:
        entry = describe_entry(row)
        meals.setdefault(row["meal_id"], []).append(entry)
        for nutrient, value in entry.nutrition:
            totals[nutrient] += value
    response.headers["Cache-Control"] = "no-store"
    return DailyLog(
        meals=[Meal(id=meal_id, entries=entries) for meal_id, entries in meals.items()],
        totals=NutritionTotals(**totals),
    )


@router.post("/{log_date}/entries", status_code=201, dependencies=write_request)
def add_entry(log_date: date, entry: NewEntry, account: CurrentAccount) -> LogEntry:
    with psycopg.connect(row_factory=dict_row) as connection:
        food = connection.execute(
            """
            SELECT name, serving_label, serving_grams, calories, protein_grams,
                   carb_grams, fat_grams
            FROM foods WHERE id = %s AND user_id = %s FOR KEY SHARE
            """,
            (entry.food_id, account.id),
        ).fetchone()
        if food is None:
            raise HTTPException(404, "Food not found")
        if entry.meal_id is None:
            meal = connection.execute(
                "INSERT INTO meals (user_id, log_date) VALUES (%s, %s) RETURNING id",
                (account.id, log_date),
            ).fetchone()
        else:
            meal = connection.execute(
                "SELECT id FROM meals WHERE id = %s AND user_id = %s AND log_date = %s FOR UPDATE",
                (entry.meal_id, account.id, log_date),
            ).fetchone()
            if meal is None:
                raise HTTPException(404, "Meal not found")
        row = connection.execute(
            """
            INSERT INTO food_log_entries (
                meal_id, food_id, name, serving_label, serving_grams, calories,
                protein_grams, carb_grams, fat_grams, amount, unit
            ) VALUES (
                %(meal_id)s, %(food_id)s, %(name)s, %(serving_label)s, %(serving_grams)s,
                %(calories)s, %(protein_grams)s, %(carb_grams)s, %(fat_grams)s, %(amount)s, %(unit)s
            ) RETURNING *
            """,
            {**FoodInput.model_validate(food).model_dump(), **entry.model_dump(), "meal_id": meal["id"]},
        ).fetchone()
    return describe_entry(row)


@router.put("/entries/{entry_id}", dependencies=write_request)
def update_entry(entry_id: EntryId, portion: Portion, account: CurrentAccount) -> LogEntry:
    with psycopg.connect(row_factory=dict_row) as connection:
        row = connection.execute(
            """
            UPDATE food_log_entries AS entries SET amount = %s, unit = %s
            FROM meals WHERE entries.id = %s AND meals.id = entries.meal_id AND meals.user_id = %s
            RETURNING entries.*
            """,
            (portion.amount, portion.unit, entry_id, account.id),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Entry not found")
    return describe_entry(row)


@router.delete("/entries/{entry_id}", status_code=204, dependencies=write_request)
def delete_entry(entry_id: EntryId, account: CurrentAccount) -> Response:
    with psycopg.connect() as connection:
        meal = connection.execute(
            """
            SELECT meals.id
            FROM meals JOIN food_log_entries AS entries ON meals.id = entries.meal_id
            WHERE entries.id = %s AND meals.user_id = %s FOR UPDATE OF meals
            """,
            (entry_id, account.id),
        ).fetchone()
        if meal is None or not connection.execute(
            "DELETE FROM food_log_entries WHERE id = %s AND meal_id = %s",
            (entry_id, meal[0]),
        ).rowcount:
            raise HTTPException(404, "Entry not found")
        connection.execute(
            "DELETE FROM meals WHERE id = %s AND NOT EXISTS "
            "(SELECT 1 FROM food_log_entries WHERE meal_id = %s)",
            (meal[0], meal[0]),
        )
    return Response(status_code=204)
