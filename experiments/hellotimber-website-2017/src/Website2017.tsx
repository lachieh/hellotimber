import * as stylex from "@stylexjs/stylex";
import { instrument } from "@hellotimber/instrument-ui/tokens.stylex";
import { instrumentStyles } from "@hellotimber/instrument-ui/controls/instrument";
import { NumberText } from "@hellotimber/instrument-ui/controls/Readout";
import { Dock, Panel, PanelBar, PanelBody } from "@hellotimber/instrument-ui/controls/Dock";
import { Field, FieldInput } from "@hellotimber/instrument-ui/controls/Field";
import { Hint } from "@hellotimber/instrument-ui/controls/Hint";
import { IconButton } from "@hellotimber/instrument-ui/controls/Button";
import { PanelRightClose, PanelRightOpen, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@hellotimber/instrument-ui/controls/Icon";
import { Section } from "@hellotimber/instrument-ui/controls/Section";
import { Slider } from "@hellotimber/instrument-ui/controls/Slider";
import type { ExperimentRouter } from "@hellotimber/experiments";
import { createCanvas2017 } from "./canvas";
import { DEFAULT_2017, type Settings2017 } from "./model";

const styles = stylex.create({
  stage: {
    position: "relative",
    minWidth: "0",
    minHeight: "0",
    overflow: "hidden",
    backgroundColor: "#0000ff",
  },
  canvas: {
    display: "block",
    width: "100%",
    height: "100%",
    touchAction: "none",
  },
  title: {
    display: "flex",
    flex: "1",
    alignItems: "center",
    gap: "7px",
    paddingLeft: "4px",
    fontWeight: 500,
  },
  color: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: instrument.text2,
  },
  colorLabel: {
    flex: "1",
  },
  colorInput: {
    width: "28px",
    height: "24px",
    paddingTop: "2px",
    paddingRight: "2px",
    paddingBottom: "2px",
    paddingLeft: "2px",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: instrument.lineStrong,
    borderRadius: "3px",
    backgroundColor: instrument.bg,
    cursor: "pointer",
  },
});

export function Website2017({ router }: { router: ExperimentRouter<"/" | "/canvas"> }) {
  const [settings, setSettings] = useState<Settings2017>({ ...DEFAULT_2017 });
  const panel = useSyncExternalStore(router.subscribe, () => router.match.route === "/");
  const [open, setOpen] = useState({ circles: true, pointer: true, palette: true, text: true });
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createCanvas2017>>(undefined);
  useEffect(() => {
    if (!canvas.current) return;
    const mounted = createCanvas2017(canvas.current, DEFAULT_2017);
    scene.current = mounted;
    return () => {
      mounted?.dispose();
      scene.current = undefined;
    };
  }, []);
  useEffect(() => scene.current?.update(settings), [settings]);
  const change = (patch: Partial<Settings2017>) =>
    setSettings((current) => ({ ...current, ...patch }));
  const toggle = (key: keyof typeof open) => () =>
    setOpen((current) => ({ ...current, [key]: !current[key] }));

  return (
    <Dock open={panel}>
      <div {...stylex.props(instrumentStyles.element, styles.stage, instrumentStyles.motion)}>
        <canvas
          ref={canvas}
          role="img"
          aria-label={`${settings.text}. Move your pointer or drag to swell the circles.`}
          {...stylex.props(instrumentStyles.element, styles.canvas, instrumentStyles.motion)}
        >
          {settings.text} — white circles on a blue canvas that swell towards your pointer.
        </canvas>
      </div>
      <Panel aria-label="2017 canvas controls">
        <PanelBar>
          <IconButton
            type="button"
            aria-label={panel ? "Hide controls" : "Show controls"}
            aria-expanded={panel}
            aria-controls="website-2017-controls"
            onClick={() => router.navigate({ to: panel ? "/canvas" : "/" })}
          >
            <Icon icon={panel ? PanelRightClose : PanelRightOpen} />
          </IconButton>
          {panel && (
            <>
              <span
                {...stylex.props(instrumentStyles.element, styles.title, instrumentStyles.motion)}
              >
                <Icon icon={SlidersHorizontal} />
                Canvas
              </span>
              <IconButton
                type="button"
                aria-label="Reset to 2017"
                title="Reset to 2017"
                onClick={() => setSettings({ ...DEFAULT_2017 })}
              >
                <Icon icon={RotateCcw} />
              </IconButton>
            </>
          )}
        </PanelBar>
        <PanelBody id="website-2017-controls">
          <Section title="Circles" open={open.circles} onToggle={toggle("circles")}>
            <Slider
              label="Density"
              value={settings.density}
              min={0}
              max={3}
              step={0.1}
              unit="×"
              format={(v) => v.toFixed(1)}
              onChange={(density) => change({ density })}
            />
            <Slider
              label="Base radius"
              value={settings.minRadius}
              min={0}
              max={settings.maxRadius}
              unit="px"
              onChange={(minRadius) => change({ minRadius })}
            />
            <Slider
              label="Maximum radius"
              value={settings.maxRadius}
              min={1}
              max={150}
              unit="px"
              onChange={(maxRadius) =>
                change({ maxRadius, minRadius: Math.min(settings.minRadius, maxRadius) })
              }
            />
            <Slider
              label="Drift speed"
              value={settings.speed}
              min={0}
              max={3}
              step={0.1}
              unit="×"
              format={(v) => v.toFixed(1)}
              onChange={(speed) => change({ speed })}
            />
            <Hint>
              The 2017 density scales with the square root of the canvas area. Drift pauses when
              reduced motion is enabled.
            </Hint>
          </Section>
          <Section title="Pointer response" open={open.pointer} onToggle={toggle("pointer")}>
            <Slider
              label="Reach"
              value={settings.falloff}
              min={50}
              max={600}
              unit="px"
              onChange={(falloff) => change({ falloff })}
            />
            <Slider
              label="Falloff curve"
              value={settings.easing}
              min={1}
              max={5}
              step={0.1}
              format={(v) => v.toFixed(1)}
              onChange={(easing) => change({ easing })}
            />
            <Hint>
              Circles swell as the pointer approaches. The original uses a quadratic curve (2.0).
            </Hint>
          </Section>
          <Section title="Palette" open={open.palette} onToggle={toggle("palette")}>
            <Color
              label="Background"
              value={settings.background}
              onChange={(background) => change({ background })}
            />
            <Color
              label="Circles"
              value={settings.circleColor}
              onChange={(circleColor) => change({ circleColor })}
            />
            <Color
              label="Lettering"
              value={settings.textColor}
              onChange={(textColor) => change({ textColor })}
            />
          </Section>
          <Section title="Text" open={open.text} onToggle={toggle("text")}>
            <Field>
              <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
                Lettering
              </span>
              <FieldInput
                value={settings.text}
                onChange={(event) => change({ text: event.currentTarget.value })}
              />
            </Field>
            <Slider
              label="Text size"
              value={settings.textSize}
              min={20}
              max={400}
              unit="px"
              onChange={(textSize) => change({ textSize })}
            />
          </Section>
        </PanelBody>
      </Panel>
    </Dock>
  );
}

function Color({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label {...stylex.props(instrumentStyles.element, styles.color, instrumentStyles.motion)}>
      <span {...stylex.props(instrumentStyles.element, styles.colorLabel, instrumentStyles.motion)}>
        {label}
      </span>
      <NumberText>{value}</NumberText>
      <input
        type="color"
        aria-label={`${label} color`}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        {...stylex.props(
          instrumentStyles.element,
          instrumentStyles.focus,
          styles.colorInput,
          instrumentStyles.motion,
        )}
      />
    </label>
  );
}
