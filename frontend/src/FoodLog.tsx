import { useEffect, useState, type FormEvent } from "react";
import { foodsUrl, type Food } from "./FoodDictionary";

type Unit = "servings" | "grams";
type Nutrition = Pick<Food, "calories" | "protein_grams" | "carb_grams" | "fat_grams">;
type Entry = {
  id: number;
  food: Omit<Food, "id">;
  amount: string;
  unit: Unit;
  grams: string;
  servings: string;
  nutrition: Nutrition;
};
type Meal = { id: number; entries: Entry[] };
type DailyLog = { meals: Meal[]; totals: Nutrition };
type Editor = { mealId: number | null } | { entry: Entry };

const logUrl = "/api/nutrition/log";
const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const display = (amount: string | number) => format.format(Number(amount));

export function localDate() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function moveDate(day: string, offset: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function NutritionSummary({ nutrition }: { nutrition: Nutrition }) {
  return (
    <p>
      {display(nutrition.calories)} kcal · {display(nutrition.protein_grams)} g protein ·{" "}
      {display(nutrition.carb_grams)} g carbs · {display(nutrition.fat_grams)} g fat
    </p>
  );
}

export function NutritionDay({ day, onDayChange, view }: {
  day: string;
  onDayChange: (day: string) => void;
  view: "home" | "log";
}) {
  return (
    <section className="nutrition-panel">
      <h2>{view === "home" ? "Home" : "Food log"}</h2>
      <label htmlFor="log-date">Date</label>
      <div className="log-date-controls">
        <button type="button" aria-label="Previous day" disabled={day === "0001-01-02"}
          onClick={() => onDayChange(moveDate(day, -1))}>‹</button>
        <input id="log-date" type="date" value={day} min="0001-01-02" max="9999-12-30"
          onChange={event => {
            if (event.currentTarget.validity.valid && event.currentTarget.value) {
              onDayChange(event.currentTarget.value);
            }
          }} />
        <button type="button" aria-label="Next day" disabled={day === "9999-12-30"}
          onClick={() => onDayChange(moveDate(day, 1))}>›</button>
      </div>
      <DayLog key={`${day}-${view}`} day={day} view={view} />
    </section>
  );
}

function DayLog({ day, view }: { day: string; view: "home" | "log" }) {
  const [log, setLog] = useState<DailyLog>();
  const [editor, setEditor] = useState<Editor>();
  const [removing, setRemoving] = useState<number>();
  const [error, setError] = useState("");

  async function refreshAfterSave() {
    setError("");
    await loadLog();
    setEditor(undefined);
  }

  async function loadLog(signal?: AbortSignal) {
    try {
      const response = await fetch(`${logUrl}/${day}`, { cache: "no-store", signal });
      if (!response.ok) throw new Error();
      const result: DailyLog = await response.json();
      if (!signal?.aborted) setLog(result);
    } catch {
      if (!signal?.aborted) {
        setLog(undefined);
        setError("Could not load this day. Refresh to try again.");
      }
    }
  }

  useEffect(() => {
    const request = new AbortController();
    void loadLog(request.signal);
    return () => request.abort();
  }, [day]);

  async function removeEntry(entry: Entry) {
    setError("");
    setRemoving(entry.id);
    try {
      const response = await fetch(`${logUrl}/entries/${entry.id}`, {
        method: "DELETE", headers: { "X-Fitness-Request": "1" },
      });
      if (!response.ok) throw new Error();
      await loadLog();
    } catch {
      setError("Could not remove the entry. Please try again.");
    } finally {
      setRemoving(undefined);
    }
  }

  if (view === "home") {
    return (
      <>
        <h3>Daily totals</h3>
        {error && <p className="error" role="alert">{error}</p>}
        {!log && !error && <p role="status">Loading totals…</p>}
        {log && (
          <>
            <dl className="daily-totals">
              <div><dt>Calories</dt><dd>{display(log.totals.calories)} kcal</dd></div>
              <div><dt>Protein</dt><dd>{display(log.totals.protein_grams)} g</dd></div>
              <div><dt>Carbs</dt><dd>{display(log.totals.carb_grams)} g</dd></div>
              <div><dt>Fat</dt><dd>{display(log.totals.fat_grams)} g</dd></div>
            </dl>
            {log.meals.length === 0 && <p>No food logged for this day.</p>}
          </>
        )}
      </>
    );
  }

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {!log && !error && <p role="status">Loading food log…</p>}
      {log && (
        <>
          <h3>Daily totals</h3>
          <NutritionSummary nutrition={log.totals} />
          {log.meals.map(meal => (
            <section className="log-meal" key={meal.id}>
              <h3>Meal</h3>
              <ul className="log-entries">
                {meal.entries.map(entry => (
                  <li key={entry.id}>
                    <strong>{entry.food.name}</strong>
                    <p>{display(entry.servings)} {Number(entry.servings) === 1 ? "serving" : "servings"} · {display(entry.grams)} g</p>
                    <NutritionSummary nutrition={entry.nutrition} />
                    <div className="entry-actions">
                      <button className="secondary" type="button" disabled={!!editor || removing !== undefined}
                        aria-label={`Edit ${entry.food.name} entry`} onClick={() => setEditor({ entry })}>Edit</button>
                      <button className="secondary" type="button" disabled={!!editor || removing !== undefined}
                        aria-label={`Remove ${entry.food.name} entry`} onClick={() => void removeEntry(entry)}>Remove</button>
                    </div>
                    {editor && "entry" in editor && editor.entry.id === entry.id && (
                      <EntryForm day={day} editor={editor} onCancel={() => setEditor(undefined)}
                        onSaved={refreshAfterSave} />
                    )}
                  </li>
                ))}
              </ul>
              {editor && "mealId" in editor && editor.mealId === meal.id ? (
                <EntryForm day={day} editor={editor} onCancel={() => setEditor(undefined)}
                  onSaved={refreshAfterSave} />
              ) : (
                <button type="button" disabled={!!editor || removing !== undefined} onClick={() => setEditor({ mealId: meal.id })}>
                  Add food
                </button>
              )}
            </section>
          ))}
          <section className="log-meal">
            <h3>Meal</h3>
            {editor && "mealId" in editor && editor.mealId === null ? (
              <EntryForm day={day} editor={editor} onCancel={() => setEditor(undefined)}
                onSaved={refreshAfterSave} />
            ) : (
              <button type="button" disabled={!!editor || removing !== undefined} onClick={() => setEditor({ mealId: null })}>
                Add food
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}

function EntryForm({ day, editor, onCancel, onSaved }: {
  day: string;
  editor: Editor;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const entry = "entry" in editor ? editor.entry : undefined;
  const [foods, setFoods] = useState<Food[]>();
  const [foodId, setFoodId] = useState("");
  const [search, setSearch] = useState("");
  const [amount, setAmount] = useState(entry?.amount ?? "1");
  const [unit, setUnit] = useState<Unit>(entry?.unit ?? "servings");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (entry) return;
    const request = new AbortController();
    async function loadFoods() {
      try {
        const response = await fetch(foodsUrl, { cache: "no-store", signal: request.signal });
        if (!response.ok) throw new Error();
        setFoods(await response.json());
      } catch {
        if (!request.signal.aborted) setError("Could not load your foods. Try reopening the picker.");
      }
    }
    void loadFoods();
    return () => request.abort();
  }, [entry]);

  const food = entry?.food ?? foods?.find(item => String(item.id) === foodId);
  const servingGrams = Number(food?.serving_grams);
  const servings = unit === "servings" ? Number(amount) : Number(amount) / servingGrams;
  const grams = unit === "grams" ? Number(amount) : Number(amount) * servingGrams;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    const body = "mealId" in editor
      ? { amount, unit, meal_id: editor.mealId, food_id: Number(foodId) }
      : { amount, unit };
    try {
      const response = await fetch(entry ? `${logUrl}/entries/${entry.id}` : `${logUrl}/${day}/entries`, {
        method: entry ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", "X-Fitness-Request": "1" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(response.status === 422 ? "Enter a positive amount with up to three decimal places."
          : "Could not save this entry. Please try again.");
        return;
      }
      await onSaved();
    } catch {
      setError("Could not save this entry. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="log-entry-form" onSubmit={save}>
      {!entry && (
        <>
          {!foods && !error && <p role="status">Loading foods…</p>}
          {foods?.length === 0 && <p>Add a food in the Food dictionary first.</p>}
          {!!foods?.length && (
            <>
              <label htmlFor="log-food-search">Search foods</label>
              <input id="log-food-search" type="search" value={search} onChange={event => {
                setSearch(event.currentTarget.value);
                setFoodId("");
              }} />
              <label htmlFor="log-food">Food</label>
              <select id="log-food" value={foodId} required onChange={event => setFoodId(event.currentTarget.value)}>
                <option value="">Choose a food</option>
                {foods.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()))
                  .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </>
          )}
        </>
      )}
      {food && (
        <>
          <p>1 {food.serving_label} · {display(food.serving_grams)} g</p>
          <label htmlFor="log-unit">Measure in</label>
          <select id="log-unit" value={unit} onChange={event => {
            const nextUnit = event.currentTarget.value as Unit;
            const converted = nextUnit === "grams" ? grams : servings;
            setUnit(nextUnit);
            if (converted >= 0.001 && converted <= 9999999.999) {
              setAmount(String(Number(converted.toFixed(3))));
            } else {
              setAmount("");
            }
          }}>
            <option value="servings">Servings</option>
            <option value="grams">Grams</option>
          </select>
          <label htmlFor="log-amount">Amount</label>
          <input id="log-amount" type="number" inputMode="decimal" value={amount}
            min="0.001" max="9999999.999" step="0.001" required
            onChange={event => setAmount(event.currentTarget.value)} />
          {Number(amount) > 0 && (
            <p>{unit === "servings" ? `${display(grams)} g` : `${display(servings)} servings`} ·{" "}
              {display(Number(food.calories) * servings)} kcal</p>
          )}
          <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save entry"}</button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="secondary" disabled={saving} onClick={onCancel}>Cancel</button>
    </form>
  );
}
