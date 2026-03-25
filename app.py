from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any
from uuid import uuid4

from flask import Flask, jsonify, render_template, request


BASE_DIR = Path(__file__).resolve().parent
DATA_FILE = BASE_DIR / "static" / "data" / "tasks.json"


app = Flask(__name__)


def ensure_data_file() -> None:
    """Create demo data the first time the app runs."""
    if DATA_FILE.exists():
        return

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    seed_tasks = [
        {
            "id": str(uuid4()),
            "title": "Plan homepage refresh",
            "description": "Review layout, color balance, and mobile spacing.",
            "priority": "High",
            "category": "Design",
            "dueDate": "2026-03-27",
            "completed": False,
            "createdAt": datetime.utcnow().isoformat(),
        },
        {
            "id": str(uuid4()),
            "title": "Prepare sprint checklist",
            "description": "Draft the next sprint tasks and QA notes.",
            "priority": "Medium",
            "category": "Work",
            "dueDate": "2026-03-29",
            "completed": False,
            "createdAt": datetime.utcnow().isoformat(),
        },
        {
            "id": str(uuid4()),
            "title": "Archive finished onboarding tasks",
            "description": "Move completed setup items into the done view.",
            "priority": "Low",
            "category": "Admin",
            "dueDate": "2026-03-24",
            "completed": True,
            "createdAt": datetime.utcnow().isoformat(),
        },
    ]
    DATA_FILE.write_text(json.dumps(seed_tasks, indent=2), encoding="utf-8")


def read_tasks() -> list[dict[str, Any]]:
    ensure_data_file()
    with DATA_FILE.open("r", encoding="utf-8") as file:
        return json.load(file)


def write_tasks(tasks: list[dict[str, Any]]) -> None:
    DATA_FILE.write_text(json.dumps(tasks, indent=2), encoding="utf-8")


def serialize_tasks(tasks: list[dict[str, Any]], status: str) -> list[dict[str, Any]]:
    if status == "completed":
        return [task for task in tasks if task["completed"]]
    if status == "active":
        return [task for task in tasks if not task["completed"]]
    return tasks


def get_dashboard_stats(tasks: list[dict[str, Any]]) -> dict[str, int]:
    completed = sum(1 for task in tasks if task["completed"])
    active = len(tasks) - completed
    high_priority = sum(1 for task in tasks if task["priority"] == "High" and not task["completed"])
    return {
        "total": len(tasks),
        "active": active,
        "completed": completed,
        "high_priority": high_priority,
    }


def validate_task_payload(payload: dict[str, Any]) -> tuple[bool, str]:
    if not payload.get("title", "").strip():
        return False, "Task title is required."
    if payload.get("priority") not in {"Low", "Medium", "High"}:
        return False, "Priority must be Low, Medium, or High."
    return True, ""


@app.get("/")
def dashboard() -> str:
    tasks = read_tasks()
    return render_template(
        "index.html",
        active_page="dashboard",
        stats=get_dashboard_stats(tasks),
        page_title="TaskFlow | Dashboard",
    )


@app.get("/completed")
def completed() -> str:
    tasks = read_tasks()
    return render_template(
        "index.html",
        active_page="completed",
        stats=get_dashboard_stats(tasks),
        page_title="TaskFlow | Completed Tasks",
    )


@app.get("/api/tasks")
def list_tasks():
    tasks = read_tasks()
    status = request.args.get("status", "all")
    filtered_tasks = serialize_tasks(tasks, status)
    return jsonify({"tasks": filtered_tasks, "stats": get_dashboard_stats(tasks)})


@app.post("/api/tasks")
def create_task():
    payload = request.get_json(silent=True) or {}
    is_valid, message = validate_task_payload(payload)
    if not is_valid:
        return jsonify({"error": message}), 400

    tasks = read_tasks()
    task = {
        "id": str(uuid4()),
        "title": payload["title"].strip(),
        "description": payload.get("description", "").strip(),
        "priority": payload["priority"],
        "category": payload.get("category", "General").strip() or "General",
        "dueDate": payload.get("dueDate", ""),
        "completed": False,
        "createdAt": datetime.utcnow().isoformat(),
    }
    tasks.insert(0, task)
    write_tasks(tasks)
    return jsonify({"message": "Task created successfully.", "task": task, "stats": get_dashboard_stats(tasks)}), 201


@app.put("/api/tasks/<task_id>")
def update_task(task_id: str):
    payload = request.get_json(silent=True) or {}
    is_valid, message = validate_task_payload(payload)
    if not is_valid:
        return jsonify({"error": message}), 400

    tasks = read_tasks()
    for task in tasks:
        if task["id"] == task_id:
            task["title"] = payload["title"].strip()
            task["description"] = payload.get("description", "").strip()
            task["priority"] = payload["priority"]
            task["category"] = payload.get("category", "General").strip() or "General"
            task["dueDate"] = payload.get("dueDate", "")
            write_tasks(tasks)
            return jsonify({"message": "Task updated successfully.", "task": task, "stats": get_dashboard_stats(tasks)})

    return jsonify({"error": "Task not found."}), 404


@app.patch("/api/tasks/<task_id>/toggle")
def toggle_task(task_id: str):
    tasks = read_tasks()
    for task in tasks:
        if task["id"] == task_id:
            task["completed"] = not task["completed"]
            write_tasks(tasks)
            message = "Task marked as complete." if task["completed"] else "Task moved back to active."
            return jsonify({"message": message, "task": task, "stats": get_dashboard_stats(tasks)})

    return jsonify({"error": "Task not found."}), 404


@app.delete("/api/tasks/<task_id>")
def delete_task(task_id: str):
    tasks = read_tasks()
    updated_tasks = [task for task in tasks if task["id"] != task_id]
    if len(updated_tasks) == len(tasks):
        return jsonify({"error": "Task not found."}), 404

    write_tasks(updated_tasks)
    return jsonify({"message": "Task deleted successfully.", "stats": get_dashboard_stats(updated_tasks)})


if __name__ == "__main__":
    ensure_data_file()
    port = int(os.environ.get("PORT", 8000))
    app.run(host="0.0.0.0", port=port, debug=True, use_reloader=False)
