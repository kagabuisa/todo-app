const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const sideList = document.getElementById("side-list");
const emptyState = document.getElementById("empty-state");
const count = document.getElementById("count");
const clearDone = document.getElementById("clear-done");
const tabOpen = document.getElementById("tab-open");
const tabCompleted = document.getElementById("tab-completed");
const completedBadge = document.getElementById("completed-badge");

let todos = [];
let activeFilter = "open";
let pollTimer = null;

function capitalizeFirstLetter(value) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDateTime(value) {
  if (!value) return "";
  let date = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    const normalized =
      trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
    date = new Date(normalized);
    if (Number.isNaN(date.getTime())) {
      date = new Date(`${normalized}Z`);
    }
  } else {
    date = new Date(value);
  }
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

async function fetchTodos() {
  const response = await fetch("/api/todos");
  todos = await response.json();
  render();
}

async function addTodo(text) {
  const normalizedText = capitalizeFirstLetter(text);
  const response = await fetch("/api/todos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: normalizedText })
  });
  if (!response.ok) return;
  const todo = await response.json();
  todos.unshift(todo);
  render();
}

async function updateTodo(id, changes) {
  const payload = { ...changes };
  if (typeof payload.text === "string") {
    payload.text = capitalizeFirstLetter(payload.text.trim());
  }
  const response = await fetch(`/api/todos/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!response.ok) return null;
  return response.json();
}

async function removeTodo(id) {
  const response = await fetch(`/api/todos/${id}`, { method: "DELETE" });
  return response.ok;
}

function render() {
  list.innerHTML = "";
  sideList.innerHTML = "";

  const filteredTodos =
    activeFilter === "completed"
      ? todos.filter((todo) => todo.done)
      : todos.filter((todo) => !todo.done);

  if (filteredTodos.length === 0) {
    emptyState.style.display = "block";
  } else {
    emptyState.style.display = "none";
  }

  let remaining = 0;
  let completedCount = 0;

  todos.forEach((todo) => {
    if (!todo.done) {
      remaining += 1;
    } else {
      completedCount += 1;
    }
  });

  filteredTodos.forEach((todo) => {
    const index = todos.findIndex((entry) => entry.id === todo.id);

    const li = document.createElement("li");
    const content = document.createElement("div");
    content.className = "todo-main";
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.done;
    checkbox.addEventListener("change", async () => {
      const updated = await updateTodo(todo.id, { done: checkbox.checked });
      if (updated) {
        todos[index] = updated;
        render();
      }
    });

    const text = document.createElement("span");
    text.className = "task-text";
    text.textContent = capitalizeFirstLetter(todo.text);
    if (todo.done) text.classList.add("done");

    const startMainEdit = () => {
      li.innerHTML = "";
      const input = document.createElement("input");
      input.type = "text";
      input.value = todo.text;
      input.className = "main-edit-input";

      const actions = document.createElement("div");
      actions.className = "main-edit-actions";
      const save = document.createElement("button");
      save.type = "button";
      save.className = "link-button";
      save.textContent = "Save";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "link-button";
      cancel.textContent = "Cancel";

      const commit = async () => {
        const nextText = input.value.trim();
        if (!nextText) {
          input.focus();
          input.select();
          return;
        }
        if (nextText === todo.text) {
          render();
          return;
        }
        const updated = await updateTodo(todo.id, {
          text: nextText,
          done: todo.done
        });
        if (updated) {
          todos[index] = updated;
          render();
        } else {
          render();
        }
      };

      const abandon = () => render();

      save.addEventListener("click", commit);
      cancel.addEventListener("click", abandon);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          abandon();
        }
      });
      input.addEventListener("blur", () => {
        commit();
      });

      actions.appendChild(save);
      actions.appendChild(cancel);
      li.appendChild(input);
      li.appendChild(actions);
      input.focus();
      input.select();
    };

    label.appendChild(checkbox);
    label.appendChild(text);
    content.appendChild(label);

    const meta = document.createElement("div");
    meta.className = "meta-line";
    const createdText = formatDateTime(todo.created_at);
    const completedText = formatDateTime(todo.completed_at);
    const createdLabel = createdText || "—";
    if (todo.done && completedText) {
      meta.textContent = `Created: ${createdLabel} • Completed: ${completedText}`;
    } else {
      meta.textContent = `Created: ${createdLabel}`;
    }
    content.appendChild(meta);
    text.addEventListener("dblclick", startMainEdit);

    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.type = "button";
    remove.className = "link-button";
    remove.addEventListener("click", async () => {
      const ok = await removeTodo(todo.id);
      if (ok) {
        todos.splice(index, 1);
        render();
      }
    });

    li.appendChild(content);
    li.appendChild(remove);
    list.appendChild(li);
  });

  todos.forEach((todo) => {
    const item = document.createElement("li");
    const content = document.createElement("div");
    content.className = "side-item";
    const text = document.createElement("span");
    text.className = "task-text";
    const displayText = capitalizeFirstLetter(todo.text);
    text.textContent = todo.done ? `${displayText} (done)` : displayText;
    if (todo.done) text.classList.add("done");

    const meta = document.createElement("div");
    meta.className = "meta-line";
    const createdText = formatDateTime(todo.created_at);
    const completedText = formatDateTime(todo.completed_at);
    const createdLabel = createdText || "—";
    if (todo.done && completedText) {
      meta.textContent = `Created: ${createdLabel} • Completed: ${completedText}`;
    } else {
      meta.textContent = `Created: ${createdLabel}`;
    }

    content.appendChild(text);
    content.appendChild(meta);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "link-button side-edit-btn";
    editButton.textContent = "Edit";

    const startEdit = () => {
      item.innerHTML = "";
      const input = document.createElement("input");
      input.type = "text";
      input.value = todo.text;
      input.className = "side-edit-input";

      const actions = document.createElement("div");
      actions.className = "side-edit-actions";
      const save = document.createElement("button");
      save.type = "button";
      save.className = "link-button";
      save.textContent = "Save";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "link-button";
      cancel.textContent = "Cancel";

      const commit = async () => {
        const nextText = input.value.trim();
        if (!nextText) {
          input.focus();
          input.select();
          return;
        }
        if (nextText === todo.text) {
          render();
          return;
        }
        const updated = await updateTodo(todo.id, {
          text: nextText,
          done: todo.done
        });
        if (updated) {
          const idx = todos.findIndex((entry) => entry.id === updated.id);
          if (idx !== -1) {
            todos[idx] = updated;
          }
          render();
        } else {
          render();
        }
      };

      const abandon = () => render();

      save.addEventListener("click", commit);
      cancel.addEventListener("click", abandon);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          abandon();
        }
      });
      input.addEventListener("blur", () => {
        commit();
      });

      actions.appendChild(save);
      actions.appendChild(cancel);
      item.appendChild(input);
      item.appendChild(actions);
      input.focus();
      input.select();
    };

    editButton.addEventListener("click", startEdit);
    text.addEventListener("dblclick", startEdit);

    item.appendChild(content);
    item.appendChild(editButton);
    sideList.appendChild(item);
  });

  count.textContent = `${remaining} item${remaining === 1 ? "" : "s"}`;
  completedBadge.textContent = String(completedCount);
  clearDone.disabled = completedCount === 0;
}

function setActiveFilter(nextFilter) {
  activeFilter = nextFilter;
  const openActive = activeFilter === "open";
  tabOpen.classList.toggle("is-active", openActive);
  tabCompleted.classList.toggle("is-active", !openActive);
  tabOpen.setAttribute("aria-selected", String(openActive));
  tabCompleted.setAttribute("aria-selected", String(!openActive));
  render();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  await addTodo(text);
  if (activeFilter !== "open") {
    setActiveFilter("open");
  }
  input.value = "";
  input.focus();
});

clearDone.addEventListener("click", async () => {
  const doneTodos = todos.filter((todo) => todo.done);
  for (const todo of doneTodos) {
    await removeTodo(todo.id);
  }
  todos = todos.filter((todo) => !todo.done);
  render();
});

tabOpen.addEventListener("click", () => setActiveFilter("open"));
tabCompleted.addEventListener("click", () => setActiveFilter("completed"));

fetchTodos();

function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(() => {
    if (document.hidden) return;
    fetchTodos();
  }, 3000);
}

function stopPolling() {
  if (!pollTimer) return;
  clearInterval(pollTimer);
  pollTimer = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopPolling();
  } else {
    fetchTodos();
    startPolling();
  }
});

startPolling();
