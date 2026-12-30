/* Shared controls in Lumen's style, loaded before pad.js.
 *
 * scrub(input): turns a range input and its label into one wide field you drag from anywhere. Safari on
 * the iPad only moves a slider when the drag starts on its small knob, so the field takes the drag itself.
 * menu(anchor, items): a small menu beside a button; items are { label, icon, danger, checked, disabled, run }.
 */
(() => {
  "use strict";

  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  function scrub(input) {
    if (!input || input.closest(".scrub")) return;
    const field = document.createElement("span");
    field.className = "scrub";
    const head = input.previousElementSibling?.classList.contains("setting-head") ? input.previousElementSibling : null;
    input.replaceWith(field);
    if (head) field.append(head);
    field.append(input);
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const step = Number(input.step) || 1;
    const fill = () => field.style.setProperty("--fill", String(Math.min(1, Math.max(0, (Number(native.get.call(input)) - min) / (max - min)))));
    // Values set from code (a saved setting, another pen) move the fill too.
    Object.defineProperty(input, "value", {
      configurable: true,
      get() { return native.get.call(input); },
      set(value) { native.set.call(input, value); fill(); },
    });
    input.addEventListener("input", fill);

    let drag = null;
    const set = (clientX) => {
      const share = Math.min(1, Math.max(0, (clientX - drag.box.left) / drag.box.width));
      const value = Number((min + Math.round((share * (max - min)) / step) * step).toFixed(4));
      if (value === Number(input.value)) return;
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    field.addEventListener("pointerdown", (event) => {
      if (event.button || input.disabled) return;
      drag = { id: event.pointerId, x: event.clientX, on: false, box: field.getBoundingClientRect() };
    });
    field.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (!drag.on) {
        if (Math.abs(event.clientX - drag.x) < 4) return; // up and down still scrolls the panel
        drag.on = true;
        try { field.setPointerCapture(event.pointerId); } catch { /* fine without capture */ }
      }
      set(event.clientX);
    });
    const end = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      if (event.type === "pointerup") {
        set(event.clientX);
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      drag = null;
    };
    field.addEventListener("pointerup", end);
    field.addEventListener("pointercancel", end);
    fill();
  }

  let closeMenu = null;
  function menu(anchor, items, label = "Options") {
    if (closeMenu) {
      const same = closeMenu.anchor === anchor;
      closeMenu();
      if (same) return;
    }
    const box = document.createElement("div");
    box.className = "pop-menu";
    box.setAttribute("role", "menu");
    box.setAttribute("aria-label", label);
    for (const item of items) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = `pop-item${item.danger ? " danger" : ""}`;
      row.setAttribute("role", item.checked === undefined ? "menuitem" : "menuitemradio");
      if (item.checked !== undefined) row.setAttribute("aria-checked", String(item.checked));
      row.disabled = Boolean(item.disabled);
      const text = document.createElement("span");
      text.textContent = item.label;
      row.append(text);
      if (item.icon) row.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 20 20" aria-hidden="true">${item.icon}</svg>`);
      row.addEventListener("click", () => { close(true); item.run(); });
      box.append(row);
    }
    document.body.append(box);
    const at = anchor.getBoundingClientRect();
    const size = box.getBoundingClientRect();
    const below = at.bottom + 6 + size.height <= window.innerHeight - 10;
    box.style.top = `${Math.max(10, below ? at.bottom + 6 : at.top - 6 - size.height)}px`;
    box.style.left = `${Math.min(window.innerWidth - size.width - 10, Math.max(10, at.right - size.width))}px`;
    anchor.setAttribute("aria-expanded", "true");

    const onDown = (event) => { if (!box.contains(event.target) && !anchor.contains(event.target)) close(); };
    const onScroll = (event) => { if (!box.contains(event.target)) close(); };
    const onKey = (event) => {
      if (event.key === "Escape") { event.stopPropagation(); close(true); return; }
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const rows = [...box.querySelectorAll("button:not(:disabled)")];
      rows[(rows.indexOf(document.activeElement) + step + rows.length) % rows.length]?.focus();
    };
    function close(refocus) {
      if (closeMenu !== close) return;
      closeMenu = null;
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKey, true);
      box.remove();
      anchor.setAttribute("aria-expanded", "false");
      if (refocus) anchor.focus?.({ preventScroll: true });
    }
    close.anchor = anchor;
    closeMenu = close;
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKey, true);
    box.querySelector('[aria-checked="true"], button:not(:disabled)')?.focus({ preventScroll: true });
  }

  document.querySelectorAll('input[type="range"]').forEach(scrub);
  window.SkybridgeControls = { scrub, menu, closeMenu: () => closeMenu?.() };
})();
