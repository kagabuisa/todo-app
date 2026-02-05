import express from "express";
import cors from "cors";
import mysql from "mysql2/promise";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, "../public");

app.use(cors());
app.use(express.json());
app.use(express.static(publicDir));

const pool = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "todo_user",
  password: process.env.DB_PASSWORD || "todo_password",
  database: process.env.DB_NAME || "todo_app",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

async function waitForDb() {
  for (let i = 0; i < 20; i += 1) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("Database not ready after multiple attempts");
}

app.get("/api/todos", async (req, res) => {
  const [rows] = await pool.query(
    "SELECT id, text, done, created_at, completed_at FROM todos ORDER BY created_at DESC"
  );
  res.json(rows);
});

app.post("/api/todos", async (req, res) => {
  const text = String(req.body.text || "").trim();
  if (!text) {
    res.status(400).json({ error: "Text is required" });
    return;
  }

  const [result] = await pool.query(
    "INSERT INTO todos (text, done) VALUES (?, ?)",
    [text, false]
  );
  const [rows] = await pool.query(
    "SELECT id, text, done, created_at, completed_at FROM todos WHERE id = ?",
    [result.insertId]
  );
  res.status(201).json(rows[0]);
});

app.put("/api/todos/:id", async (req, res) => {
  const id = Number(req.params.id);
  const hasDone = typeof req.body.done === "boolean";
  const done = hasDone ? req.body.done : null;
  const text = req.body.text ? String(req.body.text).trim() : null;

  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  if (text !== null && !text) {
    res.status(400).json({ error: "Text cannot be empty" });
    return;
  }

  if (text === null && !hasDone) {
    res.status(400).json({ error: "No changes provided" });
    return;
  }

  if (text !== null && hasDone) {
    await pool.query(
      "UPDATE todos SET text = ?, done = ?, completed_at = CASE WHEN ? THEN COALESCE(completed_at, NOW()) ELSE NULL END WHERE id = ?",
      [text, done, done, id]
    );
  } else if (text !== null) {
    await pool.query("UPDATE todos SET text = ? WHERE id = ?", [text, id]);
  } else {
    await pool.query(
      "UPDATE todos SET done = ?, completed_at = CASE WHEN ? THEN COALESCE(completed_at, NOW()) ELSE NULL END WHERE id = ?",
      [done, done, id]
    );
  }

  const [rows] = await pool.query(
    "SELECT id, text, done, created_at, completed_at FROM todos WHERE id = ?",
    [id]
  );

  if (rows.length === 0) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  res.json(rows[0]);
});

app.delete("/api/todos/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [result] = await pool.query("DELETE FROM todos WHERE id = ?", [id]);
  if (result.affectedRows === 0) {
    res.status(404).json({ error: "Todo not found" });
    return;
  }

  res.status(204).end();
});

app.get("*", (req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

waitForDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  });
