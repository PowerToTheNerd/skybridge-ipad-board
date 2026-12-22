/* Work out a matrix: type a matrix and Skybridge draws the working on Gemini's board
 * (row reduction, an inverse, a product, a determinant, eigenvectors, column and null space,
 * or what a 2x2 matrix does to the plane). "Check my own steps" goes the other way: you type
 * each step of your own row reduction and it says whether the step is right, and which row is
 * off if not, never what the row should be. The arithmetic is exact and needs no Gemini session
 * and no quota. On the PC the backend does it (draw_math); in the iPad app, which has no
 * backend, matrixwork.js does the same work on the device.
 * Exposes window.SkybridgeMatrixBox = { result, setOpen }.
 */
(() => {
  "use strict";

  const el = {
    toggle: document.getElementById("matrixBoxBtn"),
    form: document.getElementById("matrixBox"),
    kind: document.getElementById("matrixKind"),
    rows: document.getElementById("matrixRows"),
    rowsLabel: document.getElementById("matrixRowsLabel"),
    by: document.getElementById("matrixBy"),
    steps: document.getElementById("matrixSteps"),
    stepsLabel: document.getElementById("matrixStepsLabel"),
    after: document.getElementById("matrixAfter"),
    reveal: document.getElementById("matrixReveal"),
    draw: document.getElementById("matrixDrawBtn"),
    close: document.getElementById("matrixBoxClose"),
    help: document.getElementById("matrixBoxHelp"),
    error: document.getElementById("matrixBoxError"),
  };
  if (!el.toggle || !el.form || !el.kind) return;

  // The iPad app works a matrix out on the device; the PC page asks its backend.
  const onDevice = window.SkybridgeMatrixWork || null;
  // The iPad sheet has tall boxes: one row per line there, the way its Matrix checker is typed.
  const byLine = el.rows?.tagName === "TEXTAREA";
  const typed = (text) => (byLine ? text.replace(/; /g, "\n").replace(/, /g, " ") : text);
  const WRITING = `Worked out on this ${onDevice ? "iPad" : "PC"}, so it uses no Gemini quota. ${byLine ? "One row per line, spaces between entries." : "Commas between entries, semicolons between rows."}`;
  // Help text: plain strings, with anything the user would type as { code }.
  const KINDS = {
    row_steps: {
      name: "Row reduce",
      label: "Matrix",
      placeholder: "2, 1; 1, 3",
      help: [
        `${WRITING} For an augmented matrix add a bar${byLine ? " in each row" : ""}: `, { code: byLine ? "2 1 | 5" : "2, 1 | 5; 1, 3 | 10" },
        ". Row operations look like ", { code: "R2 - 3R1" }, ", ", { code: "swap R1 R2" }, " or ", { code: "R2 / 2" },
        ", with semicolons between them. Leave them empty to reduce the matrix all the way.",
      ],
    },
    check: {
      name: "Check my own steps",
      label: "Matrix before your step",
      placeholder: "1, 2; 3, 4",
      button: "Check step",
      help: [
        `Checked on this ${onDevice ? "iPad" : "PC"}, with no Gemini quota. Do one step of your row reduction on paper, then type the operation, like `,
        { code: "R2 - 3R1" }, ", and the matrix you got. You are told whether the step is right and which row is off, never what it should be. ",
        "A step that is right is added to the board and becomes the matrix before your next one.",
      ],
    },
    inverse: {
      name: "Inverse",
      label: "Matrix",
      placeholder: "2, 1; 1, 1",
      help: [`${WRITING} The matrix is reduced next to the identity, so you see each step of [A | I].`],
    },
    product: {
      name: "Multiply",
      label: "First matrix",
      placeholder: "1, 2; 3, 4",
      help: [`${WRITING} Every entry is worked out as a row times a column, and the answer comes last.`],
    },
    determinant: {
      name: "Determinant",
      label: "Square matrix",
      placeholder: "2, 1; 0, 3",
      help: [`${WRITING} A 2×2 determinant is drawn as the area the unit square is sent to; a 3×3 one is expanded along its first row.`],
    },
    eigen: {
      name: "Eigenvectors (2×2)",
      label: "2×2 matrix",
      placeholder: "2, 1; 1, 2",
      help: [`${WRITING} Shows the eigenvalues and draws the lines the matrix keeps in place.`],
    },
    spaces: {
      name: "Column and null space",
      label: "Matrix",
      placeholder: "1, 2; 2, 4",
      help: [`${WRITING} Reduces the matrix, then reads off its rank, a basis for the column space and one for the null space.`],
    },
    transform: {
      name: "2×2 picture",
      label: "2×2 matrix",
      placeholder: "2, 1; 0, 1",
      help: [`${WRITING} Shows where the matrix sends the unit square and the grid.`],
    },
  };
  const FIELDS = { rows: el.rows, by: el.by, steps: el.steps, ...(el.after ? { after: el.after } : {}) };
  const STORE = "skybridge.matrixBox";
  let kind = "row_steps";
  let waiting = null;
  // Checking your own steps: the matrix the last right step ended on, and the number of the next step.
  let chain = { from: "", next: 1 };
  let asked = 1;

  // The field the mistake is in gets the mark and the cursor, not always the first one.
  function showError(text, field) {
    el.error.hidden = !text;
    el.error.textContent = text || "";
    el.error.dataset.state = "error";
    const at = text ? FIELDS[field] || el.rows : null;
    for (const input of Object.values(FIELDS)) input.setAttribute("aria-invalid", String(input === at));
    if (at && !at.closest("[hidden]")) at.focus();
  }

  // Good news in the same place a mistake would show: a step of yours that checks out.
  function showRight(text) {
    showError("");
    el.error.hidden = false;
    el.error.textContent = text;
    el.error.dataset.state = "correct";
  }

  function setBusy(busy) {
    el.draw.disabled = busy;
    el.draw.textContent = busy ? "Working…" : KINDS[kind].button || "Draw it";
    clearTimeout(waiting);
    waiting = busy
      ? setTimeout(() => {
          setBusy(false);
          showError("Skybridge didn't answer. Check that it is still running, then try again.");
        }, 8000)
      : null;
  }

  function setKind(next) {
    kind = KINDS[next] ? next : "row_steps";
    el.kind.value = kind;
    for (const field of el.form.querySelectorAll("[data-matrix-for]")) {
      field.hidden = !field.dataset.matrixFor.split(" ").includes(kind);
    }
    el.rowsLabel.textContent = KINDS[kind].label;
    el.rows.placeholder = typed(KINDS[kind].placeholder);
    el.draw.textContent = KINDS[kind].button || "Draw it";
    if (el.stepsLabel) el.stepsLabel.textContent = kind === "check" ? "Row operation you did" : "Your row operations (optional)";
    el.steps.placeholder = kind === "check" ? "R2 - 3R1" : "R2 - 3R1; swap R1 R2";
    el.help.replaceChildren(...KINDS[kind].help.map((part) => {
      if (typeof part === "string") return part;
      const code = document.createElement("code");
      code.textContent = part.code;
      return code;
    }));
    showError("");
  }

  function setOpen(open) {
    el.form.hidden = !open;
    el.toggle.setAttribute("aria-expanded", String(open));
    if (open) el.rows.focus();
    el.form.dispatchEvent(new CustomEvent("skybridge:matrix-box", { detail: { open } }));
  }

  function remember() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        kind, rows: el.rows.value, by: el.by.value, steps: el.steps.value, reveal: el.reveal.checked,
      }));
    } catch {}
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "{}");
      el.rows.value = String(saved.rows || "");
      el.by.value = String(saved.by || "");
      el.steps.value = String(saved.steps || "");
      el.reveal.checked = saved.reveal !== false;
      setKind(saved.kind);
    } catch {
      setKind("row_steps");
    }
  }

  function result(packet) {
    setBusy(false);
    if (packet?.ok && packet.verdict === "correct") {
      // The matrix that was just checked is where the next step starts.
      el.rows.value = el.after.value.trim();
      el.after.value = "";
      el.steps.value = "";
      chain = { from: el.rows.value, next: asked + 1 };
      remember();
      showRight(String(packet.text || "That step is right."));
      if (!packet.done) el.steps.focus();
      return;
    }
    if (packet?.ok && packet.verdict) {
      showError(String(packet.text || "That step isn't right."), packet.field || "after");
      return;
    }
    if (packet?.ok) {
      showError("");
      return;
    }
    const reason = String(packet?.error || "that couldn't be worked out");
    showError(`${reason.charAt(0).toUpperCase()}${reason.slice(1)}${/[.!?]$/.test(reason) ? "" : "."}`, packet?.field);
  }

  el.kind.replaceChildren(...Object.entries(KINDS).map(([value, item]) => Object.assign(document.createElement("option"), { value, textContent: item.name })));
  el.kind.addEventListener("change", () => setKind(el.kind.value));
  el.toggle.addEventListener("click", () => setOpen(el.form.hidden));
  el.close?.addEventListener("click", () => setOpen(false));
  el.form.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setOpen(false);
    el.toggle.focus();
  });
  el.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (el.draw.disabled) return;
    if (!el.rows.value.trim()) {
      showError(byLine ? "Type a matrix first, one row per line." : `Type a matrix first, like ${KINDS[kind].placeholder}.`, "rows");
      return;
    }
    remember();
    showError("");
    const payload = { type: "draw_math", kind, rows: el.rows.value };
    if (kind === "product") payload.by = el.by.value;
    if (kind === "row_steps" || kind === "check") payload.steps = el.steps.value;
    if (kind === "check") {
      // A matrix typed over the one the last step ended on starts a new reduction at step 1.
      asked = el.rows.value.trim() === chain.from ? chain.next : 1;
      payload.after = el.after.value;
      payload.number = asked;
    }
    if (!el.reveal.closest("[hidden]")) payload.reveal = el.reveal.checked;
    if (onDevice) {
      let checked = null;
      let step = null;
      try {
        if (kind === "check") ({ step = null, ...checked } = onDevice.checkStep(payload));
        else step = onDevice.localStep(payload);
      } catch (error) {
        result({ ok: false, error: error.message, field: error.field });
        return;
      }
      if (step) {
        const packet = { type: "whiteboard", ...step };
        // The iPad page (pad.js) brings Gemini's board into view and remembers the step, then it is drawn.
        // While you check your own steps the sheet stays open for the next one.
        document.dispatchEvent(new CustomEvent("skybridge:matrix-step", { detail: { packet, keepOpen: kind === "check" } }));
        window.SkybridgeWhiteboard.draw(packet);
      }
      result({ ok: true, ...(checked || {}) });
      return;
    }
    if (typeof sendControl !== "function" || !sendControl(payload)) {
      showError("Skybridge isn't connected, so nothing can be worked out yet. Start Skybridge, then try again.");
      return;
    }
    setBusy(true);
  });

  restore();
  window.SkybridgeMatrixBox = { result, setOpen };
})();
