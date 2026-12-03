// The left side of the Timeline view: the 21st.dev stepper (components/ui/stepper.tsx, copied unchanged) drawn as a
// vertical timeline. A step is one moment, or a phase that holds several and opens in place.
// The system map page is plain HTML, so this file is bundled to one script that puts window.TimelineStepper on the page
// (docs/adr/0001). Rebuild with `npm run build` in this folder after changing it.
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, CircleDashed, Clock, Code, Flag, MapPin, Users } from "lucide-react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";

import {
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from "@/components/ui/stepper";
import { cn } from "@/lib/utils";

type Kind = "meeting" | "week" | "milestone" | "expected" | "now" | "finish" | "phase";
type Moment = { i: number; kind: Kind; date: string; title: string; note?: string };
// A node is a single moment (single is set) or a phase that holds several (items).
type Node = { key: string; title: string; desc: string; state: "past" | "now" | "future"; single?: Moment; items: Moment[] };
// open holds the key of every phase that is open. Any number can be open at once.
type Props = {
  nodes: Node[];
  selected: number;
  open: string[];
  onSelect: (i: number) => void;
  onToggle: (key: string) => void;
  onAll: (open: boolean) => void;
};

const ICON = { meeting: Users, week: Code, milestone: Flag, expected: Clock, now: MapPin, finish: Flag, phase: CircleDashed };
// The line between two steps, as the component's own vertical demo places it.
const LINE =
  "absolute inset-y-0 left-3 top-[calc(1.5rem+0.125rem)] -order-1 m-0 -translate-x-1/2 group-data-[orientation=vertical]/stepper:h-[calc(100%-1.5rem-0.25rem)]";
const SMALL_LINE =
  "absolute inset-y-0 left-2.5 top-[calc(1.25rem+0.125rem)] -order-1 m-0 -translate-x-1/2 group-data-[orientation=vertical]/stepper:h-[calc(100%-1.25rem-0.25rem)]";
const PICKED = "ring-2 ring-accent ring-offset-2 ring-offset-page";
const FOCUS = "rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent";
const ALL =
  "inline-flex h-7 items-center gap-1.5 rounded-md border border-solid border-line px-2.5 text-xs font-medium text-primary outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-40";

function TimelineStepper({ nodes, selected, open, onSelect, onToggle, onAll }: Props) {
  // Steps before now are "completed" and drawn filled. Steps after now are "inactive" and drawn muted.
  const nowAt = nodes.findIndex((n) => n.state === "now");
  const phases = nodes.filter((n) => !n.single);
  const shown = phases.filter((n) => open.includes(n.key)).length;
  return (
    <>
      {/* Stays at the top of the field while the steps scroll under it. */}
      <div className="sticky top-0 z-10 mb-5 flex flex-wrap items-center justify-between gap-2 border-0 border-b border-solid border-line bg-page py-3">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          {nodes.reduce((a, n) => a + (n.single ? 1 : n.items.length), 0)} moments
        </span>
        {phases.length > 0 && (
          <span className="flex gap-1.5">
            <button type="button" className={ALL} disabled={shown === phases.length} onClick={() => onAll(true)}>
              <ChevronsUpDown size={13} aria-hidden="true" />
              Expand all
            </button>
            <button type="button" className={ALL} disabled={shown === 0} onClick={() => onAll(false)}>
              <ChevronsDownUp size={13} aria-hidden="true" />
              Collapse all
            </button>
          </span>
        )}
      </div>
      <Stepper value={nowAt < 0 ? nodes.length + 1 : nowAt + 1} orientation="vertical" className="w-full">
        {nodes.map((n, idx) => {
          const one = n.single;
          const last = idx === nodes.length - 1;
          const isOpen = !one && open.includes(n.key);
          const Icon = one ? ICON[one.kind] : null;
          const holds = one ? one.i === selected : n.items.some((m) => m.i === selected);
          const picked = holds && (!!one || !isOpen);
          return (
            <StepperItem key={n.key} step={idx + 1} className="relative w-full items-start">
              <div className={cn("w-full", last ? "pb-0" : "pb-8")}>
                <StepperTrigger
                  onClick={() => (one ? onSelect(one.i) : onToggle(n.key))}
                  aria-expanded={one ? undefined : isOpen}
                  data-picked={picked ? "" : undefined}
                  className={cn("w-full items-start text-left", FOCUS)}
                >
                  <StepperIndicator
                    asChild
                    className={cn(n.state === "now" && "data-[state=active]:bg-accent data-[state=active]:text-white", picked && PICKED)}
                  >
                    {Icon ? <Icon size={13} strokeWidth={2.25} aria-hidden="true" /> : <span>{n.items.length}</span>}
                  </StepperIndicator>
                  <div className="mt-0.5 min-w-0 flex-1 space-y-0.5 px-2 text-left">
                    <StepperTitle className={cn(n.state === "future" && "text-muted-foreground")}>{n.title}</StepperTitle>
                    <StepperDescription className="text-[13px]">{n.desc}</StepperDescription>
                  </div>
                  {!one && (
                    <ChevronDown size={16} aria-hidden="true" className={cn("mt-1 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                  )}
                </StepperTrigger>
                {isOpen && (
                  <div className="ml-9 mt-5">
                    <Stepper value={n.state === "future" ? 0 : n.items.length + 1} orientation="vertical" className="w-full">
                      {n.items.map((m, j) => {
                        const MomentIcon = ICON[m.kind];
                        const end = j === n.items.length - 1;
                        return (
                          <StepperItem key={m.i} step={j + 1} className="relative w-full items-start">
                            <StepperTrigger
                              onClick={() => onSelect(m.i)}
                              data-picked={m.i === selected ? "" : undefined}
                              className={cn("w-full items-start text-left", FOCUS, end ? "pb-0" : "pb-6")}
                            >
                              <StepperIndicator asChild className={cn("size-5", m.i === selected && PICKED)}>
                                <MomentIcon size={11} strokeWidth={2.25} aria-hidden="true" />
                              </StepperIndicator>
                              <div className="min-w-0 flex-1 space-y-0.5 px-2 text-left">
                                <StepperTitle className={cn("text-[13.5px] leading-snug", m.kind === "week" && "font-normal text-muted-foreground")}>
                                  {m.title}
                                </StepperTitle>
                                <StepperDescription className="text-xs">
                                  {m.date}
                                  {m.note ? " · " + m.note : ""}
                                </StepperDescription>
                              </div>
                            </StepperTrigger>
                            {!end && <StepperSeparator className={SMALL_LINE} />}
                          </StepperItem>
                        );
                      })}
                    </Stepper>
                  </div>
                )}
              </div>
              {!last && <StepperSeparator className={LINE} />}
            </StepperItem>
          );
        })}
      </Stepper>
    </>
  );
}

let root: Root | null = null;
(window as unknown as { TimelineStepper: unknown }).TimelineStepper = {
  // Draws into el and finishes before it returns, so the page can measure and scroll straight after.
  render(el: HTMLElement, props: Props) {
    if (!root) root = createRoot(el);
    flushSync(() => root!.render(<TimelineStepper {...props} />));
  },
};
