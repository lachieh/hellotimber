import { PanelRightClose, PanelRightOpen, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Icon, Section, Slider } from "../nokia-emulator/controls";
import { createCanvas2017 } from "./canvas";
import { DEFAULT_2017, type Settings2017 } from "./model";
import "../nokia-emulator/emulator.css";
import "./website-2017.css";

export function Website2017() {
  const [settings, setSettings] = useState<Settings2017>({ ...DEFAULT_2017 });
  const [panel, setPanel] = useState(true);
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
    <div className="emu website-2017" data-panel={panel ? "open" : "closed"}>
      <div className="website-2017__stage">
        <canvas
          ref={canvas}
          className="website-2017__canvas"
          role="img"
          aria-label={`${settings.text}. Move your pointer or drag to swell the circles.`}
        >
          {settings.text} — white circles on a blue canvas that swell towards your pointer.
        </canvas>
      </div>
      <aside className="emu-panel" aria-label="2017 canvas controls">
        <div className="emu-panel__bar">
          <button
            type="button"
            className="emu-icon-button"
            aria-label={panel ? "Hide controls" : "Show controls"}
            aria-expanded={panel}
            aria-controls="website-2017-controls"
            onClick={() => setPanel(!panel)}
          >
            <Icon icon={panel ? PanelRightClose : PanelRightOpen} />
          </button>
          {panel && (
            <>
              <span className="website-2017__title">
                <Icon icon={SlidersHorizontal} />
                Canvas
              </span>
              <button
                type="button"
                className="emu-icon-button"
                aria-label="Reset to 2017"
                title="Reset to 2017"
                onClick={() => setSettings({ ...DEFAULT_2017 })}
              >
                <Icon icon={RotateCcw} />
              </button>
            </>
          )}
        </div>
        <div id="website-2017-controls" className="emu-panel__body" hidden={!panel}>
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
            <p className="emu-hint">
              The 2017 density scales with the square root of the canvas area. Drift pauses when
              reduced motion is enabled.
            </p>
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
            <p className="emu-hint">
              Circles swell as the pointer approaches. The original uses a quadratic curve (2.0).
            </p>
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
            <label className="emu-field">
              <span>Lettering</span>
              <input
                value={settings.text}
                onChange={(event) => change({ text: event.currentTarget.value })}
              />
            </label>
            <Slider
              label="Text size"
              value={settings.textSize}
              min={20}
              max={400}
              unit="px"
              onChange={(textSize) => change({ textSize })}
            />
          </Section>
        </div>
      </aside>
    </div>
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
    <label className="website-2017__color">
      <span>{label}</span>
      <span className="emu-num">{value}</span>
      <input
        type="color"
        aria-label={`${label} color`}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </label>
  );
}
