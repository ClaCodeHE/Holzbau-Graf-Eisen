/** Leisten und kleine Fenster des Editors. */
import { useState, type ReactNode } from "react";
import { FilePick } from "../components/FilePick";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowUpRight, Baseline, Bold, Check, Circle, Copy, Eraser, Files, Highlighter, ImagePlus, Italic,
  LassoSelect, List, ListOrdered, Minus, Palette, Pen, Plus, Redo2, RulerDimensionLine, Shapes, Slash, Square, SquarePen, Strikethrough,
  Trash2, Triangle, Type, Underline, Undo2, X, Loader2, PaintBucket,
} from "lucide-react";
import type { EditorMode, Paper } from "./types";
import {
  ERASER_SIZES, HIGHLIGHT_COLORS, MARKER_COLORS, MARKER_WIDTHS, MAX_WIDTH, MIN_WIDTH, PEN_COLORS, PEN_WIDTHS, SHAPE_WIDTHS, TEXT_SIZES,
  type DimUnit, type ShapeTool, type Tool, type ToolSettings,
} from "./tools";

export type FormatState = { b: boolean; i: boolean; u: boolean; s: boolean };

/** Verhindert, dass ein Knopf dem Textfeld den Fokus (und die Markierung) wegnimmt. */
const keep = {
  onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
  onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
};

function IconButton({ label, onClick, disabled, active, children, className = "" }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`press grid size-11 shrink-0 place-items-center rounded-xl disabled:opacity-30 ${active ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "text-stone-700 hover:bg-stone-100"} ${className}`}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */

export function TopBar(p: {
  title: string;
  subtitle?: string;
  canUndo: boolean;
  canRedo: boolean;
  saving: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex h-14 items-center gap-1 px-2">
      <IconButton label="Schließen" onClick={p.onClose}>
        <X className="size-6" />
      </IconButton>
      <div className="min-w-0 flex-1 px-1">
        <div className="truncate leading-tight font-extrabold">{p.title}</div>
        {p.subtitle && <div className="truncate text-xs text-stone-500">{p.subtitle}</div>}
      </div>
      <IconButton label="Rückgängig" onClick={p.onUndo} disabled={!p.canUndo}>
        <Undo2 className="size-6" />
      </IconButton>
      <IconButton label="Wiederholen" onClick={p.onRedo} disabled={!p.canRedo}>
        <Redo2 className="size-6" />
      </IconButton>
      <button
        type="button"
        onClick={p.onSave}
        disabled={p.saving}
        className="press ml-1 flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-4 font-bold text-white shadow-md shadow-brand-600/25 disabled:opacity-60"
      >
        {p.saving ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-5" strokeWidth={3} />}
        Speichern
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const TOOLS: { id: Tool; label: string; icon: typeof Pen }[] = [
  { id: "pen", label: "Stift", icon: Pen },
  { id: "text", label: "Text", icon: Type },
  { id: "marker", label: "Marker", icon: Highlighter },
  { id: "eraser", label: "Radierer", icon: Eraser },
  { id: "shape", label: "Formen", icon: Shapes },
  { id: "dimension", label: "Maß", icon: RulerDimensionLine },
  { id: "lasso", label: "Auswahl", icon: LassoSelect },
];

function toolColor(t: Tool, s: ToolSettings): string | undefined {
  if (t === "pen" || t === "marker" || t === "shape" || t === "dimension" || t === "text") return s[t].color;
  return undefined;
}

const TOOL_BUTTON_CLS = "press relative flex h-14 min-w-[3.6rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[11px] font-bold";

function ToolButton({ label, icon: Icon, active, color, onClick }: { label: string; icon: typeof Pen; active?: boolean; color?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`${TOOL_BUTTON_CLS} ${active ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "text-stone-600 hover:bg-stone-100"}`}
    >
      <Icon className="size-6" strokeWidth={2.2} />
      {label}
      {color && <span className="absolute top-1.5 right-2 size-2.5 rounded-full ring-1 ring-black/15" style={{ background: color }} />}
    </button>
  );
}

export function ToolBar(p: { tool: Tool; settings: ToolSettings; mode: EditorMode; onTool: (t: Tool) => void; onImage: (file: File) => void; onPages: () => void }) {
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-1.5" style={{ touchAction: "pan-x" }}>
      {TOOLS.map((t) => (
        <ToolButton key={t.id} label={t.label} icon={t.icon} active={p.tool === t.id} color={toolColor(t.id, p.settings)} onClick={() => p.onTool(t.id)} />
      ))}
      <span className="mx-1 my-2 w-px shrink-0 bg-stone-200" />
      <FilePick accept="image/*" label="Bild einfügen" onFiles={(files) => p.onImage(files[0])} className={TOOL_BUTTON_CLS + " text-stone-600 hover:bg-stone-100"}>
        <ImagePlus className="size-6" strokeWidth={2.2} />
        Bild
      </FilePick>
      {p.mode === "note" && <ToolButton label="Seiten" icon={Files} onClick={p.onPages} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Farben, Dicken                                                      */
/* ------------------------------------------------------------------ */

function Swatch({ color, active, onClick, label, keepFocus }: { color: string; active: boolean; onClick: () => void; label: string; keepFocus?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      {...(keepFocus ? keep : {})}
      className={`press grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-black/15 ${active ? "outline-3 outline-offset-2 outline-brand-500" : ""}`}
      style={{ background: color }}
    >
      {active && <Check className="size-4" strokeWidth={3} style={{ color: isLight(color) ? "#1c1917" : "#fff" }} />}
    </button>
  );
}

function isLight(c: string) {
  const m = c.match(/^#(..)(..)(..)$/);
  if (!m) return true;
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 160;
}

/**
 * Farbauswahl: die wichtigsten Farben direkt, dahinter ein Knopf für alle Farben
 * und eine eigene Farbe (Farbkreis). Optional mit Dicke im selben Fenster.
 */
function Colors({
  list,
  value,
  onChange,
  quick = 4,
  extra,
}: {
  list: { c: string; n: string }[];
  value: string;
  onChange: (c: string) => void;
  quick?: number;
  extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const shown = list.slice(0, quick);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const inQuick = shown.some((x) => same(x.c, value));
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {shown.map((x) => (
        <Swatch key={x.c} color={x.c} label={x.n} active={same(x.c, value)} onClick={() => onChange(x.c)} />
      ))}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="Alle Farben"
        title="Alle Farben"
        className={`press relative grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-black/15 ${!inQuick || open ? "outline-3 outline-offset-2 outline-brand-500" : ""}`}
        style={{ background: inQuick ? "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" : value }}
      >
        {inQuick ? <Palette className="size-4 text-white drop-shadow" /> : <Check className="size-4" strokeWidth={3} style={{ color: isLight(value) ? "#1c1917" : "#fff" }} />}
      </button>
      {open && (
        <Popover onClose={() => setOpen(false)}>
          <div className="mb-2 text-sm font-bold text-stone-500">Farbe</div>
          <div className="flex flex-wrap items-center gap-2.5">
            {list.map((x) => (
              <Swatch
                key={x.c}
                color={x.c}
                label={x.n}
                active={same(x.c, value)}
                onClick={() => {
                  onChange(x.c);
                  if (!extra) setOpen(false);
                }}
              />
            ))}
            <label className="press relative flex h-9 cursor-pointer items-center gap-2 overflow-hidden rounded-full bg-stone-100 pr-3 pl-1 text-sm font-bold">
              <span className="size-7 rounded-full ring-1 ring-black/15" style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }} />
              Eigene Farbe
              <input
                type="color"
                value={value.startsWith("#") ? value : "#000000"}
                onChange={(e) => onChange(e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Eigene Farbe"
              />
            </label>
          </div>
          {extra && <div className="mt-3 border-t border-stone-100 pt-3">{extra}</div>}
        </Popover>
      )}
    </div>
  );
}

function WidthSlider({ value, onChange, label = "Dicke" }: { value: number; onChange: (w: number) => void; label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 text-sm font-bold text-stone-500">{label}</span>
      <input type="range" min={MIN_WIDTH} max={MAX_WIDTH} step={0.5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-10 min-w-0 flex-1 accent-brand-600" />
      <span className="w-10 text-right font-bold">{formatNum(value)}</span>
    </div>
  );
}

function Widths({ list, value, color, onChange, label = "Dicke" }: { list: number[]; value: number; color: string; onChange: (w: number) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const max = list[list.length - 1];
  const inList = list.includes(value);
  return (
    <div className="flex shrink-0 items-center gap-1">
      {list.map((w) => {
        const d = Math.max(3, Math.min(22, (w / max) * 20));
        return (
          <button
            key={w}
            type="button"
            aria-label={`${label} ${w}`}
            title={`${label} ${w}`}
            onClick={() => onChange(w)}
            className={`press grid size-8 shrink-0 place-items-center rounded-xl ${value === w ? "bg-brand-100 ring-2 ring-brand-500" : "hover:bg-stone-100"}`}
          >
            <span className="rounded-full" style={{ width: d, height: d, background: isLight(color) ? "#a8a29e" : color }} />
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        title={`${label} genau einstellen`}
        className={`press h-8 min-w-8 shrink-0 rounded-xl px-1.5 text-sm font-bold ${!inList || open ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "text-stone-500 hover:bg-stone-100"}`}
      >
        {formatNum(value)}
      </button>
      {open && (
        <Popover onClose={() => setOpen(false)}>
          <WidthSlider value={value} onChange={onChange} label={label} />
        </Popover>
      )}
    </div>
  );
}

const formatNum = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/** Kleines Fenster unter der Leiste. */
function Popover({ children, onClose, keepFocus }: { children: ReactNode; onClose: () => void; keepFocus?: boolean }) {
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} {...(keepFocus ? keep : {})} />
      <div className="animate-fade-in absolute inset-x-2 top-full z-20 mt-1 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-black/5 sm:right-auto sm:w-96" {...(keepFocus ? keep : {})}>
        {children}
      </div>
    </>
  );
}

const Divider = () => <span className="mx-1 h-7 w-px shrink-0 bg-stone-200" />;

function Hint({ children }: { children: ReactNode }) {
  return <span className="shrink-0 px-1 text-sm text-stone-500">{children}</span>;
}

/* ------------------------------------------------------------------ */
/* Optionen je Werkzeug                                                */
/* ------------------------------------------------------------------ */

const SHAPES: { id: ShapeTool; label: string; icon: typeof Square }[] = [
  { id: "line", label: "Linie", icon: Slash },
  { id: "arrow", label: "Pfeil", icon: ArrowUpRight },
  { id: "rect", label: "Rechteck", icon: Square },
  { id: "ellipse", label: "Kreis", icon: Circle },
  { id: "triangle", label: "Dreieck", icon: Triangle },
];

export function OptionsBar({ tool, settings, onChange }: { tool: Tool; settings: ToolSettings; onChange: (fn: (s: ToolSettings) => ToolSettings) => void }) {
  const set = <K extends keyof ToolSettings>(k: K, v: Partial<ToolSettings[K]>) => onChange((s) => ({ ...s, [k]: { ...s[k], ...v } }));
  let content: ReactNode = null;
  switch (tool) {
    case "pen":
      content = (
        <>
          <Colors list={PEN_COLORS} value={settings.pen.color} onChange={(c) => set("pen", { color: c })} />
          <Divider />
          <Widths list={PEN_WIDTHS} value={settings.pen.width} color={settings.pen.color} onChange={(w) => set("pen", { width: w })} />
          <Hint>Strich halten = gerade Linie / Form</Hint>
        </>
      );
      break;
    case "marker":
      content = (
        <>
          <Colors list={MARKER_COLORS} value={settings.marker.color} onChange={(c) => set("marker", { color: c })} quick={3} />
          <Divider />
          <Widths list={MARKER_WIDTHS} value={settings.marker.width} color={settings.marker.color} onChange={(w) => set("marker", { width: w })} />
          <Hint>Strich halten = gerade</Hint>
        </>
      );
      break;
    case "shape":
      content = (
        <>
          {SHAPES.map((sh) => (
            <IconButton key={sh.id} label={sh.label} active={settings.shape.kind === sh.id} onClick={() => set("shape", { kind: sh.id })} className="size-9">
              <sh.icon className="size-5" />
            </IconButton>
          ))}
          <IconButton label="Füllen" active={settings.shape.fill} onClick={() => set("shape", { fill: !settings.shape.fill })} className="size-9">
            <PaintBucket className="size-5" />
          </IconButton>
          <Divider />
          {/* Farbe und Dicke im selben Fenster, damit alles in eine Zeile passt */}
          <Colors
            list={PEN_COLORS}
            value={settings.shape.color}
            onChange={(c) => set("shape", { color: c })}
            quick={0}
            extra={
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1">
                  {SHAPE_WIDTHS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => set("shape", { width: w })}
                      className={`press h-10 flex-1 rounded-xl text-sm font-bold ${settings.shape.width === w ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "bg-stone-100"}`}
                    >
                      {["Dünn", "Mittel", "Dick"][SHAPE_WIDTHS.indexOf(w)]}
                    </button>
                  ))}
                </div>
                <WidthSlider value={settings.shape.width} onChange={(w) => set("shape", { width: w })} />
              </div>
            }
          />
          <Hint>Farbe &amp; Dicke</Hint>
        </>
      );
      break;
    case "dimension":
      content = (
        <>
          <Colors list={PEN_COLORS} value={settings.dimension.color} onChange={(c) => set("dimension", { color: c })} />
          <Divider />
          <Widths list={SHAPE_WIDTHS} value={settings.dimension.width} color={settings.dimension.color} onChange={(w) => set("dimension", { width: w })} />
          <Hint>Strecke ziehen, dann Maß eintragen</Hint>
        </>
      );
      break;
    case "eraser":
      content = (
        <>
          <div className="flex shrink-0 rounded-xl bg-stone-100 p-1">
            {[
              { whole: false, label: "Teilweise" },
              { whole: true, label: "Ganze Striche" },
            ].map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => set("eraser", { whole: m.whole })}
                className={`press h-8 rounded-lg px-3 text-sm font-bold ${settings.eraser.whole === m.whole ? "bg-white text-brand-800 shadow-sm" : "text-stone-500"}`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <Divider />
          {ERASER_SIZES.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-label={["Klein", "Mittel", "Groß"][i]}
              title={["Klein", "Mittel", "Groß"][i]}
              onClick={() => set("eraser", { size: s })}
              className={`press grid size-9 shrink-0 place-items-center rounded-xl ${settings.eraser.size === s ? "bg-brand-100 ring-2 ring-brand-500" : "hover:bg-stone-100"}`}
            >
              <span className="rounded-full border-2 border-stone-500" style={{ width: 6 + i * 7, height: 6 + i * 7 }} />
            </button>
          ))}
        </>
      );
      break;
    case "lasso":
      content = <Hint>Einkreisen oder antippen zum Auswählen. Dann verschieben, Ecke ziehen zum Vergrößern.</Hint>;
      break;
    case "text":
      content = (
        <>
          <Colors list={PEN_COLORS} value={settings.text.color} onChange={(c) => set("text", { color: c })} />
          <Divider />
          {TEXT_SIZES.slice(1, 5).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => set("text", { size: s })}
              className={`press h-9 min-w-9 shrink-0 rounded-xl px-1.5 font-bold ${settings.text.size === s ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "text-stone-600 hover:bg-stone-100"}`}
            >
              {s}
            </button>
          ))}
          <Hint>Tippen, wo der Text hin soll</Hint>
        </>
      );
      break;
  }
  return (
    <div className="relative border-t border-stone-100">
      <div className="no-scrollbar flex min-h-12 items-center gap-1.5 overflow-x-auto px-3 py-1.5" style={{ touchAction: "pan-x" }}>
        {content}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Textformat (während der Eingabe)                                    */
/* ------------------------------------------------------------------ */

export function FormatBar({
  fmt,
  size,
  onExec,
  onSize,
  onDone,
}: {
  fmt: FormatState;
  size: number;
  unit: number;
  onExec: (cmd: string, value?: string) => void;
  onSize: (s: number) => void;
  onDone: () => void;
}) {
  const [pop, setPop] = useState<null | "color" | "hl" | "size">(null);
  const rounded = Math.round(size);
  const step = (dir: 1 | -1) => {
    const next = dir > 0 ? TEXT_SIZES.find((s) => s > rounded) : [...TEXT_SIZES].reverse().find((s) => s < rounded);
    if (next) onSize(next);
  };
  const Btn = ({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...keep}
      onClick={onClick}
      className={`press grid size-9 shrink-0 place-items-center rounded-xl ${active ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "text-stone-700 hover:bg-stone-100"}`}
    >
      {children}
    </button>
  );
  return (
    <div className="relative border-t border-stone-100">
      <div className="no-scrollbar flex min-h-12 items-center gap-1 overflow-x-auto px-2 py-1.5" style={{ touchAction: "pan-x" }}>
        <button type="button" {...keep} onClick={onDone} className="press flex h-9 shrink-0 items-center gap-1 rounded-xl bg-stone-800 px-3 font-bold text-white">
          <Check className="size-4" strokeWidth={3} /> Fertig
        </button>
        <Divider />
        <Btn label="Kleiner" onClick={() => step(-1)}>
          <Minus className="size-4" />
        </Btn>
        <button type="button" {...keep} onClick={() => setPop(pop === "size" ? null : "size")} className="press h-9 min-w-10 shrink-0 rounded-xl px-1 font-bold hover:bg-stone-100" title="Schriftgröße">
          {rounded}
        </button>
        <Btn label="Größer" onClick={() => step(1)}>
          <Plus className="size-4" />
        </Btn>
        <Divider />
        <Btn label="Fett" active={fmt.b} onClick={() => onExec("bold")}>
          <Bold className="size-5" strokeWidth={2.6} />
        </Btn>
        <Btn label="Kursiv" active={fmt.i} onClick={() => onExec("italic")}>
          <Italic className="size-5" />
        </Btn>
        <Btn label="Unterstrichen" active={fmt.u} onClick={() => onExec("underline")}>
          <Underline className="size-5" />
        </Btn>
        <Btn label="Durchgestrichen" active={fmt.s} onClick={() => onExec("strikeThrough")}>
          <Strikethrough className="size-5" />
        </Btn>
        <Divider />
        <Btn label="Schriftfarbe" active={pop === "color"} onClick={() => setPop(pop === "color" ? null : "color")}>
          <Baseline className="size-5" />
        </Btn>
        <Btn label="Markieren" active={pop === "hl"} onClick={() => setPop(pop === "hl" ? null : "hl")}>
          <Highlighter className="size-5" />
        </Btn>
        <Divider />
        <Btn label="Links" onClick={() => onExec("justifyLeft")}>
          <AlignLeft className="size-5" />
        </Btn>
        <Btn label="Mitte" onClick={() => onExec("justifyCenter")}>
          <AlignCenter className="size-5" />
        </Btn>
        <Btn label="Rechts" onClick={() => onExec("justifyRight")}>
          <AlignRight className="size-5" />
        </Btn>
        <Divider />
        <Btn label="Aufzählung" onClick={() => onExec("insertUnorderedList")}>
          <List className="size-5" />
        </Btn>
        <Btn label="Nummerierung" onClick={() => onExec("insertOrderedList")}>
          <ListOrdered className="size-5" />
        </Btn>
      </div>
      {pop === "size" && (
        <Popover onClose={() => setPop(null)} keepFocus>
          <div className="mb-2 text-sm font-bold text-stone-500">Schriftgröße (markierten Text oder ab jetzt)</div>
          <div className="flex flex-wrap gap-2">
            {TEXT_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                {...keep}
                onClick={() => {
                  onSize(s);
                  setPop(null);
                }}
                className={`press h-11 min-w-11 rounded-xl px-2 font-bold ${s === rounded ? "bg-brand-100 text-brand-800 ring-2 ring-brand-500" : "bg-stone-100"}`}
              >
                {s}
              </button>
            ))}
          </div>
        </Popover>
      )}
      {pop === "color" && (
        <Popover onClose={() => setPop(null)} keepFocus>
          <div className="mb-2 text-sm font-bold text-stone-500">Schriftfarbe</div>
          <div className="flex flex-wrap gap-2">
            {PEN_COLORS.map((c) => (
              <Swatch
                key={c.c}
                color={c.c}
                label={c.n}
                active={false}
                keepFocus
                onClick={() => {
                  onExec("foreColor", c.c);
                  setPop(null);
                }}
              />
            ))}
          </div>
        </Popover>
      )}
      {pop === "hl" && (
        <Popover onClose={() => setPop(null)} keepFocus>
          <div className="mb-2 text-sm font-bold text-stone-500">Text markieren</div>
          <div className="flex flex-wrap items-center gap-2">
            {HIGHLIGHT_COLORS.map((c) => (
              <Swatch
                key={c.c}
                color={c.c}
                label={c.n}
                active={false}
                keepFocus
                onClick={() => {
                  onExec("hiliteColor", c.c);
                  setPop(null);
                }}
              />
            ))}
            <button
              type="button"
              {...keep}
              onClick={() => {
                onExec("hiliteColor", "transparent");
                setPop(null);
              }}
              className="press h-8 rounded-full bg-stone-100 px-3 text-sm font-bold"
            >
              Keine
            </button>
          </div>
        </Popover>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Auswahl                                                             */
/* ------------------------------------------------------------------ */

export function SelectionBar(p: {
  barRef: React.RefObject<HTMLDivElement | null>;
  canRecolor: boolean;
  canEdit: boolean;
  editLabel: string;
  onDelete: () => void;
  onDuplicate: () => void;
  onColor: (c: string) => void;
  onEdit: () => void;
}) {
  const [colors, setColors] = useState(false);
  const btn = "press flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-bold hover:bg-white/10";
  return (
    <div ref={p.barRef} className="absolute top-0 left-0 z-10 rounded-2xl bg-wood-900 text-white shadow-xl" style={{ visibility: "hidden" }}>
      <div className="flex items-center p-1">
        {p.canEdit && (
          <button type="button" className={btn} onClick={p.onEdit}>
            <SquarePen className="size-5" /> {p.editLabel}
          </button>
        )}
        {p.canRecolor && (
          <button type="button" className={btn} onClick={() => setColors(!colors)}>
            <Palette className="size-5" /> Farbe
          </button>
        )}
        <button type="button" className={btn} onClick={p.onDuplicate}>
          <Copy className="size-5" /> Kopie
        </button>
        <button type="button" className={`${btn} text-red-300`} onClick={p.onDelete}>
          <Trash2 className="size-5" /> Löschen
        </button>
      </div>
      {colors && (
        <div className="flex gap-1.5 border-t border-white/10 p-2">
          {PEN_COLORS.map((c) => (
            <Swatch key={c.c} color={c.c} label={c.n} active={false} onClick={() => p.onColor(c.c)} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kleine Fenster                                                      */
/* ------------------------------------------------------------------ */

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex items-end justify-center sm:items-center sm:p-6">
      <div className="animate-fade-in absolute inset-0 bg-wood-900/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" className="animate-slide-up pb-safe relative w-full max-w-md rounded-t-[2rem] bg-brand-50 px-5 pt-4 shadow-2xl sm:rounded-[2rem]">
        <div className="mb-3 flex items-center gap-2">
          <div className="flex-1 text-xl font-extrabold">{title}</div>
          <button type="button" onClick={onClose} aria-label="Schließen" className="press grid size-11 place-items-center rounded-full bg-white text-stone-600 shadow-sm">
            <X className="size-6" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const UNITS: DimUnit[] = ["m", "cm", "mm", ""];

export function DimensionPrompt(p: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  initial: string;
  unit: DimUnit;
  onUnit: (u: DimUnit) => void;
  onApply: (label: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(p.initial);
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const v = value.trim();
    if (!v) return p.onApply("");
    // Nur Zahl eingegeben? Dann Einheit anhängen.
    p.onApply(/^[\d.,\s]+$/.test(v) && p.unit ? `${v} ${p.unit}` : v);
  };
  return (
    <Modal title="Maß eintragen" onClose={p.onCancel}>
      <form onSubmit={submit} className="flex flex-col gap-3 pb-2">
        <div className="flex gap-2">
          <input
            ref={p.inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode="decimal"
            placeholder="z. B. 2,40"
            className="h-14 min-w-0 flex-1 rounded-2xl bg-white px-5 text-2xl font-bold shadow-sm ring-1 ring-stone-200 outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <div className="flex gap-2">
          {UNITS.map((u) => (
            <button
              key={u || "ohne"}
              type="button"
              onClick={() => p.onUnit(u)}
              className={`press h-11 flex-1 rounded-xl font-bold ${p.unit === u ? "bg-brand-600 text-white" : "bg-white text-stone-700 shadow-sm"}`}
            >
              {u || "ohne"}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button type="button" onClick={() => p.onApply("")} className="press h-14 rounded-2xl bg-white font-bold text-stone-700 shadow-sm">
            Ohne Zahl
          </button>
          <button type="submit" className="press h-14 rounded-2xl bg-brand-600 text-lg font-bold text-white shadow-lg shadow-brand-600/25">
            Übernehmen
          </button>
        </div>
      </form>
    </Modal>
  );
}

const PAPERS: { id: Paper; label: string }[] = [
  { id: "blank", label: "Blanko" },
  { id: "lined", label: "Liniert" },
  { id: "grid", label: "Kariert" },
  { id: "dots", label: "Punkte" },
];

function PaperPreview({ paper }: { paper: Paper }) {
  const bg =
    paper === "lined"
      ? "repeating-linear-gradient(to bottom, transparent 0 9px, #c7d6ea 9px 10px)"
      : paper === "grid"
        ? "linear-gradient(#dbe4ee 1px, transparent 1px) 0 0 / 8px 8px, linear-gradient(90deg, #dbe4ee 1px, transparent 1px) 0 0 / 8px 8px"
        : paper === "dots"
          ? "radial-gradient(#b4bec9 1.2px, transparent 1.4px) 0 0 / 9px 9px"
          : "none";
  return <span className="block h-16 w-12 rounded-md bg-white shadow ring-1 ring-black/10" style={{ background: `${bg}, #fff` }} />;
}

export function PagesSheet(p: {
  paper: Paper;
  canDelete: boolean;
  pageNo: number;
  pageCount: number;
  onPaper: (paper: Paper, all: boolean) => void;
  onAdd: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal title={`Seite ${p.pageNo} von ${p.pageCount}`} onClose={p.onClose}>
      <div className="flex flex-col gap-4 pb-3">
        <button type="button" onClick={p.onAdd} className="press flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-600 text-lg font-bold text-white shadow-lg shadow-brand-600/25">
          <Plus className="size-6" /> Neue Seite dahinter
        </button>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold tracking-wide text-stone-500 uppercase">Papier</span>
            <label className="flex items-center gap-2 text-sm font-semibold text-stone-600">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-5 accent-brand-600" /> für alle Seiten
            </label>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PAPERS.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => p.onPaper(x.id, all)}
                className={`press flex flex-col items-center gap-1.5 rounded-2xl p-2 text-sm font-bold ${p.paper === x.id ? "bg-brand-100 ring-2 ring-brand-500" : "bg-white shadow-sm"}`}
              >
                <PaperPreview paper={x.id} />
                {x.label}
              </button>
            ))}
          </div>
        </div>
        {p.canDelete &&
          (confirm ? (
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirm(false)} className="press h-12 flex-1 rounded-2xl bg-white font-bold shadow-sm">
                Abbrechen
              </button>
              <button type="button" onClick={p.onDelete} className="press h-12 flex-1 rounded-2xl bg-red-600 font-bold text-white">
                Ja, Seite löschen
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="press flex h-12 items-center justify-center gap-2 rounded-2xl font-bold text-red-700 hover:bg-red-50">
              <Trash2 className="size-5" /> Diese Seite löschen
            </button>
          ))}
      </div>
    </Modal>
  );
}

export function ClosePrompt({ onDiscard, onSave, onCancel }: { onDiscard: () => void; onSave: () => void; onCancel: () => void }) {
  return (
    <Modal title="Nicht gespeichert" onClose={onCancel}>
      <p className="mb-4 text-stone-600">Du hast Änderungen gemacht, die noch nicht gespeichert sind.</p>
      <div className="flex flex-col gap-2 pb-3">
        <button type="button" onClick={onSave} className="press h-14 rounded-2xl bg-brand-600 text-lg font-bold text-white shadow-lg shadow-brand-600/25">
          Speichern
        </button>
        <button type="button" onClick={onDiscard} className="press h-12 rounded-2xl font-bold text-red-700 hover:bg-red-50">
          Änderungen verwerfen
        </button>
        <button type="button" onClick={onCancel} className="press h-12 rounded-2xl bg-white font-bold text-stone-700 shadow-sm">
          Weiter bearbeiten
        </button>
      </div>
    </Modal>
  );
}
