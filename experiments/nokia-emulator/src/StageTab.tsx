import * as stylex from "@stylexjs/stylex";
import { instrumentStyles } from "@hellotimber/instrument-ui/controls/instrument";
import { IconButton } from "@hellotimber/instrument-ui/controls/Button";
import { Hint } from "@hellotimber/instrument-ui/controls/Hint";
import { Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { REVEAL_MS } from "@hellotimber/browser-phone/reveal";
import { Icon } from "@hellotimber/instrument-ui/controls/Icon";
import { Knob } from "@hellotimber/instrument-ui/controls/Knob";
import { Section } from "@hellotimber/instrument-ui/controls/Section";
import { Slider } from "@hellotimber/instrument-ui/controls/Slider";
import { Toggle } from "@hellotimber/instrument-ui/controls/Toggle";
import {
  DEFAULT_STAGE,
  LIGHT_ANGLE,
  LIGHT_INTENSITY,
  ROTATION,
  SCALE,
  TILT,
  type StageSettings,
} from "./stage-settings";

const styles = stylex.create({
  knobs: {
    display: "flex",
    gap: "18px",
  },
});

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

export function StageTab({
  stage,
  onChange,
  onReplay,
  motion,
}: {
  stage: StageSettings;
  onChange: (patch: Partial<StageSettings>) => void;
  onReplay: () => void;
  /** False under reduced motion: the float stays off. */
  motion: boolean;
}) {
  const [open, setOpen] = useState({
    light: true,
    lighting: true,
    position: true,
    reveal: true,
    size: true,
  });
  const toggle = (key: keyof typeof open) => () =>
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  const viewMoved = stage.yaw !== DEFAULT_STAGE.yaw || stage.pitch !== DEFAULT_STAGE.pitch;
  const lightingMoved = stage.tilt.x !== 0 || stage.tilt.y !== 0;
  return (
    <>
      <Section title="Key light" open={open.light} onToggle={toggle("light")}>
        <div {...stylex.props(instrumentStyles.element, styles.knobs, instrumentStyles.motion)}>
          <Knob
            label="Bearing"
            value={stage.lightAngle}
            min={LIGHT_ANGLE.min}
            max={LIGHT_ANGLE.max}
            step={5}
            format={signed}
            unit="°"
            onChange={(lightAngle) => onChange({ lightAngle })}
          />
          <Knob
            label="Intensity"
            value={stage.lightIntensity}
            min={LIGHT_INTENSITY.min}
            max={LIGHT_INTENSITY.max}
            step={0.05}
            format={(v) => v.toFixed(2)}
            unit="×"
            onChange={(lightIntensity) => onChange({ lightIntensity })}
          />
        </div>
        <Hint>A rim light sits opposite the key; a warm bounce comes off the floor.</Hint>
      </Section>

      <Section
        title="Lighting"
        open={open.lighting}
        onToggle={toggle("lighting")}
        actions={
          <IconButton
            type="button"
            aria-label="Reset lighting position"
            title="Reset lighting position"
            disabled={!lightingMoved}
            onClick={() => onChange({ tilt: DEFAULT_STAGE.tilt })}
          >
            <Icon icon={RotateCcw} />
          </IconButton>
        }
      >
        <div {...stylex.props(instrumentStyles.element, styles.knobs, instrumentStyles.motion)}>
          <Knob
            label="Horizontal angle"
            value={stage.tilt.x}
            min={TILT.min}
            max={TILT.max}
            format={signed}
            unit="°"
            onChange={(x) => onChange({ tilt: { ...stage.tilt, x } })}
          />
          <Knob
            label="Vertical angle"
            value={stage.tilt.y}
            min={TILT.min}
            max={TILT.max}
            format={signed}
            unit="°"
            onChange={(y) => onChange({ tilt: { ...stage.tilt, y } })}
          />
        </div>
      </Section>

      <Section
        title="Position"
        open={open.position}
        onToggle={toggle("position")}
        actions={
          <IconButton
            type="button"
            aria-label="Reset phone position"
            title="Reset phone position"
            disabled={!viewMoved}
            onClick={() => onChange({ yaw: DEFAULT_STAGE.yaw, pitch: DEFAULT_STAGE.pitch })}
          >
            <Icon icon={RotateCcw} />
          </IconButton>
        }
      >
        <div {...stylex.props(instrumentStyles.element, styles.knobs, instrumentStyles.motion)}>
          <Knob
            label="Horizontal rotation"
            value={stage.yaw}
            min={ROTATION.min}
            max={ROTATION.max}
            format={signed}
            unit="°"
            onChange={(yaw) => onChange({ yaw })}
          />
          <Knob
            label="Vertical rotation"
            value={stage.pitch}
            min={ROTATION.min}
            max={ROTATION.max}
            format={signed}
            unit="°"
            onChange={(pitch) => onChange({ pitch })}
          />
        </div>
        <Toggle
          label={motion ? "Idle float" : "Idle float (reduced motion)"}
          checked={stage.float && motion}
          disabled={!motion}
          onChange={(float) => onChange({ float })}
        />
      </Section>

      <Section
        title="Reveal"
        open={open.reveal}
        onToggle={toggle("reveal")}
        actions={
          <IconButton type="button" aria-label="Play the reveal" title="Play" onClick={onReplay}>
            <Icon icon={Play} />
          </IconButton>
        }
      >
        <Slider
          label="Sketch to 3D"
          value={Math.round(stage.reveal)}
          min={0}
          max={REVEAL_MS}
          step={10}
          unit="ms"
          onChange={(reveal) => onChange({ reveal })}
        />
        <Hint>The home page's entrance: the drawing wipes into the model as it leaps.</Hint>
      </Section>

      <Section title="Size" open={open.size} onToggle={toggle("size")}>
        <Slider
          label="Phone scale"
          value={stage.scale}
          min={SCALE.min}
          max={SCALE.max}
          unit="%"
          onChange={(scale) => onChange({ scale })}
        />
      </Section>
    </>
  );
}
