import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { GripVertical, Check, X } from "lucide-react";

export interface OrderItem { id: number; value: string }

export function moveOrder<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

type Drag = {
  id: number; pointer: number; startX: number; startY: number;
  offsetX: number; offsetY: number; width: number; height: number;
  original: OrderItem[]; moving: boolean;
};

function fitsHorizontal(values: string[], width: number) {
  const longest = Math.max(0, ...values.map(value => value.length));
  return values.length >= 2 && values.length <= 8 && longest <= 10 &&
    width >= values.length * Math.max(76, longest * 10 + 16);
}

function useMeasuredWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function position(index: number, horizontal: boolean): CSSProperties {
  return { gridColumn: horizontal ? index + 1 : 1, gridRow: horizontal ? 1 : index + 1 };
}

export function OrderSorter({ items, onChange }: { items: OrderItem[]; onChange: (items: OrderItem[]) => void }) {
  const { ref, width } = useMeasuredWidth();
  const grid = useRef<HTMLDivElement>(null);
  const order = useRef(items);
  order.current = items;
  const drag = useRef<Drag | null>(null);
  const before = useRef<Map<number, DOMRect> | null>(null);
  const scrollFrame = useRef<number | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const settle = useRef<{ id: number; rect: DOMRect } | null>(null);
  useLayoutEffect(() => () => {
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
  }, []);
  const [floating, setFloating] = useState<{id: number; x: number; y: number; width: number; height: number} | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const horizontal = fitsHorizontal(items.map(item => item.value), width);
  const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function snapshot() {
    before.current = new Map(Array.from(grid.current?.querySelectorAll<HTMLElement>("[data-order-id]") ?? [])
      .map(node => [Number(node.dataset.orderId), node.getBoundingClientRect()]));
  }

  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous || reduce()) return;
    grid.current?.querySelectorAll<HTMLElement>("[data-order-id]").forEach(node => {
      const id = Number(node.dataset.orderId);
      const old = previous.get(id);
      if (!old || drag.current?.id === id) return;
      node.getAnimations().forEach(animation => animation.cancel());
      const rect = node.getBoundingClientRect();
      const dx = old.left - rect.left, dy = old.top - rect.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) node.animate(
        [{ transform: `translate(${dx}px,${dy}px)` }, { transform: "translate(0,0)" }],
        { duration: 230, easing: "cubic-bezier(.22,1,.36,1)" }
      );
    });
  }, [items]);

  function move(id: number, to: number) {
    const current = order.current;
    const from = current.findIndex(item => item.id === id);
    const next = moveOrder(current, from, to);
    if (next === current) return;
    snapshot();
    order.current = next;
    onChange(next);
    setAnnouncement(`${current[from].value}: Position ${to + 1} von ${current.length}`);
  }

  function pointerDown(event: PointerEvent<HTMLButtonElement>, id: number) {
    if (!event.isPrimary || event.button !== 0 || drag.current || !grid.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = { id, pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top,
      width: rect.width, height: rect.height, original: order.current, moving: false };
    grid.current.setPointerCapture(event.pointerId);
  }

  function updateDrag(clientX: number, clientY: number) {
    const d = drag.current, node = grid.current;
    if (!d || !node) return;
    const bounds = node.getBoundingClientRect();
    const scaleX = bounds.width / node.offsetWidth || 1;
    const scaleY = bounds.height / node.offsetHeight || 1;
    const left = clientX - d.offsetX;
    const top = clientY - d.offsetY;
    setFloating({ id: d.id, x: (left - bounds.left) / scaleX, y: (top - bounds.top) / scaleY,
      width: d.width / scaleX, height: d.height / scaleY });
    // Compare the dragged card center against stable numbered slots, not
    // animated card rectangles. This prevents oscillating targets.
    const center = horizontal ? left + d.width / 2 : top + d.height / 2;
    let target = 0, best = Infinity;
    node.querySelectorAll<HTMLElement>("[data-order-slot]").forEach(slot => {
      const rect = slot.getBoundingClientRect();
      const middle = horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
      const distance = Math.abs(center - middle);
      if (distance < best) { best = distance; target = Number(slot.dataset.orderSlot); }
    });
    move(d.id, target);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    if (!d.moving && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 6) return;
    pointer.current = { x: event.clientX, y: event.clientY };
    if (!d.moving) {
      d.moving = true;
      setPicked(null);
      const region = grid.current?.closest<HTMLElement>(".question-dialog-body");
      if (region && !horizontal) {
        const scroll = () => {
          if (!drag.current?.moving) { scrollFrame.current = null; return; }
          const rect = region.getBoundingClientRect();
          const y = pointer.current.y;
          const speed = y < rect.top + 44 ? -Math.min(14, (rect.top + 44 - y) / 3)
            : y > rect.bottom - 44 ? Math.min(14, (y - rect.bottom + 44) / 3) : 0;
          const old = region.scrollTop;
          if (speed) region.scrollTop += speed;
          if (region.scrollTop !== old) updateDrag(pointer.current.x, y);
          scrollFrame.current = requestAnimationFrame(scroll);
        };
        scrollFrame.current = requestAnimationFrame(scroll);
      }
    }
    updateDrag(event.clientX, event.clientY);
  }

  useLayoutEffect(() => {
    if (floating || !settle.current) return;
    const { id, rect } = settle.current;
    settle.current = null;
    const card = grid.current?.querySelector<HTMLElement>(`[data-order-id="${id}"]`);
    if (!card || reduce()) return;
    card.getAnimations().forEach(animation => animation.cancel());
    const end = card.getBoundingClientRect();
    card.animate([
      { transform: `translate(${rect.left - end.left}px,${rect.top - end.top}px)` },
      { transform: "translate(0,0)" }
    ], { duration: 230, easing: "cubic-bezier(.22,1,.36,1)" });
  }, [floating]);

  function choose(id: number) {
    if (picked === id) { setPicked(null); return; }
    if (picked !== null) {
      move(picked, order.current.findIndex(item => item.id === id));
      setPicked(null);
    } else {
      setPicked(id);
      setAnnouncement("Element ausgewählt. Wähle eine andere Position oder nutze die Pfeiltasten.");
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancel = false) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    if (scrollFrame.current !== null) {
      cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    }
    if (d.moving && !cancel) {
      const ghost = grid.current?.querySelector(".quiz-order-floating");
      if (ghost) settle.current = { id: d.id, rect: ghost.getBoundingClientRect() };
    }
    if (cancel && d.moving) {
      snapshot(); order.current = d.original; onChange(d.original);
      setAnnouncement("Verschieben abgebrochen.");
    } else if (!d.moving && !cancel) choose(d.id);
    setFloating(null);
    if (grid.current?.hasPointerCapture(d.pointer)) grid.current.releasePointerCapture(d.pointer);
  }

  return (
    <div ref={ref} className="quiz-order-sorter">
      <p className="quiz-order-instruction">Ziehen oder zwei Elemente antippen, um die Reihenfolge zu ändern.</p>
      <span className="sr-only" role="status">{announcement}</span>
      <div ref={grid} className="quiz-order-grid" data-horizontal={horizontal || undefined}
        style={{ "--order-count": items.length } as CSSProperties}
        onPointerMove={pointerMove} onPointerUp={event => finish(event)}
        onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}>
        {items.map((_, index) => (
          <div key={index} data-order-slot={index} className="quiz-order-slot" style={position(index, horizontal)}
            data-target={floating && items[index]?.id === floating.id ? true : undefined} aria-hidden="true">
            <span>{String(index + 1).padStart(2, "0")}</span>
            <div className="quiz-order-slot-outline" />
          </div>
        ))}
        {items.map((item, index) => (
          <button key={item.id} type="button" className="quiz-order-card" data-order-id={item.id}
            data-dragged={floating?.id === item.id || undefined} aria-pressed={picked === item.id}
            aria-label={`${item.value}, Position ${index + 1} von ${items.length}. Mit Pfeiltasten verschieben.`}
            style={position(index, horizontal)}
            onPointerDown={event => pointerDown(event, item.id)}
            onClick={event => { if (event.detail === 0) choose(item.id); }}
            onKeyDown={event => {
              const delta = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : 0;
              if (delta || event.key === "Home" || event.key === "End") {
                event.preventDefault(); move(item.id, Math.max(0, Math.min(items.length - 1, event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : index + delta)));
              } else if (event.key === "Escape" && picked !== null) { event.preventDefault(); event.stopPropagation(); setPicked(null); }
            }}>
            <GripVertical aria-hidden="true" className="quiz-order-grip" />
            <span>{item.value}</span>
          </button>
        ))}
        {floating && <div className="quiz-order-card quiz-order-floating" aria-hidden="true" style={{
          left: floating.x, top: floating.y, width: floating.width, height: floating.height }}>
          <GripVertical className="quiz-order-grip" /><span>{items.find(item => item.id === floating.id)?.value}</span>
        </div>}
      </div>
    </div>
  );
}

export function OrderSolution({ items, correct, review }: { items: OrderItem[]; correct: string[]; review: boolean }) {
  const { ref, width } = useMeasuredWidth();
  const horizontal = fitsHorizontal(correct, width);
  const matches = items.filter((item, index) => item.value === correct[index]).length;
  const showAttempt = !review && items.length === correct.length;
  const render = (values: string[], attempt: boolean) => (
    <div className="quiz-order-result-grid" data-horizontal={horizontal || undefined} style={{ "--order-count": values.length } as CSSProperties}>
      {values.map((value, index) => {
        const good = !attempt || value === correct[index];
        return <div key={index} className="quiz-order-result-cell" data-correct={good}>
          <span className="quiz-order-result-number">{String(index + 1).padStart(2, "0")}</span>
          <span className="quiz-order-result-value">{value}</span>
          {attempt && (good ? <Check aria-label="Richtig" /> : <X aria-label="Falsch" />)}
        </div>;
      })}
    </div>
  );
  return <div ref={ref} className="quiz-order-solution">
    {showAttempt && <>
      <p className="quiz-order-result-heading">{matches === correct.length ? "Reihenfolge stimmt!" : `Deine Reihenfolge · ${matches} von ${correct.length} richtig`}</p>
      {render(items.map(item => item.value), true)}
    </>}
    {(!showAttempt || matches !== correct.length) && <>
      <p className="quiz-order-result-heading">Richtige Reihenfolge</p>
      {render(correct, false)}
    </>}
  </div>;
}
