import { useEffect, useState, type FormEvent } from "react";

export type Food = {
  id: number;
  name: string;
  serving_label: string;
  serving_grams: string;
  calories: string;
  protein_grams: string;
  carb_grams: string;
  fat_grams: string;
};

const foodFields = [
  { name: "serving_grams", label: "Weight of one serving (g)", min: 0.001 },
  { name: "calories", label: "Calories (kcal)", min: 0 },
  { name: "protein_grams", label: "Protein (g)", min: 0 },
  { name: "carb_grams", label: "Carbs (g)", min: 0 },
  { name: "fat_grams", label: "Fat (g)", min: 0 },
] as const;

export const foodsUrl = "/api/nutrition/foods";

export function FoodDictionary() {
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [editing, setEditing] = useState<Food | null | undefined>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    async function loadFoods() {
      try {
        const response = await fetch(foodsUrl, {
          cache: "no-store",
          signal: request.signal,
        });
        if (!response.ok) throw new Error();
        setFoods(await response.json());
      } catch {
        if (!request.signal.aborted) {
          setError("Could not load your foods. Refresh to try again.");
        }
      }
    }

    void loadFoods();
    return () => request.abort();
  }, []);

  async function saveFood(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      const response = await fetch(editing ? `${foodsUrl}/${editing.id}` : foodsUrl, {
        method: editing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Fitness-Request": "1",
        },
        body: JSON.stringify({
          ...data,
          name: String(data.name).trim(),
          serving_label: String(data.serving_label).trim() || "serving",
        }),
      });
      if (!response.ok) {
        const message = response.status === 422
          ? "Enter a food name, a positive serving weight, and valid nutrition values."
          : "Could not save your food. Please try again.";
        setError(message);
        return;
      }
      const saved: Food = await response.json();
      setFoods(current => [
        ...(current ?? []).filter(food => food.id !== saved.id),
        saved,
      ].sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id));
      setEditing(undefined);
    } catch {
      setError("Could not save your food. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="food-dictionary">
      <h2>Food dictionary</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {foods === null && !error && <p role="status">Loading foods…</p>}
      {editing === undefined ? (
        <>
          {foods?.length === 0 && <p>No foods yet.</p>}
          {foods && <button type="button" onClick={() => setEditing(null)}>Add food</button>}
          {foods && foods.length > 0 && (
            <ul className="food-list">
              {foods.map(food => (
                <li key={food.id}>
                  <h3>{food.name}</h3>
                  <p>1 {food.serving_label} · {Number(food.serving_grams)} g</p>
                  <p>
                    {Number(food.calories)} kcal · {Number(food.protein_grams)} g protein ·{" "}
                    {Number(food.carb_grams)} g carbs · {Number(food.fat_grams)} g fat
                  </p>
                  <button
                    className="secondary"
                    type="button"
                    aria-label={`Edit ${food.name}`}
                    onClick={() => setEditing(food)}
                  >Edit</button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <form key={editing?.id ?? "new"} onSubmit={saveFood}>
          <h3>{editing ? "Edit food" : "Add food"}</h3>
          <label htmlFor="food-name">Food name</label>
          <input id="food-name" name="name" maxLength={120} defaultValue={editing?.name} required />
          <label htmlFor="serving-label">Serving unit</label>
          <input
            id="serving-label" name="serving_label" maxLength={80}
            defaultValue={editing?.serving_label ?? "serving"} placeholder="serving"
            aria-describedby="serving-label-hint"
          />
          <p className="hint" id="serving-label-hint">Use a unit name like slice or cup.</p>
          <p>Enter the weight and nutrition for one serving.</p>
          {foodFields.map(({ name, label, min }) => (
            <div className="food-field" key={name}>
              <label htmlFor={name}>{label}</label>
              <input
                id={name} name={name} type="number" inputMode="decimal" min={min}
                max={9999999.999} step={0.001} defaultValue={editing?.[name]} required
              />
            </div>
          ))}
          <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save food"}</button>
          <button className="secondary" type="button" disabled={saving} onClick={() => {
            setEditing(undefined);
            setError("");
          }}>Cancel</button>
        </form>
      )}
    </section>
  );
}
