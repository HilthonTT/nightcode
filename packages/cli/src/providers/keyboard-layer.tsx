import { useKeyboard } from "@opentui/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

/** Well-known keyboard layers, bottom to top. */
export const Layer = {
  Base: "base",
  Command: "command",
  Dialog: "dialog",
} as const;

export type LayerId = (typeof Layer)[keyof typeof Layer] | (string & {});

/** Handles ctrl+c for a layer. Return true when the key was consumed. */
export type InterruptResponder = () => boolean;

export type KeyboardLayerContextValue = {
  push: (id: LayerId, responder?: InterruptResponder) => void;
  pop: (id: LayerId) => void;
  isTopLayer: (id: LayerId) => boolean;
  setResponder: (id: LayerId, responder: InterruptResponder | null) => void;
};

const KeyboardLayerContext = createContext<KeyboardLayerContextValue | null>(
  null,
);

type KeyboardLayerProviderProps = {
  children: ReactNode;
  /** Called when ctrl+c reaches the bottom of the stack unhandled. */
  onExit: () => void;
};

/**
 * Tracks which UI layer owns the keyboard (prompt, command menu, dialog) and
 * routes ctrl+c down the stack until some layer consumes it.
 */
export function KeyboardLayerProvider({
  children,
  onExit,
}: KeyboardLayerProviderProps) {
  const [stack, setStack] = useState<LayerId[]>([Layer.Base]);
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const responders = useRef(new Map<LayerId, InterruptResponder>());

  const push = useCallback((id: LayerId, responder?: InterruptResponder) => {
    if (responder) {
      responders.current.set(id, responder);
    }
    setStack((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const pop = useCallback((id: LayerId) => {
    responders.current.delete(id);
    setStack((prev) =>
      prev.includes(id) ? prev.filter((layer) => layer !== id) : prev,
    );
  }, []);

  const setResponder = useCallback(
    (id: LayerId, responder: InterruptResponder | null) => {
      if (responder) {
        responders.current.set(id, responder);
      } else {
        responders.current.delete(id);
      }
    },
    [],
  );

  const isTopLayer = useCallback(
    (id: LayerId) => stack[stack.length - 1] === id,
    [stack],
  );

  useKeyboard((key) => {
    if (!key.ctrl || key.name !== "c") {
      return;
    }
    key.preventDefault();

    const layers = stackRef.current;
    for (let i = layers.length - 1; i >= 0; i--) {
      const responder = responders.current.get(layers[i]!);
      if (responder?.()) {
        return;
      }
    }
    onExit();
  });

  const value = useMemo(
    () => ({ push, pop, isTopLayer, setResponder }),
    [push, pop, isTopLayer, setResponder],
  );

  return (
    <KeyboardLayerContext.Provider value={value}>
      {children}
    </KeyboardLayerContext.Provider>
  );
}

export function useKeyboardLayer(): KeyboardLayerContextValue {
  const context = useContext(KeyboardLayerContext);
  if (!context) {
    throw new Error(
      "useKeyboardLayer must be used within a KeyboardLayerProvider",
    );
  }
  return context;
}
