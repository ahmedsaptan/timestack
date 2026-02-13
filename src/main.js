const boardsEl = document.querySelector("#boards");
const timersEl = document.querySelector("#timers");
const noBoardStateEl = document.querySelector("#no-board-state");
const boardWorkspaceEl = document.querySelector("#board-workspace");
const boardEmptyStateEl = document.querySelector("#board-empty-state");
const activeBoardNameEl = document.querySelector("#active-board-name");
const analyticsPanelEl = document.querySelector("#analytics-panel");
const analyticsSummaryEl = document.querySelector("#analytics-summary");
const analyticsBarsEl = document.querySelector("#analytics-bars");
const boardLabelsEl = document.querySelector("#board-labels");
const labelsCountEl = document.querySelector("#labels-count");

const openBoardBtn = document.querySelector("#open-board-btn");
const openTimerBtn = document.querySelector("#open-timer-btn");
const emptyCreateBoardBtn = document.querySelector("#empty-create-board");
const boardEmptyAddTimerBtn = document.querySelector("#board-empty-add-timer");
const openLabelsBtn = document.querySelector("#open-labels-btn");
const resetBoardBtn = document.querySelector("#reset-board-btn");
const deleteBoardBtn = document.querySelector("#delete-board-btn");
const fabBtn = document.querySelector("#fab");

const boardBackdropEl = document.querySelector("#board-backdrop");
const timerBackdropEl = document.querySelector("#timer-backdrop");
const labelsBackdropEl = document.querySelector("#labels-backdrop");
const closeBoardComposerBtn = document.querySelector("#close-board-composer");
const closeTimerComposerBtn = document.querySelector("#close-timer-composer");
const closeLabelsComposerBtn = document.querySelector("#close-labels-composer");
const labelsBoardNameEl = document.querySelector("#labels-board-name");

const boardForm = document.querySelector("#create-board-form");
const boardErrorEl = document.querySelector("#board-form-error");
const timerForm = document.querySelector("#create-timer-form");
const timerErrorEl = document.querySelector("#timer-form-error");
const timerComposerTitleEl = document.querySelector("#timer-composer-title");
const timerSubmitBtn = document.querySelector("#timer-submit-btn");
const createLabelForm = document.querySelector("#create-label-form");
const labelErrorEl = document.querySelector("#label-form-error");
const timerLabelOptionsEl = document.querySelector("#timer-label-options");

const state = {
  boards: [],
  activeBoardId: null,
  nextBoardId: 1,
  nextTimerId: 1,
  nextLabelId: 1,
};

const palette = ["#ff445c", "#2e7cff", "#1fe197", "#bb57ff", "#ffc54a", "#36d5ff", "#6776ff"];
const DEFAULT_TIMER_COLOR = "#2e7cff";
const colorPattern = /^#[0-9a-f]{6}$/i;
const tauriInvoke = window.__TAURI__?.core?.invoke || null;

let hasPendingSave = false;
let isSaving = false;
let timerComposerMode = "create";
let editingTimerId = null;
let dragTimerId = null;
let dropTargetId = null;
let dropPosition = "before";

const toSeconds = (hours, minutes, seconds) => (hours * 3600) + (minutes * 60) + seconds;
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const asPositiveInt = (value, fallback) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  const normalized = Math.floor(numeric);
  if (normalized <= 0) {
    return fallback;
  }

  return normalized;
};

const asNonNegativeInt = (value, fallback = 0) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }

  return Math.max(0, Math.floor(numeric));
};

const normalizeMode = (value) => (value === "countup" ? "countup" : "countdown");

const normalizeColor = (value, idSeed = 1) => {
  if (typeof value === "string" && colorPattern.test(value)) {
    return value.toLowerCase();
  }

  return palette[(Math.max(1, idSeed) - 1) % palette.length];
};

const markStateDirty = () => {
  hasPendingSave = true;
};

const serializeState = () => JSON.stringify({
  boards: state.boards,
  activeBoardId: state.activeBoardId,
  nextBoardId: state.nextBoardId,
  nextTimerId: state.nextTimerId,
  nextLabelId: state.nextLabelId,
});

const saveStateNow = async () => {
  if (!tauriInvoke || !hasPendingSave || isSaving) {
    return;
  }

  isSaving = true;
  const payload = serializeState();

  try {
    await tauriInvoke("save_state", { data: payload });
    hasPendingSave = false;
  } catch (error) {
    console.error("Failed to save state:", error);
  } finally {
    isSaving = false;
  }
};

const formatTime = (totalSeconds) => {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds].map((entry) => String(entry).padStart(2, "0")).join(":");
};

const splitSeconds = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
};

const getActiveBoard = () => state.boards.find((board) => board.id === state.activeBoardId) || null;
const findTimer = (board, timerId) => board.timers.find((timer) => timer.id === timerId) || null;
const findBoardLabel = (board, labelId) => board.labels.find((label) => label.id === labelId) || null;

const ensureActiveBoard = () => {
  if (state.boards.length === 0) {
    state.activeBoardId = null;
    return null;
  }

  const active = getActiveBoard();
  if (active) {
    return active;
  }

  state.activeBoardId = state.boards[0].id;
  return state.boards[0];
};

const hexToRgb = (hex) => {
  const clean = normalizeColor(hex).slice(1);
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
};

const rgbToHex = ({ r, g, b }) => {
  const toHex = (value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

const blendColors = (colors) => {
  if (colors.length === 0) {
    return DEFAULT_TIMER_COLOR;
  }

  const total = colors.reduce((acc, color) => {
    const rgb = hexToRgb(color);
    return {
      r: acc.r + rgb.r,
      g: acc.g + rgb.g,
      b: acc.b + rgb.b,
    };
  }, { r: 0, g: 0, b: 0 });

  return rgbToHex({
    r: total.r / colors.length,
    g: total.g / colors.length,
    b: total.b / colors.length,
  });
};

const getTimerColors = (board, timer) => {
  const colors = timer.labelIds
    .map((labelId) => findBoardLabel(board, labelId)?.color)
    .filter(Boolean)
    .map((color) => normalizeColor(color));

  if (colors.length === 0) {
    return { primary: DEFAULT_TIMER_COLOR, ringColors: [DEFAULT_TIMER_COLOR] };
  }

  if (colors.length === 1) {
    return { primary: colors[0], ringColors: colors };
  }

  return { primary: blendColors(colors), ringColors: colors };
};

const toTurn = (value) => `${value.toFixed(4)}turn`;

const buildTimerProgressStops = (ringColors, progress) => {
  const p = clamp(progress, 0, 1);
  const empty = "rgba(110, 130, 190, 0.18)";

  if (p <= 0) {
    return `${empty} 0turn 1turn`;
  }

  const stops = [];
  if (ringColors.length <= 1) {
    stops.push(`${ringColors[0]} 0turn ${toTurn(p)}`);
  } else {
    ringColors.forEach((color, index) => {
      const start = (p * index) / ringColors.length;
      const end = (p * (index + 1)) / ringColors.length;
      if (end > start) {
        stops.push(`${color} ${toTurn(start)} ${toTurn(end)}`);
      }
    });
  }

  if (p < 1) {
    stops.push(`${empty} ${toTurn(p)} 1turn`);
  }

  return stops.join(", ");
};

const getShownSeconds = (timer) => (timer.mode === "countdown"
  ? timer.seedSeconds - timer.elapsedSeconds
  : timer.seedSeconds + timer.elapsedSeconds);

const getRingProgress = (timer) => {
  if (timer.mode === "countdown") {
    if (timer.seedSeconds <= 0) {
      return 1;
    }
    return clamp(timer.elapsedSeconds / timer.seedSeconds, 0, 1);
  }

  const loop = 60;
  return (timer.elapsedSeconds % loop) / loop;
};

const clearDropMarkers = () => {
  timersEl.querySelectorAll(".drop-before, .drop-after").forEach((element) => {
    element.classList.remove("drop-before", "drop-after");
  });
};

const clearDragState = () => {
  dragTimerId = null;
  dropTargetId = null;
  dropPosition = "before";
  timersEl.querySelectorAll(".drop-before, .drop-after, .dragging").forEach((element) => {
    element.classList.remove("drop-before", "drop-after", "dragging");
  });
};

const getTimerEvaluationSeconds = (timer) => Math.max(0, getShownSeconds(timer));

const createStatCard = (label, value) => {
  const card = document.createElement("article");
  card.className = "stat-card";

  const labelEl = document.createElement("p");
  labelEl.className = "stat-label";
  labelEl.textContent = label;

  const valueEl = document.createElement("p");
  valueEl.className = "stat-value";
  valueEl.textContent = value;

  card.append(labelEl, valueEl);
  return card;
};

const renderAnalytics = (board) => {
  if (!board) {
    analyticsPanelEl.classList.add("hidden");
    analyticsSummaryEl.innerHTML = "";
    analyticsBarsEl.innerHTML = "";
    return;
  }

  analyticsPanelEl.classList.remove("hidden");
  analyticsSummaryEl.innerHTML = "";
  analyticsBarsEl.innerHTML = "";

  const rows = board.timers.map((timer) => ({
    id: timer.id,
    name: timer.name,
    seconds: getTimerEvaluationSeconds(timer),
    color: getTimerColors(board, timer).primary,
  }));

  if (rows.length === 0) {
    analyticsSummaryEl.append(
      createStatCard("Highest", "-"),
      createStatCard("Lowest", "-"),
    );

    const empty = document.createElement("p");
    empty.className = "analytics-empty";
    empty.textContent = "Add timers to see histogram results.";
    analyticsBarsEl.append(empty);
    return;
  }

  const highest = rows.reduce((best, row) => (row.seconds > best.seconds ? row : best), rows[0]);
  const lowest = rows.reduce((best, row) => (row.seconds < best.seconds ? row : best), rows[0]);

  analyticsSummaryEl.append(
    createStatCard("Highest", `${highest.name} (${formatTime(highest.seconds)})`),
    createStatCard("Lowest", `${lowest.name} (${formatTime(lowest.seconds)})`),
  );

  const sorted = [...rows].sort((a, b) => b.seconds - a.seconds);
  const maxSeconds = Math.max(...sorted.map((row) => row.seconds), 1);

  sorted.forEach((row) => {
    const bin = document.createElement("article");
    bin.className = "hist-bin";

    const track = document.createElement("div");
    track.className = "hist-track";

    const bar = document.createElement("div");
    bar.className = "hist-bar";
    bar.style.setProperty("--bar-color", row.color);
    bar.style.height = `${Math.max((row.seconds / maxSeconds) * 100, 5)}%`;
    bar.title = `${row.name}: ${formatTime(row.seconds)}`;

    const time = document.createElement("p");
    time.className = "hist-time";
    time.textContent = formatTime(row.seconds);

    const name = document.createElement("p");
    name.className = "hist-name";
    name.textContent = row.name;
    name.title = row.name;

    track.append(bar);
    bin.append(track, time, name);
    analyticsBarsEl.append(bin);
  });
};

const createBoard = (name) => {
  const id = state.nextBoardId++;
  return {
    id,
    name: name || `Board ${id}`,
    labels: [],
    timers: [],
  };
};

const createTimer = ({ name, mode, seedSeconds, labelIds }) => {
  const id = state.nextTimerId++;
  return {
    id,
    name: name || `Timer ${id}`,
    mode,
    seedSeconds,
    elapsedSeconds: 0,
    running: false,
    done: false,
    entering: true,
    labelIds,
  };
};

const createBoardLabel = ({ name, color }) => ({
  id: state.nextLabelId++,
  name,
  color,
});

const hideBoardError = () => {
  boardErrorEl.hidden = true;
  boardErrorEl.textContent = "";
};

const showBoardError = (message) => {
  boardErrorEl.hidden = false;
  boardErrorEl.textContent = message;
};

const hideTimerError = () => {
  timerErrorEl.hidden = true;
  timerErrorEl.textContent = "";
};

const showTimerError = (message) => {
  timerErrorEl.hidden = false;
  timerErrorEl.textContent = message;
};

const hideLabelError = () => {
  labelErrorEl.hidden = true;
  labelErrorEl.textContent = "";
};

const showLabelError = (message) => {
  labelErrorEl.hidden = false;
  labelErrorEl.textContent = message;
};

const openBoardComposer = () => {
  hideBoardError();
  boardBackdropEl.hidden = false;
  setTimeout(() => {
    document.querySelector("#board-name")?.focus();
  }, 0);
};

const closeBoardComposer = () => {
  boardBackdropEl.hidden = true;
  hideBoardError();
};

const renderTimerLabelOptions = (board, selectedLabelIds = []) => {
  timerLabelOptionsEl.innerHTML = "";

  if (!board || board.labels.length === 0) {
    const hint = document.createElement("p");
    hint.className = "empty-hint";
    hint.textContent = "No labels yet. Add labels in board management first.";
    timerLabelOptionsEl.append(hint);
    return;
  }

  board.labels.forEach((label) => {
    const option = document.createElement("label");
    option.className = "label-option";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "label-id";
    checkbox.value = String(label.id);
    checkbox.checked = selectedLabelIds.includes(label.id);

    const chip = document.createElement("span");
    chip.className = "label-option-chip";
    chip.innerHTML = `<span class="swatch" style="background:${label.color}"></span>${label.name}`;

    option.append(checkbox, chip);
    timerLabelOptionsEl.append(option);
  });
};

const setTimerComposerState = ({ mode, timer = null }) => {
  timerComposerMode = mode;
  editingTimerId = timer ? timer.id : null;

  if (mode === "edit" && timer) {
    timerComposerTitleEl.textContent = "Edit timer";
    timerSubmitBtn.textContent = "Save changes";
    return;
  }

  timerComposerTitleEl.textContent = "New timer";
  timerSubmitBtn.textContent = "Add to board";
};

const setTimerFormValues = ({ name, mode, seedSeconds }) => {
  const { hours, minutes, seconds } = splitSeconds(seedSeconds);
  document.querySelector("#timer-name").value = name || "";
  document.querySelector("#timer-mode").value = mode || "countup";
  document.querySelector("#timer-hours").value = String(hours);
  document.querySelector("#timer-minutes").value = String(minutes);
  document.querySelector("#timer-seconds").value = String(seconds);
};

const openTimerComposer = (options = null) => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard) {
    openBoardComposer();
    return;
  }

  const isEditing = options?.mode === "edit" && options.timer;
  if (isEditing) {
    setTimerComposerState({ mode: "edit", timer: options.timer });
    setTimerFormValues({
      name: options.timer.name,
      mode: options.timer.mode,
      seedSeconds: options.timer.seedSeconds,
    });
    renderTimerLabelOptions(activeBoard, options.timer.labelIds);
  } else {
    setTimerComposerState({ mode: "create" });
    timerForm.reset();
    setTimerFormValues({ name: "", mode: "countup", seedSeconds: 0 });
    renderTimerLabelOptions(activeBoard, []);
  }

  hideTimerError();
  timerBackdropEl.hidden = false;

  setTimeout(() => {
    document.querySelector("#timer-name")?.focus();
  }, 0);
};

const closeTimerComposer = () => {
  timerBackdropEl.hidden = true;
  setTimerComposerState({ mode: "create" });
  hideTimerError();
};

const openLabelsComposer = () => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard) {
    openBoardComposer();
    return;
  }

  hideLabelError();
  labelsBoardNameEl.textContent = activeBoard.name;
  renderBoardLabels(activeBoard);
  labelsBackdropEl.hidden = false;
  setTimeout(() => {
    document.querySelector("#label-name")?.focus();
  }, 0);
};

const closeLabelsComposer = () => {
  labelsBackdropEl.hidden = true;
  hideLabelError();
};

const renderBoards = () => {
  boardsEl.innerHTML = "";

  const activeBoard = ensureActiveBoard();
  state.boards.forEach((board) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "board-chip";
    chip.dataset.boardId = String(board.id);
    if (activeBoard && activeBoard.id === board.id) {
      chip.classList.add("active");
    }

    chip.innerHTML = `
      <span>${board.name}</span>
      <span class="board-chip-count">${board.timers.length}</span>
    `;

    boardsEl.append(chip);
  });
};

const renderBoardLabels = (board) => {
  boardLabelsEl.innerHTML = "";

  const count = board?.labels.length || 0;
  labelsCountEl.textContent = `${count} label${count === 1 ? "" : "s"}`;

  if (!board || count === 0) {
    const empty = document.createElement("p");
    empty.className = "board-label-empty";
    empty.textContent = "No labels on this board.";
    boardLabelsEl.append(empty);
    return;
  }

  board.labels.forEach((label) => {
    const item = document.createElement("div");
    item.className = "board-label-item";
    item.dataset.labelId = String(label.id);

    const swatch = document.createElement("span");
    swatch.className = "board-label-swatch";
    swatch.style.background = label.color;

    const nameBtn = document.createElement("button");
    nameBtn.type = "button";
    nameBtn.className = "board-label-name";
    nameBtn.dataset.action = "rename-board-label";
    nameBtn.textContent = label.name;

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.value = label.color;
    colorInput.className = "board-label-color";
    colorInput.dataset.action = "recolor-board-label";

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "board-label-delete";
    deleteBtn.dataset.action = "delete-board-label";
    deleteBtn.textContent = "x";

    item.append(swatch, nameBtn, colorInput, deleteBtn);
    boardLabelsEl.append(item);
  });
};

const buildControlButton = ({ label, action, className = "control-btn", disabled = false }) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.dataset.action = action;
  button.textContent = label;
  button.disabled = disabled;
  return button;
};

const renderTimerCard = (board, timer, index) => {
  const card = document.createElement("article");
  card.className = "timer-card";
  card.dataset.timerId = String(timer.id);
  card.draggable = true;
  const timerColors = getTimerColors(board, timer);
  card.style.setProperty("--timer-color", timerColors.primary);
  card.style.setProperty("--timer-progress-stops", buildTimerProgressStops(timerColors.ringColors, getRingProgress(timer)));
  card.style.setProperty("--index", String(index));

  if (timer.entering) {
    card.classList.add("entering");
  }

  const orb = document.createElement("div");
  orb.className = "timer-orb";

  const orbCore = document.createElement("div");
  orbCore.className = "orb-core";

  const valueEl = document.createElement("p");
  valueEl.className = "timer-value js-value";

  const nameEl = document.createElement("p");
  nameEl.className = "timer-name";
  nameEl.textContent = timer.name;

  const modeEl = document.createElement("p");
  modeEl.className = "timer-mode";
  modeEl.textContent = timer.mode === "countdown" ? "Countdown" : "Count up";

  orbCore.append(valueEl, nameEl, modeEl);
  orb.append(orbCore);

  const controls = document.createElement("div");
  controls.className = "timer-controls";
  controls.append(
    buildControlButton({ label: timer.running ? "Pause" : "Start", action: "toggle-running" }),
    buildControlButton({ label: "Edit", action: "edit-timer" }),
    buildControlButton({ label: "Reset", action: "reset-timer" }),
    buildControlButton({ label: "Delete", action: "delete-timer", className: "control-btn danger" }),
  );

  const statusEl = document.createElement("p");
  statusEl.className = "status-line js-status";

  const labelsWrap = document.createElement("div");
  labelsWrap.className = "timer-labels";

  const assignedLabels = timer.labelIds
    .map((labelId) => findBoardLabel(board, labelId))
    .filter(Boolean);

  if (assignedLabels.length === 0) {
    const noLabelEl = document.createElement("p");
    noLabelEl.className = "timer-label-empty";
    noLabelEl.textContent = "No labels";
    labelsWrap.append(noLabelEl);
  } else {
    assignedLabels.forEach((label) => {
      const chip = document.createElement("span");
      chip.className = "timer-label-chip";
      chip.innerHTML = `<span class="swatch" style="background:${label.color}"></span>${label.name}`;
      labelsWrap.append(chip);
    });
  }

  card.append(orb, controls, statusEl, labelsWrap);
  timer.entering = false;
  return card;
};

const refreshTimerVisuals = (board) => {
  board.timers.forEach((timer) => {
    const card = timersEl.querySelector(`[data-timer-id="${timer.id}"]`);
    if (!card) {
      return;
    }

    const shownSeconds = getShownSeconds(timer);
    const isCountdownFinished = timer.mode === "countdown" && shownSeconds <= 0;
    const timerColors = getTimerColors(board, timer);

    card.style.setProperty("--p", String(getRingProgress(timer)));
    card.style.setProperty("--timer-color", timerColors.primary);
    card.style.setProperty("--timer-progress-stops", buildTimerProgressStops(timerColors.ringColors, getRingProgress(timer)));
    card.classList.toggle("running", timer.running);
    card.classList.toggle("done", isCountdownFinished);

    const valueEl = card.querySelector(".js-value");
    const statusEl = card.querySelector(".js-status");
    const toggleButton = card.querySelector('[data-action="toggle-running"]');

    if (valueEl) {
      const nextValue = formatTime(shownSeconds);
      if (valueEl.textContent !== nextValue) {
        valueEl.textContent = nextValue;
        if (timer.running) {
          valueEl.classList.remove("tick");
          void valueEl.offsetWidth;
          valueEl.classList.add("tick");
        }
      }
    }

    if (statusEl) {
      statusEl.hidden = !isCountdownFinished;
      statusEl.textContent = isCountdownFinished ? "Finished" : "";
    }

    if (toggleButton) {
      toggleButton.textContent = timer.running ? "Pause" : "Start";
    }
  });

  renderAnalytics(board);
};

const renderTimers = (board) => {
  timersEl.innerHTML = "";

  board.timers.forEach((timer, index) => {
    timersEl.append(renderTimerCard(board, timer, index));
  });

  refreshTimerVisuals(board);
};

const renderWorkspace = () => {
  const activeBoard = ensureActiveBoard();
  const hasBoards = state.boards.length > 0;

  noBoardStateEl.classList.toggle("hidden", hasBoards);
  boardWorkspaceEl.classList.toggle("hidden", !hasBoards);

  openTimerBtn.disabled = !hasBoards;
  openLabelsBtn.disabled = !hasBoards;
  resetBoardBtn.disabled = !hasBoards;
  deleteBoardBtn.disabled = !hasBoards;
  createLabelForm.querySelector("button[type='submit']").disabled = !hasBoards;

  if (!hasBoards || !activeBoard) {
    boardsEl.innerHTML = "";
    timersEl.innerHTML = "";
    boardLabelsEl.innerHTML = "";
    labelsCountEl.textContent = "0 labels";
    boardEmptyStateEl.classList.add("hidden");
    fabBtn.setAttribute("aria-label", "Create board");
    labelsBackdropEl.hidden = true;
    analyticsPanelEl.classList.add("hidden");
    analyticsSummaryEl.innerHTML = "";
    analyticsBarsEl.innerHTML = "";
    renderTimerLabelOptions(null);
    return;
  }

  renderBoards();
  renderTimerLabelOptions(activeBoard);
  if (!labelsBackdropEl.hidden) {
    labelsBoardNameEl.textContent = activeBoard.name;
    renderBoardLabels(activeBoard);
  }

  activeBoardNameEl.textContent = activeBoard.name;
  boardEmptyStateEl.classList.toggle("hidden", activeBoard.timers.length > 0);
  timersEl.classList.toggle("hidden", activeBoard.timers.length === 0);
  fabBtn.setAttribute("aria-label", "Add timer");

  if (activeBoard.timers.length > 0) {
    renderTimers(activeBoard);
  } else {
    timersEl.innerHTML = "";
    renderAnalytics(activeBoard);
  }
};

const startPauseTimer = (timer) => {
  if (timer.done && timer.mode === "countdown") {
    timer.done = false;
    timer.elapsedSeconds = 0;
  }
  timer.running = !timer.running;
  markStateDirty();
};

const resetTimer = (timer) => {
  timer.elapsedSeconds = 0;
  timer.done = false;
  timer.running = false;
  markStateDirty();
};

const resetBoardTimers = (board) => {
  board.timers.forEach((timer) => {
    timer.elapsedSeconds = 0;
    timer.done = false;
    timer.running = false;
  });
  markStateDirty();
};

const moveTimerByDrop = (board, draggedId, targetId, position) => {
  const fromIndex = board.timers.findIndex((timer) => timer.id === draggedId);
  const toIndexRaw = board.timers.findIndex((timer) => timer.id === targetId);

  if (fromIndex === -1 || toIndexRaw === -1 || fromIndex === toIndexRaw) {
    return false;
  }

  const [dragged] = board.timers.splice(fromIndex, 1);
  let toIndex = toIndexRaw;

  if (fromIndex < toIndex) {
    toIndex -= 1;
  }

  const insertIndex = position === "after" ? toIndex + 1 : toIndex;
  board.timers.splice(clamp(insertIndex, 0, board.timers.length), 0, dragged);
  markStateDirty();
  return true;
};

const addBoardLabel = (board, name, color) => {
  board.labels.push(createBoardLabel({ name, color }));
  markStateDirty();
};

const renameBoardLabel = (board, labelId, name) => {
  const label = findBoardLabel(board, labelId);
  if (!label) {
    return;
  }

  label.name = name;
  markStateDirty();
};

const recolorBoardLabel = (board, labelId, color) => {
  const label = findBoardLabel(board, labelId);
  if (!label) {
    return;
  }

  label.color = color;
  markStateDirty();
};

const deleteBoardLabel = (board, labelId) => {
  const index = board.labels.findIndex((label) => label.id === labelId);
  if (index === -1) {
    return;
  }

  board.labels.splice(index, 1);
  board.timers.forEach((timer) => {
    timer.labelIds = timer.labelIds.filter((id) => id !== labelId);
  });
  markStateDirty();
};

const getSelectedTimerLabelIds = (board) => {
  const selected = Array.from(
    timerForm.querySelectorAll('input[name="label-id"]:checked'),
  ).map((input) => asPositiveInt(input.value, 0));

  const existingIds = new Set(board.labels.map((label) => label.id));
  return [...new Set(selected.filter((id) => existingIds.has(id)))];
};

const hydrateState = (rawJson) => {
  if (typeof rawJson !== "string" || rawJson.trim() === "") {
    return false;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    console.error("Failed to parse saved state:", error);
    return false;
  }

  if (!parsed || typeof parsed !== "object") {
    return false;
  }

  const rawBoards = Array.isArray(parsed.boards) ? parsed.boards : [];
  const boards = [];

  let maxBoardId = 0;
  let maxTimerId = 0;
  let maxLabelId = 0;

  rawBoards.forEach((rawBoard, boardIndex) => {
    if (!rawBoard || typeof rawBoard !== "object") {
      return;
    }

    const boardId = asPositiveInt(rawBoard.id, boardIndex + 1);
    maxBoardId = Math.max(maxBoardId, boardId);

    const boardName = typeof rawBoard.name === "string" && rawBoard.name.trim()
      ? rawBoard.name.trim()
      : `Board ${boardId}`;

    const labels = [];
    const labelNameToId = new Map();

    const upsertBoardLabel = (name, color, preferredId = null) => {
      const cleanName = typeof name === "string" ? name.trim() : "";
      if (!cleanName) {
        return null;
      }

      const key = cleanName.toLowerCase();
      const existingId = labelNameToId.get(key);
      if (existingId) {
        const existingLabel = labels.find((item) => item.id === existingId);
        if (existingLabel && !colorPattern.test(existingLabel.color)) {
          existingLabel.color = normalizeColor(color, existingId);
        }
        return existingId;
      }

      const rawId = asPositiveInt(preferredId, maxLabelId + 1);
      const id = rawId <= maxLabelId ? (maxLabelId + 1) : rawId;
      maxLabelId = Math.max(maxLabelId, id);

      const label = {
        id,
        name: cleanName,
        color: normalizeColor(color, id),
      };

      labels.push(label);
      labelNameToId.set(key, id);
      return id;
    };

    const rawBoardLabels = Array.isArray(rawBoard.labels) ? rawBoard.labels : [];
    rawBoardLabels.forEach((rawLabel, labelIndex) => {
      if (!rawLabel || typeof rawLabel !== "object") {
        return;
      }

      const preferredId = asPositiveInt(rawLabel.id, labelIndex + 1);
      upsertBoardLabel(rawLabel.name, rawLabel.color, preferredId);
    });

    const rawTimers = Array.isArray(rawBoard.timers) ? rawBoard.timers : [];
    const timers = [];

    rawTimers.forEach((rawTimer, timerIndex) => {
      if (!rawTimer || typeof rawTimer !== "object") {
        return;
      }

      const timerId = asPositiveInt(rawTimer.id, timerIndex + 1);
      maxTimerId = Math.max(maxTimerId, timerId);

      const mode = normalizeMode(rawTimer.mode);
      const seedSeconds = asNonNegativeInt(rawTimer.seedSeconds, 0);
      let elapsedSeconds = asNonNegativeInt(rawTimer.elapsedSeconds, 0);
      let done = Boolean(rawTimer.done);
      let running = Boolean(rawTimer.running);

      if (mode === "countdown" && elapsedSeconds >= seedSeconds) {
        elapsedSeconds = seedSeconds;
        done = true;
        running = false;
      }

      const timerName = typeof rawTimer.name === "string" && rawTimer.name.trim()
        ? rawTimer.name.trim()
        : `Timer ${timerId}`;

      let labelIds = [];
      if (Array.isArray(rawTimer.labelIds)) {
        labelIds = rawTimer.labelIds
          .map((id) => asPositiveInt(id, 0))
          .filter((id) => labels.some((label) => label.id === id));
      } else if (Array.isArray(rawTimer.labels)) {
        labelIds = rawTimer.labels
          .map((legacyLabel) => {
            if (!legacyLabel || typeof legacyLabel !== "object") {
              return null;
            }
            return upsertBoardLabel(
              legacyLabel.name || legacyLabel.text,
              legacyLabel.color || rawTimer.color,
              legacyLabel.id,
            );
          })
          .filter(Boolean);
      }

      labelIds = [...new Set(labelIds)];

      timers.push({
        id: timerId,
        name: timerName,
        mode,
        seedSeconds,
        elapsedSeconds,
        running,
        done,
        entering: false,
        labelIds,
      });
    });

    boards.push({
      id: boardId,
      name: boardName,
      labels,
      timers,
    });
  });

  state.boards = boards;
  state.nextBoardId = Math.max(asPositiveInt(parsed.nextBoardId, 1), maxBoardId + 1);
  state.nextTimerId = Math.max(asPositiveInt(parsed.nextTimerId, 1), maxTimerId + 1);
  state.nextLabelId = Math.max(asPositiveInt(parsed.nextLabelId, 1), maxLabelId + 1);

  const preferredActiveBoardId = asPositiveInt(parsed.activeBoardId, 0);
  state.activeBoardId = boards.some((board) => board.id === preferredActiveBoardId)
    ? preferredActiveBoardId
    : (boards[0]?.id || null);

  return true;
};

openBoardBtn.addEventListener("click", openBoardComposer);
emptyCreateBoardBtn.addEventListener("click", openBoardComposer);
openTimerBtn.addEventListener("click", openTimerComposer);
openLabelsBtn.addEventListener("click", openLabelsComposer);
boardEmptyAddTimerBtn.addEventListener("click", openTimerComposer);

fabBtn.addEventListener("click", () => {
  if (state.boards.length === 0) {
    openBoardComposer();
    return;
  }
  openTimerComposer();
});

closeBoardComposerBtn.addEventListener("click", closeBoardComposer);
closeTimerComposerBtn.addEventListener("click", closeTimerComposer);
closeLabelsComposerBtn.addEventListener("click", closeLabelsComposer);

boardBackdropEl.addEventListener("click", (event) => {
  if (event.target === boardBackdropEl) {
    closeBoardComposer();
  }
});

timerBackdropEl.addEventListener("click", (event) => {
  if (event.target === timerBackdropEl) {
    closeTimerComposer();
  }
});

labelsBackdropEl.addEventListener("click", (event) => {
  if (event.target === labelsBackdropEl) {
    closeLabelsComposer();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }

  if (!timerBackdropEl.hidden) {
    closeTimerComposer();
    return;
  }

  if (!labelsBackdropEl.hidden) {
    closeLabelsComposer();
    return;
  }

  if (!boardBackdropEl.hidden) {
    closeBoardComposer();
  }
});

boardForm.addEventListener("submit", (event) => {
  event.preventDefault();
  hideBoardError();

  const data = new FormData(boardForm);
  const name = String(data.get("name") || "").trim();

  if (!name) {
    showBoardError("Board name is required.");
    return;
  }

  const board = createBoard(name);
  state.boards.push(board);
  state.activeBoardId = board.id;
  markStateDirty();

  boardForm.reset();
  closeBoardComposer();
  renderWorkspace();
});

createLabelForm.addEventListener("submit", (event) => {
  event.preventDefault();
  hideLabelError();

  const board = ensureActiveBoard();
  if (!board) {
    showLabelError("Create a board first.");
    return;
  }

  const data = new FormData(createLabelForm);
  const name = String(data.get("name") || "").trim();
  const color = normalizeColor(String(data.get("color") || ""), state.nextLabelId);

  if (!name) {
    showLabelError("Label name is required.");
    return;
  }

  const duplicate = board.labels.some((label) => label.name.toLowerCase() === name.toLowerCase());
  if (duplicate) {
    showLabelError("Label name already exists in this board.");
    return;
  }

  addBoardLabel(board, name, color);

  createLabelForm.reset();
  document.querySelector("#label-color").value = palette[(state.nextLabelId - 1) % palette.length];
  renderWorkspace();
});

timerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  hideTimerError();

  const activeBoard = ensureActiveBoard();
  if (!activeBoard) {
    showTimerError("Create a board first.");
    return;
  }

  const data = new FormData(timerForm);
  const name = String(data.get("name") || "").trim();
  const mode = String(data.get("mode") || "countup");
  const hours = Number(data.get("hours") || 0);
  const minutes = Number(data.get("minutes") || 0);
  const seconds = Number(data.get("seconds") || 0);

  const normalizedHours = clamp(Math.floor(hours), 0, 999);
  const normalizedMinutes = clamp(Math.floor(minutes), 0, 59);
  const normalizedSeconds = clamp(Math.floor(seconds), 0, 59);

  const seedSeconds = toSeconds(normalizedHours, normalizedMinutes, normalizedSeconds);
  if (mode === "countdown" && seedSeconds === 0) {
    showTimerError("Countdown needs at least 1 second.");
    return;
  }

  const labelIds = getSelectedTimerLabelIds(activeBoard);
  if (timerComposerMode === "edit" && editingTimerId !== null) {
    const existingTimer = findTimer(activeBoard, editingTimerId);
    if (!existingTimer) {
      showTimerError("Timer no longer exists.");
      return;
    }

    existingTimer.name = name || existingTimer.name;
    existingTimer.mode = normalizeMode(mode);
    existingTimer.seedSeconds = seedSeconds;
    existingTimer.labelIds = labelIds;
    existingTimer.elapsedSeconds = 0;
    existingTimer.done = false;
    existingTimer.running = false;
    existingTimer.entering = false;
  } else {
    activeBoard.timers.push(createTimer({ name, mode, seedSeconds, labelIds }));
  }
  markStateDirty();

  closeTimerComposer();
  renderWorkspace();
});

boardsEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-board-id]");
  if (!button) {
    return;
  }

  const boardId = Number(button.dataset.boardId);
  if (!Number.isFinite(boardId)) {
    return;
  }

  state.activeBoardId = boardId;
  markStateDirty();
  if (!timerBackdropEl.hidden) {
    closeTimerComposer();
  }
  renderWorkspace();
});

boardLabelsEl.addEventListener("click", (event) => {
  const board = ensureActiveBoard();
  if (!board) {
    return;
  }

  const item = event.target.closest("[data-label-id]");
  if (!item) {
    return;
  }

  const labelId = Number(item.dataset.labelId);
  if (!Number.isFinite(labelId)) {
    return;
  }

  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) {
    return;
  }

  const action = actionEl.dataset.action;
  if (action === "rename-board-label") {
    const current = findBoardLabel(board, labelId);
    if (!current) {
      return;
    }

    const updated = window.prompt("Update label name", current.name);
    if (updated === null) {
      return;
    }

    const clean = updated.trim();
    if (!clean) {
      return;
    }

    const duplicate = board.labels.some((label) => label.id !== labelId && label.name.toLowerCase() === clean.toLowerCase());
    if (duplicate) {
      showLabelError("Label name already exists in this board.");
      return;
    }

    hideLabelError();
    renameBoardLabel(board, labelId, clean);
    renderWorkspace();
    return;
  }

  if (action === "delete-board-label") {
    deleteBoardLabel(board, labelId);
    renderWorkspace();
  }
});

boardLabelsEl.addEventListener("input", (event) => {
  const board = ensureActiveBoard();
  if (!board) {
    return;
  }

  const input = event.target;
  if (!(input instanceof HTMLInputElement)) {
    return;
  }

  if (input.dataset.action !== "recolor-board-label") {
    return;
  }

  const item = input.closest("[data-label-id]");
  if (!item) {
    return;
  }

  const labelId = Number(item.dataset.labelId);
  if (!Number.isFinite(labelId)) {
    return;
  }

  recolorBoardLabel(board, labelId, normalizeColor(input.value, labelId));
  renderWorkspace();
});

resetBoardBtn.addEventListener("click", () => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard || activeBoard.timers.length === 0) {
    return;
  }

  resetBoardTimers(activeBoard);
  refreshTimerVisuals(activeBoard);
});

deleteBoardBtn.addEventListener("click", () => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard) {
    return;
  }

  const ok = window.confirm(`Delete board \"${activeBoard.name}\" and all its timers?`);
  if (!ok) {
    return;
  }

  const index = state.boards.findIndex((board) => board.id === activeBoard.id);
  if (index === -1) {
    return;
  }

  state.boards.splice(index, 1);
  state.activeBoardId = state.boards[index]?.id || state.boards[index - 1]?.id || null;
  markStateDirty();
  renderWorkspace();
});

timersEl.addEventListener("dragstart", (event) => {
  const card = event.target.closest("[data-timer-id]");
  if (!card) {
    return;
  }

  // Prevent dragging when grabbing action buttons.
  if (event.target.closest(".timer-controls")) {
    event.preventDefault();
    return;
  }

  const timerId = Number(card.dataset.timerId);
  if (!Number.isFinite(timerId)) {
    return;
  }

  dragTimerId = timerId;
  card.classList.add("dragging");

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(timerId));
  }
});

timersEl.addEventListener("dragover", (event) => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard || dragTimerId === null) {
    return;
  }

  event.preventDefault();

  const targetCard = event.target.closest("[data-timer-id]");
  if (!targetCard) {
    clearDropMarkers();
    dropTargetId = null;
    return;
  }

  const targetId = Number(targetCard.dataset.timerId);
  if (!Number.isFinite(targetId) || targetId === dragTimerId) {
    clearDropMarkers();
    dropTargetId = null;
    return;
  }

  const rect = targetCard.getBoundingClientRect();
  const after = event.clientX > (rect.left + (rect.width / 2));

  clearDropMarkers();
  targetCard.classList.add(after ? "drop-after" : "drop-before");
  dropTargetId = targetId;
  dropPosition = after ? "after" : "before";
});

timersEl.addEventListener("drop", (event) => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard) {
    clearDragState();
    return;
  }

  event.preventDefault();

  const draggedId = dragTimerId ?? Number(event.dataTransfer?.getData("text/plain"));
  if (!Number.isFinite(draggedId)) {
    clearDragState();
    return;
  }

  let targetId = dropTargetId;
  let position = dropPosition;

  const targetCard = event.target.closest("[data-timer-id]");
  if (targetCard) {
    const parsed = Number(targetCard.dataset.timerId);
    if (Number.isFinite(parsed)) {
      targetId = parsed;
      const rect = targetCard.getBoundingClientRect();
      const after = event.clientX > (rect.left + (rect.width / 2));
      position = after ? "after" : "before";
    }
  } else if (activeBoard.timers.length > 0) {
    targetId = activeBoard.timers[activeBoard.timers.length - 1].id;
    position = "after";
  }

  if (targetId !== null && targetId !== draggedId) {
    const moved = moveTimerByDrop(activeBoard, draggedId, targetId, position);
    if (moved) {
      renderWorkspace();
      clearDragState();
      return;
    }
  }

  clearDragState();
});

timersEl.addEventListener("dragend", () => {
  clearDragState();
});

timersEl.addEventListener("click", (event) => {
  const activeBoard = ensureActiveBoard();
  if (!activeBoard) {
    return;
  }

  const card = event.target.closest("[data-timer-id]");
  if (!card) {
    return;
  }

  const timerId = Number(card.dataset.timerId);
  const timer = findTimer(activeBoard, timerId);
  if (!timer) {
    return;
  }

  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) {
    return;
  }

  const action = actionEl.dataset.action;
  if (!action) {
    return;
  }

  if (action === "toggle-running") {
    startPauseTimer(timer);
    refreshTimerVisuals(activeBoard);
    return;
  }

  if (action === "edit-timer") {
    openTimerComposer({ mode: "edit", timer });
    return;
  }

  if (action === "reset-timer") {
    resetTimer(timer);
    refreshTimerVisuals(activeBoard);
    return;
  }

  if (action === "delete-timer") {
    const index = activeBoard.timers.findIndex((entry) => entry.id === timer.id);
    if (index !== -1) {
      activeBoard.timers.splice(index, 1);
      if (editingTimerId === timer.id && !timerBackdropEl.hidden) {
        closeTimerComposer();
      }
      markStateDirty();
      renderWorkspace();
    }
    return;
  }

});

setInterval(() => {
  let activeBoardChanged = false;
  let anyTimerUpdated = false;
  const activeBoard = ensureActiveBoard();

  state.boards.forEach((board) => {
    board.timers.forEach((timer) => {
      if (!timer.running) {
        return;
      }

      timer.elapsedSeconds += 1;
      anyTimerUpdated = true;

      if (timer.mode === "countdown" && timer.seedSeconds - timer.elapsedSeconds <= 0) {
        timer.elapsedSeconds = timer.seedSeconds;
        timer.running = false;
        timer.done = true;
      }

      if (activeBoard && activeBoard.id === board.id) {
        activeBoardChanged = true;
      }
    });
  });

  if (activeBoard && activeBoardChanged) {
    refreshTimerVisuals(activeBoard);
  }

  if (anyTimerUpdated) {
    markStateDirty();
  }
}, 1000);

setInterval(() => {
  void saveStateNow();
}, 1500);

window.addEventListener("beforeunload", () => {
  void saveStateNow();
});

boardBackdropEl.hidden = true;
timerBackdropEl.hidden = true;
labelsBackdropEl.hidden = true;
hideBoardError();
hideTimerError();
hideLabelError();

const initialize = async () => {
  if (tauriInvoke) {
    try {
      const saved = await tauriInvoke("load_state");
      hydrateState(saved);
    } catch (error) {
      console.error("Failed to load saved state:", error);
    }
  }

  renderWorkspace();
};

void initialize();
