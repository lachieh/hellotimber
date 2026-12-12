// The stock widget host (plan 14 D1): a nokia-os application that runs a small stack of widgets
// (an option list, the note it replaces itself with, a query it pushes) and paints the top one.
import { PhoneApplication } from "@heywood.dev/phone-core";
import type {
  ApplicationContext,
  MenuIndicator,
  KeyboardMap,
  PhoneApplicationSession,
  PhoneKey,
  ScreenModel,
  ShortcutLevel,
} from "@heywood.dev/phone-core";
import { Framebuffer } from "@heywood.dev/phone-screen";
import { paintWidget, type WidgetModel } from "../display/widgets";
import { attachDescription, describeWidget } from "../display/describe";

/** What a widget may do to the flow that hosts it. */
/** How Flow.back leaves the menus when it exits the flow. */
export interface BackOptions {
  readonly select?: string;
  readonly row?: "top" | "bottom";
  readonly endHolds?: boolean;
}

export interface Flow {
  /** Show `widget` above the current one; its `back()` returns here. */
  push(widget: Widget): void;
  /** Show `widget` instead of the current one (an option list becomes its `Done` note). */
  replace(widget: Widget): void;
  /**
   * Close `levels` widgets (default 1). Past the last one the flow exits to the menu, closing
   * the remaining levels there too (`back(2)` from a list opened by a submenu: two levels up),
   * and selecting the child `select` (a slug) in the level it returns to, placed on the window's
   * bottom row or, with `row: "top"`, its top row; `endHolds`: keys held now lose their long
   * press too (phone-core ExitOptions). Both are ignored when the flow does not exit.
   */
  back(levels?: number, options?: BackOptions): void;
  /**
   * Leave the menus for standby. Plan 22: with `key` (down now), standby's number entry then
   * starts with it (phone-core's `exit({ to: "standby", key })`).
   */
  standby(key?: PhoneKey): void;
  /** Switch the phone off (plan 17: the power key's Switch off!); absent outside a phone. */
  powerOff?(): void;
  /** The menu indicator for the flow's position, as the kernel reports it. */
  indicator(): MenuIndicator;
}

/**
 * One stock screen in a flow. Keys arrive on release (`onKey`); a widget that acts on key-down
 * (game keys, the Level page's ▲/▼, plan 23 D7) also declares `onKeyDown`. Ticks only reach the
 * top.
 */
export interface Widget {
  readonly keyboard?: KeyboardMap | undefined;
  render(flow: Flow): WidgetModel;
  onKey?(key: PhoneKey, flow: Flow): void;
  onKeyDown?(key: PhoneKey, flow: Flow): void;
  tick?(dtMs: number, flow: Flow): void;
  /**
   * The widget left the flow: popped by `back`, replaced, or the session ended (C held,
   * power-off, navigate). Called once; not while the widget waits below a push (plan 16: a list
   * stops its preview).
   */
  close?(): void;
  /** The widget is on top again: the screens pushed above it closed (`back`). */
  reveal?(): void;
  /**
   * The widget's options while it is a menu level to the stock shortcut (an option list): the
   * kernel then matches digits typed in the shortcut window among them (phone-core
   * `PhoneApplicationSession.shortcutLevel`). Asked of the top widget.
   */
  shortcutLevel?(flow: Flow): ShortcutLevel | undefined;
  /** Plan 22: a ring interrupted the flow (Snake II suspends its game to the game menu). */
  interrupted?(flow: Flow): void;
}

const NO_INDICATOR: MenuIndicator = { segments: [], awaitingNext: false };

/**
 * A stock leaf: a flow of widgets starting with `root()`, built afresh for every session. It
 * renders `custom` frames, repainted only when the top widget's model changes; the painter sees
 * the frame shown before (a widget's partial draws start from it, D8). A root of `undefined` is
 * no response (plan 18c: the virgin Templates): the session exits at once, nothing drawn.
 */
export class StockFlowApplication extends PhoneApplication {
  readonly #root: () => Widget | undefined;

  constructor(id: string, root: () => Widget | undefined) {
    super(id);
    this.#root = root;
    Object.freeze(this);
  }

  createSession(context: ApplicationContext): PhoneApplicationSession {
    const root = this.#root();
    if (root !== undefined) return new FlowSession(this.id, context, root);
    context.exit();
    return {
      onKey() {},
      tick() {},
      render() {
        throw new Error("A leaf with no response has nothing to show.");
      },
    };
  }
}

class FlowSession implements PhoneApplicationSession, Flow {
  readonly #appId: string;
  readonly #context: ApplicationContext;
  readonly #stack: Widget[];
  #closed = false;
  /** The model last painted (and its JSON, which decides a repaint), and its screen. */
  #shown:
    | {
        readonly model: WidgetModel;
        readonly json: string;
        readonly screen: Extract<ScreenModel, { kind: "custom" }>;
      }
    | undefined;

  constructor(appId: string, context: ApplicationContext, root: Widget) {
    this.#appId = appId;
    this.#context = context;
    this.#stack = [root];
  }

  get #top(): Widget | undefined {
    return this.#closed ? undefined : this.#stack[this.#stack.length - 1];
  }

  onKey(event: { type: "down" | "up"; key: PhoneKey }): void {
    if (event.type === "up") this.#top?.onKey?.(event.key, this);
    else this.#top?.onKeyDown?.(event.key, this);
  }

  tick(dtMs: number): void {
    this.#top?.tick?.(dtMs, this);
  }

  onInterrupted(): void {
    this.#top?.interrupted?.(this);
  }

  shortcutLevel(): ShortcutLevel | undefined {
    return this.#top?.shortcutLevel?.(this);
  }

  render(): ScreenModel {
    const top = this.#top;
    if (top === undefined && this.#shown !== undefined) return this.#shown.screen;
    if (top === undefined) throw new Error(`Stock flow ${this.#appId} has nothing to show.`);
    const model = top.render(this);
    // The kernel renders every tick: a widget that returns the model it returned before (the
    // game board between steps) skips the comparison.
    const shown = this.#shown;
    const sameKeyboard = shown?.screen.keyboard === top.keyboard;
    if (sameKeyboard && shown?.model === model) return shown.screen;
    const json = JSON.stringify(model);
    if (sameKeyboard && shown?.json === json) {
      this.#shown = { ...shown, model };
      return shown.screen;
    }
    const fb = new Framebuffer();
    paintWidget(fb, model, shown?.screen.frame.pixels);
    const frame = { width: fb.width, height: fb.height, pixels: fb.pixels };
    // Plan 30 D11: the frame's plain text, for hosts (describeStockScreen).
    attachDescription(frame, describeWidget(model));
    this.#shown = {
      model,
      json,
      screen: {
        kind: "custom",
        appId: this.#appId,
        frame,
        ...(top.keyboard === undefined ? {} : { keyboard: top.keyboard }),
      },
    };
    return this.#shown.screen;
  }

  onDeactivate(): void {
    this.#closed = true;
    this.#closeAll();
  }

  /** Closes the widgets still on the stack, top first. */
  #closeAll(): void {
    const left = this.#stack.splice(0).reverse();
    for (const widget of left) widget.close?.();
  }

  /** Paints the outgoing widget's current state first: the next one may draw over it. */
  #leaving(): void {
    if (this.#top !== undefined) this.render();
  }

  push(widget: Widget): void {
    if (this.#closed) return;
    this.#leaving();
    this.#stack.push(widget);
  }

  replace(widget: Widget): void {
    if (this.#closed) return;
    this.#leaving();
    this.#stack.pop()?.close?.();
    this.#stack.push(widget);
  }

  back(levels = 1, options: BackOptions = {}): void {
    if (this.#closed) return;
    if (!Number.isInteger(levels) || levels < 1) {
      throw new Error(`back levels must be a positive integer (received ${levels}).`);
    }
    this.#leaving();
    const popped = Math.min(levels, this.#stack.length);
    for (const widget of this.#stack.splice(this.#stack.length - popped).reverse()) {
      widget.close?.();
    }
    if (this.#stack.length > 0) {
      this.#top?.reveal?.();
      return;
    }
    const beyond = levels - popped;
    const exit = {
      ...(beyond === 0 ? {} : { levels: beyond + 1 }),
      ...(options.select === undefined ? {} : { select: options.select }),
      ...(options.row === undefined ? {} : { row: options.row }),
      ...(options.endHolds === true ? { endHolds: true } : {}),
    };
    this.#context.exit(Object.keys(exit).length === 0 ? undefined : exit);
    this.#closed = true;
  }

  standby(key?: PhoneKey): void {
    if (this.#closed) return;
    this.#context.exit(key === undefined ? { to: "standby" } : { to: "standby", key });
    this.#closed = true;
    this.#closeAll();
  }

  powerOff(): void {
    if (this.#closed) return;
    this.#context.powerOff?.();
  }

  indicator(): MenuIndicator {
    return this.#context.menuIndicator?.() ?? NO_INDICATOR;
  }
}
