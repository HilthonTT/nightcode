import { describe, expect, test } from "bun:test";
import type { UIMessage } from "ai";
import {
  closeOpenToolCalls,
  countSteps,
  INTERRUPTED_TOOL_ERROR,
} from "../src/lib/chat-messages";

const assistant = (parts: unknown[]): UIMessage =>
  ({ id: "a1", role: "assistant", parts }) as UIMessage;

describe("closeOpenToolCalls", () => {
  test("turns a call waiting for its result into an error result", () => {
    const message = assistant([
      { type: "step-start" },
      { type: "text", text: "Let me look" },
      {
        type: "tool-readFile",
        toolCallId: "c1",
        state: "input-available",
        input: { path: "a.ts" },
      },
    ]);
    expect(closeOpenToolCalls(message).parts[2]).toEqual({
      type: "tool-readFile",
      toolCallId: "c1",
      state: "output-error",
      input: { path: "a.ts" },
      errorText: INTERRUPTED_TOOL_ERROR,
    });
  });

  test("drops a half-streamed call and keeps finished ones", () => {
    const done = {
      type: "tool-bash",
      toolCallId: "c1",
      state: "output-available",
      input: { command: "ls" },
      output: { stdout: "" },
    };
    const message = assistant([
      done,
      { type: "tool-bash", toolCallId: "c2", state: "input-streaming" },
    ]);
    expect(closeOpenToolCalls(message).parts).toEqual([done] as never);
  });

  test("leaves complete and user messages untouched", () => {
    const complete = assistant([{ type: "text", text: "Done" }]);
    expect(closeOpenToolCalls(complete)).toBe(complete);
    const user = { id: "u1", role: "user", parts: [] } as UIMessage;
    expect(closeOpenToolCalls(user)).toBe(user);
  });
});

describe("countSteps", () => {
  test("gives each step of a continued message its own number", () => {
    expect(countSteps(assistant([]))).toBe(1);
    expect(
      countSteps(
        assistant([
          { type: "step-start" },
          { type: "text", text: "a" },
          { type: "step-start" },
        ]),
      ),
    ).toBe(2);
  });
});
