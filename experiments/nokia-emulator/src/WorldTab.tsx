import * as stylex from "@stylexjs/stylex";
import { instrumentStyles } from "@hellotimber/instrument-ui/controls/instrument";
import {
  Field,
  FieldCount,
  FieldForm,
  FieldInput,
  FieldTextarea,
} from "@hellotimber/instrument-ui/controls/Field";
import { Button, ButtonRow } from "@hellotimber/instrument-ui/controls/Button";
import { Hint } from "@hellotimber/instrument-ui/controls/Hint";
import { Led, Readout, Readouts } from "@hellotimber/instrument-ui/controls/Readout";
import { HardDrive, MessageSquare, Phone, PhoneOff, RotateCcw } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { hostClock } from "@hellotimber/browser-phone/host-clock";
import { updateSettings, useSettings } from "@hellotimber/browser-phone/settings";
import { Icon } from "@hellotimber/instrument-ui/controls/Icon";
import { Section } from "@hellotimber/instrument-ui/controls/Section";
import { Segmented } from "@hellotimber/instrument-ui/controls/Segmented";
import { Slider } from "@hellotimber/instrument-ui/controls/Slider";
import { Toggle } from "@hellotimber/instrument-ui/controls/Toggle";
import { useLive } from "./live";
import type { Emulator, EmulatorState } from "./emulator";
import {
  batteryBars,
  formatOffset,
  OFFSET_MINUTES,
  shiftedDate,
  SIGNAL_DBM,
  signalBars,
  type BacklightMode,
} from "./world";

const BACKLIGHT: readonly { value: BacklightMode; label: string }[] = [
  { value: "auto", label: "Firmware" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

/** How long Reset EEPROM stays armed for its confirmation. */
const CONFIRM_MS = 5000;

export function WorldTab({ emulator, state }: { emulator: Emulator; state: EmulatorState }) {
  const [open, setOpen] = useState({
    power: true,
    radio: true,
    clock: true,
    network: true,
    eeprom: true,
  });
  const toggle = (key: keyof typeof open) => () =>
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  const { world } = state;
  const settings = useSettings();
  const live = useLive(state.runtime);
  const running = state.status === "running";
  return (
    <>
      <Section title="Power and sound" open={open.power} onToggle={toggle("power")}>
        <Toggle
          label="Sound"
          checked={!settings.muted}
          onChange={(on) => {
            updateSettings({ muted: !on });
            emulator.log("world", on ? "Sound on" : "Sound muted");
          }}
        />
        <Segmented
          label="Backlight"
          options={BACKLIGHT}
          value={world.backlight}
          onChange={(backlight) => emulator.setWorld({ backlight })}
        />
        <Readouts>
          <Readout label="Firmware display LED" value={live.display ? "lit" : "dark"}>
            <Led on={live.display} label="Firmware display LED" />
          </Readout>
          <Readout label="Firmware keypad LED" value={live.keypad ? "lit" : "dark"}>
            <Led on={live.keypad} label="Firmware keypad LED" />
          </Readout>
        </Readouts>
      </Section>

      <Section title="Battery and signal" open={open.radio} onToggle={toggle("radio")}>
        <Slider
          label="Battery"
          value={world.batteryPercent}
          min={0}
          max={100}
          unit="%"
          warn={batteryBars(world.batteryPercent) === 0}
          onChange={(batteryPercent) => emulator.setWorld({ batteryPercent })}
        />
        <Slider
          label="Signal"
          value={world.signalDbm}
          min={SIGNAL_DBM.min}
          max={SIGNAL_DBM.max}
          unit="dBm"
          warn={signalBars(world.signalDbm) === 0}
          onChange={(signalDbm) => emulator.setWorld({ signalDbm })}
        />
        <Readouts>
          <Readout
            label="Battery ladder"
            value={`${batteryBars(world.batteryPercent)}/4`}
            unit="bars"
          />
          <Readout label="Signal ladder" value={`${signalBars(world.signalDbm)}/4`} unit="bars" />
        </Readouts>
        <Hint>Standby draws the ladders; other screens keep the captured full bars.</Hint>
      </Section>

      <Section title="Clock" open={open.clock} onToggle={toggle("clock")}>
        <Slider
          label="Offset from host"
          value={world.offsetMinutes}
          min={OFFSET_MINUTES.min}
          max={OFFSET_MINUTES.max}
          step={5}
          format={formatOffset}
          unit="h:mm"
          onChange={(offsetMinutes) => emulator.setWorld({ offsetMinutes })}
          onCommit={() => emulator.commitOffset()}
        />
        <Readouts>
          <PhoneTime offsetMinutes={world.offsetMinutes} />
        </Readouts>
        <Button
          type="button"
          disabled={world.offsetMinutes === 0}
          onClick={() => {
            emulator.setWorld({ offsetMinutes: 0 });
            emulator.commitOffset();
          }}
        >
          <Icon icon={RotateCcw} />
          Match host time
        </Button>
      </Section>

      <Section title="Network" open={open.network} onToggle={toggle("network")}>
        <Network emulator={emulator} state={state} disabled={!running} />
      </Section>

      <Section title="EEPROM" open={open.eeprom} onToggle={toggle("eeprom")}>
        <ResetEeprom emulator={emulator} disabled={!running} />
      </Section>
    </>
  );
}

function PhoneTime({ offsetMinutes }: { offsetMinutes: number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <>
      <Readout label="Host time" value={hostClock()} />
      <Readout label="Phone time" value={hostClock(shiftedDate(offsetMinutes))} />
    </>
  );
}

function Network({
  emulator,
  state,
  disabled,
}: {
  emulator: Emulator;
  state: EmulatorState;
  disabled: boolean;
}) {
  const [name, setName] = useState(state.world.networkName);
  const [nameError, setNameError] = useState<string>();
  const nameErrorId = useId();
  const [from, setFrom] = useState("0412345678");
  const [text, setText] = useState("Meet at the lab at 5?");
  const [caller, setCaller] = useState("0498765432");
  const call = state.call;
  const ringing = call !== undefined && call.state !== "ended";
  return (
    <>
      <FieldForm
        onSubmit={(event) => {
          event.preventDefault();
          const error = emulator.setNetworkName(name);
          setNameError(error);
          if (error === undefined) setName(name.trim());
        }}
      >
        <Field>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            Network Name
          </span>
          <FieldInput
            autoComplete="off"
            spellCheck={false}
            value={name}
            aria-invalid={nameError !== undefined}
            aria-describedby={nameError === undefined ? undefined : nameErrorId}
            onChange={(event) => {
              setName(event.currentTarget.value);
              setNameError(undefined);
            }}
          />
        </Field>
        {nameError !== undefined && (
          <Hint id={nameErrorId} role="alert">
            {nameError}
          </Hint>
        )}
        <Button type="submit" disabled={name.trim() === state.world.networkName}>
          Apply network name
        </Button>
      </FieldForm>
      <FieldForm
        onSubmit={(event) => {
          event.preventDefault();
          emulator.incomingSms(from.trim(), text);
        }}
      >
        <Field>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>SMS from</span>
          <FieldInput
            inputMode="tel"
            autoComplete="off"
            spellCheck={false}
            value={from}
            onChange={(event) => setFrom(event.currentTarget.value)}
          />
        </Field>
        <Field>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>Text</span>
          <FieldTextarea
            rows={2}
            maxLength={160}
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
          />
          <FieldCount>{text.length}/160</FieldCount>
        </Field>
        <Button type="submit" disabled={disabled || from.trim() === ""}>
          <Icon icon={MessageSquare} />
          Deliver SMS
        </Button>
      </FieldForm>
      <FieldForm
        onSubmit={(event) => {
          event.preventDefault();
          emulator.incomingCall(caller.trim());
        }}
      >
        <Field>
          <span {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            Call from
          </span>
          <FieldInput
            inputMode="tel"
            autoComplete="off"
            spellCheck={false}
            value={caller}
            onChange={(event) => setCaller(event.currentTarget.value)}
          />
        </Field>
        <ButtonRow>
          <Button type="submit" disabled={disabled || caller.trim() === ""}>
            <Icon icon={Phone} />
            Ring
          </Button>
          <Button type="button" disabled={!ringing} onClick={() => emulator.hangUp()}>
            <Icon icon={PhoneOff} />
            Hang up
          </Button>
        </ButtonRow>
        <Readouts>
          <Readout
            label="Call"
            value={call === undefined ? "idle" : `${call.state} · ${call.number}`}
          >
            <Led on={ringing} label="Call" />
          </Readout>
        </Readouts>
      </FieldForm>
    </>
  );
}

function ResetEeprom({ emulator, disabled }: { emulator: Emulator; disabled: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <>
      <Hint>
        Settings, messages, contacts and scores live in this browser, apart from the home page
        phone. A reset switches the phone on virgin.
      </Hint>
      <ButtonRow>
        {armed ? (
          <>
            <Button
              type="button"
              warn
              autoFocus
              onClick={() => {
                setArmed(false);
                void emulator.resetEeprom();
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  event.preventDefault();
                  setArmed(false);
                }
              }}
            >
              <Icon icon={HardDrive} />
              Erase and restart
            </Button>
            <Button type="button" onClick={() => setArmed(false)}>
              Keep
            </Button>
          </>
        ) : (
          <Button type="button" disabled={disabled} onClick={() => setArmed(true)}>
            <Icon icon={HardDrive} />
            Reset EEPROM
          </Button>
        )}
      </ButtonRow>
      {armed && (
        <Hint warn role="alert">
          Erase everything the phone stored? This can't be undone.
        </Hint>
      )}
    </>
  );
}
