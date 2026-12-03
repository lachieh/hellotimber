import { advanceCircle, circleCount, circleRadius, type Circle, type Settings2017 } from "./model";

export function createCanvas2017(canvas: HTMLCanvasElement, initial: Settings2017) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ctx = context;
  let settings = initial;
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let circles: Circle[] = [];
  let pointer = { x: 0, y: 0 };
  let touchPointer: number | undefined;
  let frame: number | undefined;
  let previous: number | undefined;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function reconcileCircles() {
    const count = circleCount(width, height, settings.density);
    circles = circles.slice(0, count);
    while (circles.length < count) {
      circles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        dx: Math.random() * 2 - 1,
        dy: Math.random() * 2 - 1,
      });
    }
  }

  function draw(now: number) {
    frame = undefined;
    const elapsed = previous === undefined ? 0 : Math.min(now - previous, 100);
    previous = now;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.fillStyle = settings.background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = settings.circleColor;
    for (const circle of circles) {
      if (!reducedMotion.matches) advanceCircle(circle, width, height, settings, elapsed);
      const distance = Math.hypot(circle.x - pointer.x, circle.y - pointer.y);
      ctx.beginPath();
      ctx.arc(circle.x, circle.y, circleRadius(distance, settings), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = settings.textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 ${settings.textSize}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    ctx.fillText(settings.text, width / 2, (height * 2) / 5);
    if (!reducedMotion.matches && settings.speed > 0) schedule();
  }

  function schedule() {
    if (frame === undefined && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    for (const circle of circles) {
      circle.x *= rect.width / width;
      circle.y *= rect.height / height;
    }
    width = rect.width;
    height = rect.height;
    pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    pointer = { x: width / 2, y: (height * 2) / 5 };
    reconcileCircles();
    schedule();
  }

  function move(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    schedule();
  }

  function pointerDown(event: PointerEvent) {
    if (event.pointerType === "touch") touchPointer = event.pointerId;
    move(event);
  }

  function pointerUp(event: PointerEvent) {
    if (touchPointer === event.pointerId) touchPointer = undefined;
  }

  function orient(event: DeviceOrientationEvent) {
    if (
      touchPointer !== undefined ||
      reducedMotion.matches ||
      event.gamma === null ||
      event.beta === null
    )
      return;
    pointer = {
      x: Math.max(0, Math.min(width, pointer.x + event.gamma * (150 / 180))),
      y: Math.max(0, Math.min(height, pointer.y + event.beta * (150 / 180))),
    };
    schedule();
  }

  function motionChanged() {
    previous = undefined;
    schedule();
  }

  function visibilityChanged() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    previous = undefined;
    schedule();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  window.addEventListener("resize", resize);
  canvas.addEventListener("pointerdown", pointerDown);
  window.addEventListener("pointerup", pointerUp);
  window.addEventListener("pointercancel", pointerUp);
  window.addEventListener("deviceorientation", orient);
  canvas.addEventListener("pointermove", move);
  reducedMotion.addEventListener("change", motionChanged);
  document.addEventListener("visibilitychange", visibilityChanged);
  resize();

  return {
    update(next: Settings2017) {
      settings = next;
      previous = undefined;
      reconcileCircles();
      schedule();
    },
    dispose() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", pointerDown);
      window.removeEventListener("pointerup", pointerUp);
      window.removeEventListener("pointercancel", pointerUp);
      window.removeEventListener("deviceorientation", orient);
      canvas.removeEventListener("pointermove", move);
      reducedMotion.removeEventListener("change", motionChanged);
      document.removeEventListener("visibilitychange", visibilityChanged);
    },
  };
}
