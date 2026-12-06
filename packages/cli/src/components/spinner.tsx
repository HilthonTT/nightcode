import { useEffect, useState } from "react";

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const FRAME_MS = 80;

/** A one-character activity indicator. */
export function Spinner({ color }: { color: string }) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setFrame((f) => (f + 1) % FRAMES.length),
      FRAME_MS,
    );
    timer.unref?.();
    return () => clearInterval(timer);
  }, []);

  return (
    <text selectable={false} fg={color}>
      {FRAMES[frame]}
    </text>
  );
}
