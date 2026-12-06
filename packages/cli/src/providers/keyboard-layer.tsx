import type { KeyEvent } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** Well-known keyboard layers, bottom to top. */
export const Layer = {
  Base: "base",
  Command: "command",
  Mention: "mention",
  Approval: "approval",
  Dialog: "dialog",
} as const;

export type LayerId = (typeof Layer)[keyof typeof Layer] | (string & {});

/** Handles a key for a layer. Return true when the key was consumed. */
export type LayerKeyHandler = (key: KeyEvent) => boolean;

/** Handles ctrl+c for a layer. Return true when it was consumed. */
export type InterruptResponder = () => boolean;

export type KeyboardLayerContextValue = {
  /** Put a layer on top of the stack (no-op if it is already open). */
  push: (id: LayerId, onInterrupt?: InterruptResponder) => void;
  pop: (id: LayerId) => void;
  /** Whether `id` is the top layer, as of the last render. */
  isTopLayer: (id: LayerId) => boolean;
  setInterruptResponder: (
    id: LayerId,
    responder: InterruptResponder | null,
  ) => void;
  /** Register a key handler for a layer; returns an unregister function. */
  addKeyHandler: (id: LayerId, handler: LayerKeyHandler) => () => void;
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
 * Owns the single keyboard listener of the app. Keys go only to the handlers
 * of the top layer (prompt → command menu → dialog), so two layers can never
 * both act on one key. Ctrl+C walks down the stack until a layer consumes it.
 *
 * The stack lives in a ref so push/pop take effect for the very next key,
 * even before React re-renders; the state copy only drives rendering (focus).
 */
export function KeyboardLayerProvider({
  children,
  onExit,
}: KeyboardLayerProviderProps) {
  const stackRef = useRef<LayerId[]>([Layer.Base]);
  const [stack, setStack] = useState<readonly LayerId[]>(stackRef.current);
  const interruptResponders = useRef(new Map<LayerId, InterruptResponder>());
  const keyHandlers = useRef(new Map<LayerId, Set<LayerKeyHandler>>());

  const commit = useCallback((next: LayerId[]) => {
    stackRef.current = next;
    setStack(next);
  }, []);

  const push = useCallback(
    (id: LayerId, onInterrupt?: InterruptResponder) => {
      if (onInterrupt) {
        interruptResponders.current.set(id, onInterrupt);
      }
      if (!stackRef.current.includes(id)) {
        commit([...stackRef.current, id]);
      }
    },
    [commit],
  );

  const pop = useCallback(
    (id: LayerId) => {
      interruptResponders.current.delete(id);
      if (stackRef.current.includes(id)) {
        commit(stackRef.current.filter((layer) => layer !== id));
      }
    },
    [commit],
  );

  const setInterruptResponder = useCallback(
    (id: LayerId, responder: InterruptResponder | null) => {
      if (responder) {
        interruptResponders.current.set(id, responder);
      } else {
        interruptResponders.current.delete(id);
      }
    },
    [],
  );

  const addKeyHandler = useCallback((id: LayerId, handler: LayerKeyHandler) => {
    const handlers = keyHandlers.current.get(id) ?? new Set();
    handlers.add(handler);
    keyHandlers.current.set(id, handlers);
    return () => {
      handlers.delete(handler);
    };
  }, []);

  const isTopLayer = useCallback(
    (id: LayerId) => stack[stack.length - 1] === id,
    [stack],
  );

  useKeyboard((key) => {
    const layers = stackRef.current;

    if (key.ctrl && key.name === "c") {
      key.preventDefault();
      for (let i = layers.length - 1; i >= 0; i--) {
        if (interruptResponders.current.get(layers[i]!)?.()) {
          return;
        }
      }
      onExit();
      return;
    }

    const top = layers[layers.length - 1];
    const handlers = top ? keyHandlers.current.get(top) : undefined;
    if (!handlers) {
      return;
    }
    for (const handler of [...handlers]) {
      if (handler(key)) {
        // Stop focused inputs from also acting on the key.
        key.preventDefault();
        return;
      }
    }
  });

  const value = useMemo(
    () => ({ push, pop, isTopLayer, setInterruptResponder, addKeyHandler }),
    [push, pop, isTopLayer, setInterruptResponder, addKeyHandler],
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

/**
 * Handle keys while `layer` is the top layer. The handler always sees the
 * latest props/state; return true to consume the key.
 */
export function useLayerKeys(
  layer: LayerId,
  handler: LayerKeyHandler,
  enabled = true,
): void {
  const { addKeyHandler } = useKeyboardLayer();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    return addKeyHandler(layer, (key) => handlerRef.current(key));
  }, [addKeyHandler, layer, enabled]);
}
