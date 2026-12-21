import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [message, setMessage] = useState("Checking database connection…");

  useEffect(() => {
    async function checkHealth() {
      try {
        const response = await fetch("/api/health", { cache: "no-store" });
        const result = await response.json();
        if (response.ok && result.status === "ok") {
          setMessage("Database connected");
          return;
        }
      } catch {
        // A failed request and an unhealthy response use the same status.
      }
      setMessage("Database connection unavailable");
    }

    void checkHealth();
  }, []);

  return (
    <main>
      <h1>Fitness Tracker</h1>
      <p role="status">{message}</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
