export type Field = { value: number | string | boolean | null; at: string | null };
export type State = {
  v: number;
  seq: number;
  serverTime: string;
  source: string;
  connectivity: "online" | "asleep" | "offline";
  mode: "drive" | "park";
  scenario: string;
  notice?: string;
  fields: Record<string, Field>;
};
export type CatalogField = { id: string; name: string; type: string; unit: string; group: string };
export type CatalogCommand = { id: string; name: string; class: "A" | "B" | "C"; params: Record<string, unknown> };
export type WidgetBlock = {
  id: string;
  type: string;
  field?: string;
  command?: string;
  label?: string;
  decimals?: number;
  color?: string;
  step?: number;
};
export type WidgetDoc = { schemaVersion: 1; id: string; name: string; blocks: WidgetBlock[]; rules?: { block: string; when: { field: string; op: string; value: number }; color?: string }[] };
export type Placed = { id: string; x: number; y: number; w: number; h: number; template?: string; widgetId?: string };
export type Layout = { id: string; mode: string; views: string[]; widgets: Placed[] };
