import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api";
import { NEEDS_VALUE, removeWidget, saveWidget } from "./commands";
import { Icon } from "./icons";
import { Key } from "./Key";
import { useNight } from "./store";
import type { CatalogCommand, CatalogField, WidgetBlock } from "./types";
import { Block } from "./WidgetView";

const LIMIT = 8;
const COLORS: [string, string][] = [["text", "Vit"], ["amber", "Bärnsten"], ["red", "Röd"], ["lime", "Grön"], ["cyan", "Is"], ["magenta", "Rosa"]];
const SHAPES: [string, string][] = [["value", "Siffra"], ["gauge", "Stapel"], ["graph", "Graf"]];
const COMMANDS = "Styrning";

let made = 0;
const newId = () => { made += 1; return `b${Date.now().toString(36)}${made}`; };

function nextOf(list: [string, string][], current: string | undefined): string {
  const at = list.findIndex(([id]) => id === current);
  return list[(at + 1) % list.length][0];
}

export function Builder() {
  const setDialog = useNight((s) => s.setDialog);
  const saved = useNight((s) => s.widgets);
  const [fields, setFields] = useState<CatalogField[]>([]);
  const [commands, setCommands] = useState<CatalogCommand[]>([]);
  const [group, setGroup] = useState("Klimat");
  const [name, setName] = useState("Kupé");
  const [held, setHeld] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<WidgetBlock[]>([{ id: "b1", type: "value", field: "insideTempC", label: "Innetemperatur", decimals: 1, color: "amber" }]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { delay: 180, tolerance: 8 } }));
  useEffect(() => {
    void api<{ fields: CatalogField[]; commands: CatalogCommand[] }>("/api/catalog").then((data) => {
      setFields(data.fields);
      setCommands(data.commands);
    });
  }, []);
  const names = useMemo(() => new Map(fields.map((item) => [item.id, item])), [fields]);
  const groups = useMemo(() => [...new Set(fields.map((item) => item.group)), COMMANDS], [fields]);
  const parts = group === COMMANDS
    ? commands.filter((item) => !NEEDS_VALUE.has(item.id)).map((item) => ({ id: `command:${item.id}`, name: item.name }))
    : fields.filter((item) => item.group === group).map((item) => ({ id: `field:${item.id}`, name: item.name }));
  const labelOf = (key: string) => {
    const id = key.slice(key.indexOf(":") + 1);
    return names.get(id)?.name ?? commands.find((item) => item.id === id)?.name ?? id;
  };
  const full = blocks.length >= LIMIT;

  const add = (key: string) => {
    const id = key.slice(key.indexOf(":") + 1);
    const label = labelOf(key);
    setBlocks((current) => {
      if (current.length >= LIMIT) return current;
      if (key.startsWith("command:")) return [...current, { id: newId(), type: "button", command: id, label }];
      const info = names.get(id);
      const fine = info?.unit === "°C" || info?.unit === "bar";
      return [...current, { id: newId(), type: "value", field: id, label, decimals: fine ? 1 : 0, color: "text" }];
    });
  };
  const change = (id: string, patch: Partial<WidgetBlock>) => setBlocks((current) => current.map((block) => (block.id === id ? { ...block, ...patch } : block)));

  return (
    <div className="builder" role="dialog" aria-label="Bygg widget">
      <DndContext
        sensors={sensors}
        onDragStart={(event) => setHeld(String(event.active.id))}
        onDragCancel={() => setHeld(null)}
        onDragEnd={(event) => {
          setHeld(null);
          if (event.over?.id === "canvas") add(String(event.active.id));
        }}
      >
        <aside>
          <header><h2>Dra in det du vill se eller styra</h2><p className="dim">Du kan också trycka på en del för att lägga till den.</p></header>
          <nav className="tabs">{groups.map((item) => <Key key={item} on={item === group} onPress={() => setGroup(item)}>{item}</Key>)}</nav>
          <div className="parts" key={group}>{parts.map((item) => <Part key={item.id} id={item.id} label={item.name} full={full} onAdd={() => add(item.id)} />)}</div>
        </aside>
        <section>
          <header>
            <input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} aria-label="Widgetens namn" />
            <Key label="Stäng" onPress={() => setDialog(null)}><Icon name="close" /></Key>
          </header>
          <Canvas held={held !== null}>
            {blocks.length === 0 && <p className="dim hint">Släpp den första delen här.</p>}
            {blocks.map((block) => (
              <div className="made" key={block.id}>
                <Block block={block} names={names} />
                <div className="tools">
                  {!block.command && <button onClick={() => change(block.id, { type: nextOf(SHAPES, block.type) })} aria-label="Byt form">{SHAPES.find(([id]) => id === block.type)?.[1] ?? "Siffra"}</button>}
                  {!block.command && <button className="swatch" data-color={block.color} onClick={() => change(block.id, { color: nextOf(COLORS, block.color) })} aria-label={`Byt färg, nu ${COLORS.find(([id]) => id === block.color)?.[1] ?? "Vit"}`}><i /></button>}
                  <button onClick={() => setBlocks((current) => current.filter((item) => item.id !== block.id))} aria-label="Ta bort delen"><Icon name="close" /></button>
                </div>
              </div>
            ))}
          </Canvas>
          <footer>
            <p className="dim">{blocks.length} av {LIMIT} delar</p>
            <Key className="save" disabled={blocks.length === 0 || !name.trim()} onPress={() => { void saveWidget(name.trim(), blocks).then((ok) => { if (ok) { setDialog(null); useNight.getState().setView("Översikt"); } }); }}>Spara widget</Key>
          </footer>
          {saved.length > 0 && <div className="saved"><h2>Sparade widgets</h2><div className="row">{saved.map((doc) => <Key key={doc.id} arm label={`Ta bort ${doc.name}`} onPress={() => void removeWidget(doc.id, doc.name)}>Ta bort {doc.name}</Key>)}</div></div>}
        </section>
        <DragOverlay dropAnimation={null}>{held ? <div className="part lifted">{labelOf(held)}</div> : null}</DragOverlay>
      </DndContext>
    </div>
  );
}

function Part({ id, label, full, onAdd }: { id: string; label: string; full: boolean; onAdd: () => void }) {
  const drag = useDraggable({ id, disabled: full });
  return <button ref={drag.setNodeRef} className="part" data-held={drag.isDragging || undefined} {...drag.attributes} {...drag.listeners} disabled={full} onClick={onAdd}>{label}</button>;
}

function Canvas({ children, held }: { children: ReactNode; held: boolean }) {
  const drop = useDroppable({ id: "canvas" });
  return <div ref={drop.setNodeRef} className="drop" data-held={held || undefined} data-over={drop.isOver || undefined}>{children}</div>;
}
