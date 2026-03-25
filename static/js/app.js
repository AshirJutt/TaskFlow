const state = {
    tasks: [],
    stats: null,
    statusFilter: document.body.dataset.page === "completed" ? "completed" : "active",
    editingTaskId: null,
    lastFocusedElement: null,
};

const elements = {
    page: document.querySelector(".page-enter"),
    taskList: document.getElementById("task-list"),
    refreshButton: document.getElementById("refresh-button"),
    modal: document.getElementById("task-modal"),
    modalTitle: document.getElementById("modal-title"),
    openModalButton: document.getElementById("open-modal-button"),
    closeModalButton: document.getElementById("close-modal-button"),
    cancelModalButton: document.getElementById("cancel-modal-button"),
    form: document.getElementById("task-form"),
    taskId: document.getElementById("task-id"),
    taskTitle: document.getElementById("task-title"),
    taskDescription: document.getElementById("task-description"),
    taskCategory: document.getElementById("task-category"),
    taskDueDate: document.getElementById("task-due-date"),
    themeSwitch: document.getElementById("theme-switch"),
    toastRegion: document.getElementById("toast-region"),
    statTotal: document.getElementById("stat-total"),
    statActive: document.getElementById("stat-active"),
    statCompleted: document.getElementById("stat-completed"),
    statPriority: document.getElementById("stat-priority"),
};

const observer = new IntersectionObserver(
    (entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                observer.unobserve(entry.target);
            }
        });
    },
    { threshold: 0.12 }
);

document.addEventListener("DOMContentLoaded", () => {
    initializeTheme();
    setupPageTransition();
    bindEvents();
    loadTasks();
});

function bindEvents() {
    elements.openModalButton.addEventListener("click", () => openModal());
    elements.closeModalButton.addEventListener("click", closeModal);
    elements.cancelModalButton.addEventListener("click", closeModal);
    elements.refreshButton.addEventListener("click", loadTasks);
    elements.form.addEventListener("submit", handleFormSubmit);
    elements.themeSwitch.addEventListener("change", handleThemeChange);

    document.addEventListener("click", handleTaskActions);

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !elements.modal.hidden) {
            closeModal();
        }

        if (event.key === "Tab" && !elements.modal.hidden) {
            trapModalFocus(event);
        }
    });

    elements.modal.addEventListener("click", (event) => {
        if (event.target === elements.modal) {
            closeModal();
        }
    });

    // Keep the page transition subtle when users move between Flask pages.
    document.querySelectorAll(".nav-link").forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();
            animatePageExit(() => {
                window.location.href = link.href;
            });
        });
    });
}

function setupPageTransition() {
    requestAnimationFrame(() => {
        elements.page.classList.add("is-visible");
    });
}

function animatePageExit(callback) {
    elements.page.classList.remove("is-visible");
    setTimeout(callback, 220);
}

function initializeTheme() {
    const savedTheme = localStorage.getItem("taskflow-theme");
    const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = savedTheme || (systemPrefersDark ? "dark" : "light");
    applyTheme(theme);

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
        if (!localStorage.getItem("taskflow-theme")) {
            applyTheme(event.matches ? "dark" : "light");
        }
    });
}

function handleThemeChange() {
    const theme = elements.themeSwitch.checked ? "dark" : "light";
    localStorage.setItem("taskflow-theme", theme);
    applyTheme(theme);
}

function applyTheme(theme) {
    document.body.dataset.theme = theme;
    elements.themeSwitch.checked = theme === "dark";
}

async function loadTasks() {
    renderSkeletons();

    try {
        const response = await fetch(`/api/tasks?status=${state.statusFilter}`);
        if (!response.ok) {
            throw new Error("Unable to load tasks right now.");
        }

        const data = await response.json();
        state.tasks = data.tasks;
        state.stats = data.stats;

        // Short delay makes the skeleton feel intentional instead of flickering.
        setTimeout(() => {
            renderTasks();
            updateStats();
        }, 450);
    } catch (error) {
        renderErrorState(error.message);
        showToast(error.message, "error");
    }
}

function renderSkeletons() {
    elements.taskList.setAttribute("aria-busy", "true");
    elements.taskList.innerHTML = Array.from({ length: 3 })
        .map(
            () => `
                <article class="skeleton-card" aria-hidden="true">
                    <div class="skeleton-line large"></div>
                    <div class="skeleton-line medium"></div>
                    <div class="skeleton-line small"></div>
                    <div class="skeleton-chip"></div>
                </article>
            `
        )
        .join("");
}

function renderTasks() {
    elements.taskList.setAttribute("aria-busy", "false");

    if (!state.tasks.length) {
        renderEmptyState();
        return;
    }

    elements.taskList.innerHTML = state.tasks.map(createTaskCardMarkup).join("");
    document.querySelectorAll(".task-card").forEach((card) => observer.observe(card));
}

function renderEmptyState() {
    const isCompletedPage = state.statusFilter === "completed";
    elements.taskList.innerHTML = `
        <article class="empty-state">
            ${
                isCompletedPage
                    ? '<div class="empty-illustration" aria-hidden="true">✓</div>'
                    : '<button class="empty-illustration empty-action-button" type="button" data-action="create" aria-label="Create a new task">+</button>'
            }
            <h4>${isCompletedPage ? "No completed tasks yet" : "Your task list is clear"}</h4>
            <p>
                ${isCompletedPage
                    ? "Completed tasks will appear here once you mark work as done."
                    : "Add a new task to start organizing your day with a polished, distraction-free workflow."}
            </p>
        </article>
    `;
}

function renderErrorState(message) {
    elements.taskList.setAttribute("aria-busy", "false");
    elements.taskList.innerHTML = `
        <article class="empty-state">
            <div class="empty-illustration" aria-hidden="true">!</div>
            <h4>Something went wrong</h4>
            <p>${message}</p>
        </article>
    `;
}

function createTaskCardMarkup(task) {
    const dueText = task.dueDate ? formatDate(task.dueDate) : "No due date";
    const toggleLabel = task.completed ? "Mark as active" : "Mark as complete";
    const priorityClass = `priority-${task.priority.toLowerCase()}`;

    return `
        <article class="task-card" data-task-id="${task.id}" tabindex="0" aria-label="Task ${escapeHtml(task.title)}">
            <div>
                <div class="task-card-header">
                    <div>
                        <h4>${escapeHtml(task.title)}</h4>
                    </div>
                    <span class="priority-pill ${priorityClass}">${task.priority} Priority</span>
                </div>
                <p>${escapeHtml(task.description || "No extra notes for this task.")}</p>
                <div class="task-meta">
                    <span class="pill">${escapeHtml(task.category)}</span>
                    <span class="pill">${dueText}</span>
                </div>
            </div>

            <div class="task-card-actions">
                <div class="action-group">
                    <button class="text-button" type="button" data-action="toggle">${toggleLabel}</button>
                    <button class="text-button" type="button" data-action="edit">Edit</button>
                    <button class="text-button" type="button" data-action="delete" data-variant="danger">Delete</button>
                </div>
            </div>
        </article>
    `;
}

function updateStats() {
    if (!state.stats) {
        return;
    }

    elements.statTotal.textContent = state.stats.total;
    elements.statActive.textContent = state.stats.active;
    elements.statCompleted.textContent = state.stats.completed;
    elements.statPriority.textContent = state.stats.high_priority;
}

async function handleFormSubmit(event) {
    event.preventDefault();

    const formData = new FormData(elements.form);
    const payload = {
        title: formData.get("title")?.trim(),
        description: formData.get("description")?.trim(),
        category: formData.get("category")?.trim(),
        dueDate: formData.get("dueDate"),
        priority: formData.get("priority"),
    };

    const isEditing = Boolean(state.editingTaskId);
    const url = isEditing ? `/api/tasks/${state.editingTaskId}` : "/api/tasks";
    const method = isEditing ? "PUT" : "POST";

    try {
        const response = await fetch(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to save task.");
        }

        closeModal();
        showToast(data.message, "success");

        if (!isEditing && state.statusFilter === "completed") {
            setTimeout(() => {
                animatePageExit(() => {
                    window.location.href = "/";
                });
            }, 300);
            return;
        }

        await loadTasks();
    } catch (error) {
        showToast(error.message, "error");
    }
}

async function handleTaskActions(event) {
    const button = event.target.closest("[data-action]");
    if (!button) {
        return;
    }

    const action = button.dataset.action;
    if (action === "create") {
        openModal();
        return;
    }

    const card = button.closest(".task-card");
    if (!card) {
        return;
    }

    const taskId = card.dataset.taskId;
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) {
        return;
    }

    if (action === "edit") {
        openModal(task);
        return;
    }

    if (action === "toggle") {
        await updateTaskStatus(taskId);
        return;
    }

    if (action === "delete") {
        await deleteTask(taskId);
    }
}

async function updateTaskStatus(taskId) {
    try {
        const response = await fetch(`/api/tasks/${taskId}/toggle`, { method: "PATCH" });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || "Unable to update task.");
        }

        showToast(data.message, "success");
        await loadTasks();
    } catch (error) {
        showToast(error.message, "error");
    }
}

async function deleteTask(taskId) {
    try {
        const response = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || "Unable to delete task.");
        }

        showToast(data.message, "success");
        await loadTasks();
    } catch (error) {
        showToast(error.message, "error");
    }
}

function openModal(task = null) {
    state.lastFocusedElement = document.activeElement;
    state.editingTaskId = task?.id || null;
    elements.modalTitle.textContent = task ? "Edit task" : "Create task";
    elements.form.reset();
    elements.taskId.value = task?.id || "";
    elements.taskTitle.value = task?.title || "";
    elements.taskDescription.value = task?.description || "";
    elements.taskCategory.value = task?.category || "";
    elements.taskDueDate.value = task?.dueDate || "";
    if (task?.priority) {
        const radio = elements.form.querySelector(`input[name="priority"][value="${task.priority}"]`);
        if (radio) {
            radio.checked = true;
        }
    }

    elements.modal.hidden = false;
    requestAnimationFrame(() => {
        elements.modal.classList.add("is-open");
        elements.taskTitle.focus();
    });
}

function closeModal() {
    elements.modal.classList.remove("is-open");
    setTimeout(() => {
        elements.modal.hidden = true;
        state.editingTaskId = null;
        elements.form.reset();
        state.lastFocusedElement?.focus?.();
    }, 220);
}

function trapModalFocus(event) {
    const focusableElements = elements.modal.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled])'
    );

    if (!focusableElements.length) {
        return;
    }

    const first = focusableElements[0];
    const last = focusableElements[focusableElements.length - 1];

    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
        return;
    }

    if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

function showToast(message, type = "success") {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.dataset.type = type;
    toast.innerHTML = `
        <strong>${type === "success" ? "Success" : "Error"}</strong>
        <span>${escapeHtml(message)}</span>
    `;

    elements.toastRegion.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));

    setTimeout(() => {
        toast.classList.remove("is-visible");
        setTimeout(() => toast.remove(), 240);
    }, 2600);
}

function formatDate(value) {
    try {
        return new Intl.DateTimeFormat("en", {
            month: "short",
            day: "numeric",
            year: "numeric",
        }).format(new Date(value));
    } catch (error) {
        return value;
    }
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
