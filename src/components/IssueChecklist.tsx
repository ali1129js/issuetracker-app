import { useEffect, useId, useRef } from "react";
import { MAX_CHECKLIST_ITEMS } from "../lib/types";
import type { ChecklistItem } from "../lib/types";

export function ChecklistEditor({
  items,
  onChange,
}: {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
}) {
  const uid = useId();
  const container = useRef<HTMLFieldSetElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusId = useRef<string | null>(null);

  useEffect(() => {
    const id = focusId.current;
    if (id === null) return;
    focusId.current = null;
    const input = Array.from(
      container.current?.querySelectorAll<HTMLInputElement>("input") ?? [],
    ).find((element) => element.dataset.checklistId === id);
    (input ?? addButton.current)?.focus();
  }, [items]);

  function add() {
    if (items.length >= MAX_CHECKLIST_ITEMS) return;
    const id = crypto.randomUUID();
    focusId.current = id;
    onChange([...items, { id, text: "", done: false }]);
  }

  function remove(id: string) {
    const index = items.findIndex((item) => item.id === id);
    const next = items.filter((item) => item.id !== id);
    const target = next[index] ?? next[index - 1];
    if (target) focusId.current = target.id;
    else addButton.current?.focus();
    onChange(next);
  }

  function move(index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const a = next[index];
    const b = next[target];
    if (!a || !b) return;
    next[index] = b;
    next[target] = a;
    onChange(next);
  }

  return (
    <fieldset className="field checklist-editor" ref={container}>
      <legend>Checklist</legend>
      {items.length > 0 && (
        <ol className="checklist-edit-list">
          {items.map((item, index) => {
            const n = String(index + 1);
            return (
              <li key={item.id}>
                <label htmlFor={uid + "-" + item.id}>Checklist item {n}</label>
                <div className="checklist-edit-row">
                  <input
                    id={uid + "-" + item.id}
                    data-checklist-id={item.id}
                    value={item.text}
                    onChange={(event) =>
                      onChange(
                        items.map((entry) =>
                          entry.id === item.id ? { ...entry, text: event.target.value } : entry,
                        ),
                      )
                    }
                  />
                  <div className="checklist-edit-actions">
                    <button
                      type="button"
                      className="button button-small"
                      disabled={index === 0}
                      aria-label={"Move checklist item " + n + " up"}
                      onClick={() => move(index, -1)}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      className="button button-small"
                      disabled={index === items.length - 1}
                      aria-label={"Move checklist item " + n + " down"}
                      onClick={() => move(index, 1)}
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      className="button button-small button-danger-ghost"
                      aria-label={"Remove checklist item " + n}
                      onClick={() => remove(item.id)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div>
        <button
          ref={addButton}
          type="button"
          className="button button-small"
          disabled={items.length >= MAX_CHECKLIST_ITEMS}
          onClick={add}
        >
          Add checklist item
        </button>
        {items.length >= MAX_CHECKLIST_ITEMS && (
          <span> An issue can have up to {MAX_CHECKLIST_ITEMS} checklist items.</span>
        )}
      </div>
    </fieldset>
  );
}

export function ChecklistView({
  items,
  onToggle,
}: {
  items: ChecklistItem[];
  onToggle?: (itemId: string) => void;
}) {
  if (items.length === 0) return null;
  const done = items.filter((item) => item.done).length;
  return (
    <div className="issue-checklist">
      <details className="checklist-screen">
        <summary>
          <span>Checklist: </span>
          <span>
            {done} of {items.length} done
          </span>
        </summary>
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <label>
                <input
                  type="checkbox"
                  checked={item.done}
                  disabled={!onToggle}
                  onChange={() => onToggle?.(item.id)}
                />
                <span className={item.done ? "checklist-done" : undefined}>{item.text}</span>
              </label>
            </li>
          ))}
        </ul>
      </details>
      <div className="checklist-print">
        <p>
          Checklist: {done} of {items.length} done
        </p>
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              {item.text}: {item.done ? "Done" : "Not done"}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
