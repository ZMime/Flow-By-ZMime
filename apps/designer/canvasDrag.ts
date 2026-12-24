import type { Block } from "../../packages/engine";

// Only a drag started by a selected layer in this frame can reorder its siblings.
export function canvasDrag(
  frame: Document,
  blocks: Block[],
  selected: string,
  locked: Set<string>,
  move: (target: string) => void,
) {
  const source = blocks.find((b) => b.id === selected);
  const node = frame.getElementById("b" + selected);
  if (!source || !node || locked.has(selected)) return;
  const siblings = blocks.filter((b) => b.parent === source.parent);
  if (siblings.length < 2) return;
  let start: PointerEvent | undefined;
  let moving = false;
  let marker: HTMLElement | null = null;
  const clear = () => {
    marker?.removeAttribute("data-flow-drop");
    marker = null;
  };
  const style = frame.createElement("style");
  style.textContent =
    "[data-flow-drop=before]{box-shadow:inset 0 4px #6545ea!important}[data-flow-drop=after]{box-shadow:inset 0 -4px #6545ea!important}";
  frame.head.appendChild(style);
  node.dataset.flowMovable = "true";
  node.addEventListener("dragstart", (e) => e.preventDefault());
  node.addEventListener("pointerdown", (event) => {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType === "touch" ||
      (event.target as HTMLElement).closest('[id^="b"]') !== node ||
      (event.target as HTMLElement).isContentEditable
    )
      return;
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    start = event;
  });
  function destination(event: PointerEvent) {
    if (!moving || locked.has(selected)) return;
    let el = frame.elementFromPoint(
      event.clientX,
      event.clientY,
    ) as HTMLElement | null;
    while (el) {
      const block = siblings.find((b) => "b" + b.id === el?.id);
      if (block)
        return block !== source && !locked.has(block.id)
          ? { el, block }
          : undefined;
      el = el.parentElement;
    }
  }
  const cancel = () => {
    clear();
    if (start && node.hasPointerCapture(start.pointerId))
      node.releasePointerCapture(start.pointerId);
    start = undefined;
    moving = false;
  };
  frame.addEventListener("pointermove", (event) => {
    if (!start || event.pointerId !== start.pointerId) return;
    if (!(event.buttons & 1)) {
      cancel();
      return;
    }
    if (!moving) {
      if (
        Math.hypot(
          event.clientX - start.clientX,
          event.clientY - start.clientY,
        ) < 6
      )
        return;
      moving = true;
    }
    frame.getSelection()?.removeAllRanges();
    const target = destination(event);
    clear();
    if (!target) return;
    marker = target.el;
    marker.dataset.flowDrop =
      siblings.indexOf(source) < siblings.indexOf(target.block)
        ? "after"
        : "before";
  });
  frame.addEventListener("pointercancel", cancel);
  frame.defaultView?.addEventListener("blur", cancel);
  frame.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cancel();
  });
  frame.addEventListener("pointerup", (event) => {
    if (event.pointerId !== start?.pointerId) return;
    const target = destination(event);
    cancel();
    if (target) move(target.block.id);
  });
}
