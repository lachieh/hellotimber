import * as stylex from "@stylexjs/stylex";
import { instrument, instrumentFont } from "@hellotimber/instrument-ui/tokens.stylex";
import { instrumentStyles } from "@hellotimber/instrument-ui/controls/instrument";
import {
  Dock,
  Panel as DockPanel,
  PanelBar,
  panelToggleStyle,
} from "@hellotimber/instrument-ui/controls/Dock";
import { IconButton } from "@hellotimber/instrument-ui/controls/Button";
import {
  Tabs,
  TabList,
  Tab,
  TabLabel,
  TabPanel,
  TabContent,
} from "@hellotimber/instrument-ui/controls/Tabs";
import { Nokia3310Sketch } from "@hellotimber/phone-3d/sketch";
import { Globe, PanelRightClose, PanelRightOpen, ScanSearch, SunMedium } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { StageBoundary } from "@hellotimber/browser-phone/StageBoundary";
import { REVEAL_MS } from "@hellotimber/browser-phone/reveal";
import type { PhoneRuntime } from "@hellotimber/browser-phone/runtime";
import { Icon } from "@hellotimber/instrument-ui/controls/Icon";
import { Emulator } from "./emulator";
import { Inspector } from "./Inspector";
import {
  INITIAL_PANEL,
  PANEL_TABS,
  panelReducer,
  SHEET_QUERY,
  TAB_LABELS,
  type PanelTab,
} from "./panel-state";
import { DEFAULT_STAGE, DRAWING, fitForScale, type StageSettings } from "./stage-settings";
import { StageTab } from "./StageTab";
import { WorldTab } from "./WorldTab";

const styles = stylex.create({
  stage: {
    position: "relative",
    minWidth: "0",
    minHeight: "0",
    overflow: "hidden",
    // Paint the floor line with the backdrop so the opaque handset occludes it.
    backgroundImage:
      "linear-gradient(180deg, rgba(255, 255, 255, 0.025), transparent 40%), radial-gradient(ellipse 46% 36% at 50% 42%, rgba(126, 134, 144, 0.2), transparent 70%), radial-gradient(ellipse 80% 26% at 50% 88%, rgba(90, 86, 80, 0.16), transparent 75%), linear-gradient(180deg, #1a1c1f 0%, #131416 52%, #0f1011 68%, #17181a 100%)",
    backgroundPositionX: "50%, 0%, 0%, 0%",
    backgroundPositionY: "100%, 0%, 0%, 0%",
    backgroundSize: "100% 32%, auto, auto, auto",
    backgroundRepeat: "no-repeat, repeat, repeat, repeat",
  },
  sketch: {
    zIndex: 1,
  },
  error: {
    position: "absolute",
    inset: "0",
    display: "grid",
    placeItems: "center",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    paddingTop: "24px",
    paddingRight: "24px",
    paddingBottom: "24px",
    paddingLeft: "24px",
    textAlign: "center",
    color: instrument.amber,
    maxWidth: "48ch",
    marginInline: "auto",
  },
  keys: {
    position: "absolute",
    left: "14px",
    bottom: "12px",
    zIndex: 2,
    display: {
      default: "flex",
      "@media (pointer: coarse)": "none",
      "@media (max-width: 759px)": "none",
    },
    flexWrap: "wrap",
    gap: "4px 14px",
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    maxWidth: "calc(100% - 28px)",
    color: instrument.text3,
    fontSize: "11px",
    pointerEvents: "none",
  },
  key: {
    display: "inline-block",
    minWidth: "18px",
    paddingTop: "0",
    paddingRight: "4px",
    paddingBottom: "0",
    paddingLeft: "4px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: instrument.lineStrong,
    borderBottomWidth: "2px",
    borderRadius: "3px",
    fontFamily: instrumentFont.mono,
    fontSize: "10px",
    lineHeight: "15px",
    textAlign: "center",
    color: instrument.text2,
  },
});

const Studio = lazy(() => import("./Studio"));

const TAB_ICONS: Record<PanelTab, LucideIcon> = {
  inspector: ScanSearch,
  world: Globe,
  stage: SunMedium,
};

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * `/experiments/nokia-emulator`: the stock v6.39 firmware on the 3D phone in a dark studio, with the
 * Inspector, World and Stage controls in a dock on the right (a bottom sheet below 760px). All of
 * it lives in this page: nothing reaches the URL (plan 32 D6).
 */
export default function NokiaEmulator() {
  const [emulator] = useState(() => new Emulator());
  useEffect(() => {
    void emulator.start();
    return () => emulator.stop();
  }, [emulator]);
  const state = useSyncExternalStore(emulator.subscribe, emulator.getState, emulator.getState);

  // A reset replaces the runtime: the stage keeps the last one's LCD until the new one is up.
  const shown = useRef<PhoneRuntime | undefined>(undefined);
  if (state.runtime !== undefined) shown.current = state.runtime;
  const runtime = shown.current;

  const [motion] = useState(() => !prefersReducedMotion());
  const [stage, setStage] = useState<StageSettings>(() => ({
    ...DEFAULT_STAGE,
    reveal: motion ? 0 : REVEAL_MS,
    float: motion,
  }));
  const changeStage = useCallback((patch: Partial<StageSettings>) => {
    stopReveal.current();
    setStage((prev) => ({ ...prev, ...patch }));
  }, []);

  // The reveal plays once as the model appears, and again from the Stage tab.
  const stopReveal = useRef<() => void>(() => {});
  const playReveal = useCallback(() => {
    stopReveal.current();
    if (!motion) {
      setStage((prev) => ({ ...prev, reveal: REVEAL_MS }));
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const reveal = Math.min(REVEAL_MS, now - start);
      setStage((prev) => ({ ...prev, reveal }));
      if (reveal < REVEAL_MS) frame = requestAnimationFrame(tick);
    });
    stopReveal.current = () => cancelAnimationFrame(frame);
  }, [motion]);
  useEffect(() => () => stopReveal.current(), []);

  const [panel, dispatch] = useReducer(panelReducer, INITIAL_PANEL, (initial) =>
    window.matchMedia(SHEET_QUERY).matches ? { ...initial, open: false } : initial,
  );

  return (
    <Dock open={panel.open}>
      <section
        aria-label="The phone"
        aria-describedby="emu-keys"
        {...stylex.props(instrumentStyles.element, styles.stage, instrumentStyles.motion)}
      >
        {runtime === undefined ? (
          <Nokia3310Sketch
            className={stylex.props(styles.sketch).className}
            fit={fitForScale(stage.scale)}
            progress={0.6}
            {...DRAWING}
          />
        ) : (
          <StageBoundary
            fallback={
              <p {...stylex.props(instrumentStyles.element, styles.error, instrumentStyles.motion)}>
                The 3D phone can't run in this browser (it needs WebGL). The panel still drives the
                firmware: its LCD text shows in the Inspector.
              </p>
            }
          >
            <Suspense
              fallback={
                <Nokia3310Sketch
                  className={stylex.props(styles.sketch).className}
                  fit={fitForScale(stage.scale)}
                  progress={0.8}
                  {...DRAWING}
                />
              }
            >
              <Studio
                emulator={emulator}
                runtime={runtime}
                stage={stage}
                backlight={state.world.backlight}
                onFormStart={playReveal}
              />
            </Suspense>
          </StageBoundary>
        )}
        <p
          id="emu-keys"
          {...stylex.props(instrumentStyles.element, styles.keys, instrumentStyles.motion)}
        >
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              Up
            </kbd>{" "}
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              Down
            </kbd>{" "}
            scroll
          </span>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              Enter
            </kbd>{" "}
            select
          </span>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              Esc
            </kbd>{" "}
            C
          </span>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              0–9
            </kbd>{" "}
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              *
            </kbd>{" "}
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              #
            </kbd>{" "}
            keypad
          </span>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            <kbd {...stylex.props(instrumentStyles.element, styles.key, instrumentStyles.motion)}>
              P
            </kbd>{" "}
            power
          </span>
        </p>
      </section>
      <Panel
        tab={panel.tab}
        open={panel.open}
        onToggle={() => dispatch({ type: "toggle" })}
        onTab={(tab) => dispatch({ type: "tab", tab })}
        onStep={(by) => dispatch({ type: "step", by })}
      >
        <TabContent value="inspector">
          <Inspector emulator={emulator} state={state} />
        </TabContent>
        <TabContent value="world">
          <WorldTab emulator={emulator} state={state} />
        </TabContent>
        <TabContent value="stage">
          <StageTab stage={stage} onChange={changeStage} onReplay={playReveal} motion={motion} />
        </TabContent>
      </Panel>
    </Dock>
  );
}

function Panel({
  tab,
  open,
  onToggle,
  onTab,
  onStep,
  children,
}: {
  tab: PanelTab;
  open: boolean;
  onToggle: () => void;
  onTab: (tab: PanelTab) => void;
  onStep: (by: 1 | -1) => void;
  children: ReactNode;
}) {
  const tabs = useRef<Partial<Record<PanelTab, HTMLButtonElement | null>>>({});
  const focusAfterStep = useRef(false);
  useEffect(() => {
    if (!focusAfterStep.current) return;
    focusAfterStep.current = false;
    tabs.current[tab]?.focus();
  }, [tab]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key] as
      | 1
      | -1
      | undefined;
    if (by === undefined) return;
    // The phone listens for the arrows too: the tab list keeps them while it has focus.
    event.preventDefault();
    event.stopPropagation();
    focusAfterStep.current = true;
    onStep(by);
  };
  return (
    <Tabs selected={tab}>
      <DockPanel aria-label="Emulator controls">
        <PanelBar>
          <TabList
            role="tablist"
            aria-label="Control panel"
            aria-orientation="horizontal"
            onKeyDown={onKeyDown}
          >
            {PANEL_TABS.map((id) => (
              <Tab
                value={id}
                key={id}
                ref={(node) => {
                  tabs.current[id] = node;
                }}
                type="button"
                role="tab"
                id={`emu-tab-${id}`}
                aria-controls="emu-tabpanel"
                title={TAB_LABELS[id]}
                onClick={() => onTab(id)}
              >
                <Icon icon={TAB_ICONS[id]} />
                <TabLabel>{TAB_LABELS[id]}</TabLabel>
              </Tab>
            ))}
          </TabList>
          <IconButton
            type="button"
            style={panelToggleStyle}
            aria-expanded={open}
            aria-controls="emu-tabpanel"
            aria-label={open ? "Collapse the panel" : "Expand the panel"}
            title={open ? "Collapse" : "Expand"}
            onClick={onToggle}
          >
            <Icon icon={open ? PanelRightClose : PanelRightOpen} />
          </IconButton>
        </PanelBar>
        <TabPanel>{children}</TabPanel>
      </DockPanel>
    </Tabs>
  );
}
