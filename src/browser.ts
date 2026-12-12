export type AxisMeasurement = {
  client: number;
  scroll: number;
  excess: number;
  overflow: string;
  behavior: "fits" | "spills" | "clips" | "scrolls";
};

export type LayoutMeasurement =
  | {
      target: string;
      measured: true;
      width: number;
      height: number;
      x: AxisMeasurement;
      y: AxisMeasurement;
    }
  | {
      target: string;
      measured: false;
      reason: "missing" | "detached" | "no-box";
    };

export function measureLayout(
  targets: Readonly<Record<string, HTMLElement | null>>,
): LayoutMeasurement[] {
  return Object.entries(targets).map(([target, element]): LayoutMeasurement => {
    if (!element) return { target, measured: false, reason: "missing" };
    const view = element.ownerDocument.defaultView;
    if (!element.isConnected || !view) {
      return { target, measured: false, reason: "detached" };
    }
    if (element.getClientRects().length === 0) {
      return { target, measured: false, reason: "no-box" };
    }
    const style = view.getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    return {
      target,
      measured: true,
      width: bounds.width,
      height: bounds.height,
      x: measureAxis(element.clientWidth, element.scrollWidth, style.overflowX),
      y: measureAxis(element.clientHeight, element.scrollHeight, style.overflowY),
    };
  });
}

function measureAxis(client: number, scroll: number, overflow: string): AxisMeasurement {
  const excess = Math.max(0, scroll - client);
  const behavior = excess === 0
    ? "fits"
    : overflow === "auto" || overflow === "scroll" || overflow === "overlay"
      ? "scrolls"
      : overflow === "hidden" || overflow === "clip"
        ? "clips"
        : "spills";
  return { client, scroll, excess, overflow, behavior };
}
