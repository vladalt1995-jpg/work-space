/* Stripe tasks screen. The list is TaskModel.query; row actions stay on the
   existing document listeners (data-taskdone, data-edit-task, data-taskdelay,
   data-taskdelete, data-native-cand, data-native-staff, data-new-task). */
window.workSpaceStripeDesign = window.workSpaceStripeDesign || function () {
  try {
    const query = new URLSearchParams(location.search).get("design");
    if (query === "stripe" || query === "classic") return query === "stripe";
    const stored = localStorage.getItem("workspace.designSystem");
    if (stored === "stripe" || stored === "classic") return stored === "stripe";
    return document.documentElement.dataset.design === "stripe";
  } catch (error) {
    return false;
  }
};

function tasksDue(task) {
  if (task.done) return ["Выполнено", "success"];
  if (TaskModel.matches(task, "overdue")) return ["Просрочено", "danger"];
  if (TaskModel.matches(task, "today")) return ["Сегодня", "warning"];
  if (TaskModel.matches(task, "upcoming")) return ["Предстоит", "accent"];
  if (TaskModel.matches(task, "undated")) return ["Без срока", "neutral"];
  if (task.blocked) return ["Ожидает комплекта", "warning"];
  if (task.suspended) return ["Приостановлена", "warning"];
  return ["Активна", "neutral"];
}

function tasksStateTone(state) {
  if (state === "Договор оформлен" || state === "Выполнено") return "success";
  if (state === "Задача отклонена") return "danger";
  if (state === "Активна") return "neutral";
  return "warning";
}

function tasksScreenRow(task) {
  const time = TaskModel.due(task);
  const due = tasksDue(task);
  if (task.staffId) {
    const person = S.staff.find(item => item.id === task.staffId);
    const date = Number.isFinite(time) ? new Date(time).toLocaleString("ru-RU") : "Без срока";
    const state = task.resolution === "contract" ? "Договор оформлен" : task.resolution === "dismissed" ? "Задача отклонена" : task.suspended ? (task.suspendReason || "Приостановлена") : task.done ? "Выполнено" : task.blocked ? "Ожидает подтверждения комплекта" : "Активна";
    return {
      id: task.id,
      title: task.title || "",
      done: !!task.done,
      checkDisabled: !!(task.suspended || task.blocked),
      canDelay: !task.done && !task.suspended,
      deleteLabel: task.autoContract ? "Отклонить" : "×",
      personKind: "staff",
      personId: person ? person.id : "",
      personName: person ? (person.name || "Без имени") : "Сотрудник удалён",
      project: person ? (person.project || "") : "",
      whenLabel: date,
      completed: "",
      dueChip: due[0],
      dueTone: due[1],
      stateChip: state === due[0] ? "" : state,
      stateTone: tasksStateTone(state),
    };
  }
  const person = S.cands.find(item => item.id === task.candId);
  const date = Number.isFinite(time) ? new Date(time).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", year: "numeric" }) : "Без срока";
  const completed = task.done && Number.isFinite(Date.parse(task.completedAt)) ? " · выполнено " + new Date(task.completedAt).toLocaleDateString("ru-RU") : "";
  return {
    id: task.id,
    title: task.title || "",
    done: !!task.done,
    checkDisabled: false,
    canDelay: !task.done,
    deleteLabel: "×",
    personKind: task.candId ? "candidate" : "",
    personId: person ? person.id : "",
    personName: person ? (person.name || "Без имени") : (task.candId ? "Кандидат удалён" : "Личная"),
    project: person ? (person.project || "") : "",
    whenLabel: date,
    completed: completed,
    dueChip: due[0],
    dueTone: due[1],
    stateChip: "",
    stateTone: "neutral",
  };
}

window.workSpaceTasksSnapshot = () => {
  const result = TaskModel.query(taskList(), S.cands, { ...taskView, staff: S.staff });
  taskView.page = result.page;
  const people = new Map([...S.cands, ...S.staff].map(item => [item.id, item]));
  const names = [...new Set(taskList().map(task => people.get(task.staffId || task.candId)?.project).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
  if (taskView.project && !names.includes(taskView.project)) names.push(taskView.project);
  return {
    q: taskView.q,
    project: taskView.project,
    filter: taskView.filter,
    page: result.page,
    pages: result.pages,
    total: result.total,
    from: result.total ? result.page * taskView.size + 1 : 0,
    to: result.total ? Math.min((result.page + 1) * taskView.size, result.total) : 0,
    reset: !!(taskView.q || taskView.project || taskView.filter !== "active"),
    projects: names,
    filters: taskFilters.map(([key, label]) => ({ key, label, count: result.counts[key] || 0 })),
    rows: result.rows.map(tasksScreenRow),
  };
};

window.workSpaceTasksAct = (action, payload = {}) => {
  if (action === "query") { taskView.q = String(payload.q ?? ""); taskView.page = 0; }
  else if (action === "project") { taskView.project = String(payload.project ?? ""); taskView.page = 0; }
  else if (action === "filter") { taskView.filter = String(payload.filter || "active"); taskView.page = 0; }
  else if (action === "page") { taskView.page = Number(payload.page); }
  else if (action === "reset") Object.assign(taskView, { q: "", project: "", filter: "active", page: 0 });
  else return;
  window.dispatchEvent(new CustomEvent("work-space-screen"));
};

window.addEventListener("workspace-settings", event => {
  const design = event.detail && event.detail.design;
  if (design !== "classic" && design !== "stripe") return;
  if (typeof tab === "undefined" || tab !== "tasks") return;
  if (typeof refresh === "function") refresh();
});

const tasksScreen = VIEWS.tasks;
VIEWS.tasks = () => {
  if (typeof reactScreen === "function" && reactScreen() && window.workSpaceStripeDesign()) {
    const app = $("#app");
    app.dataset.screen = "tasks";
    app.innerHTML = '<div id="ws-tasks-root"></div>';
    window.workSpacePaint?.();
    return;
  }
  tasksScreen();
};
