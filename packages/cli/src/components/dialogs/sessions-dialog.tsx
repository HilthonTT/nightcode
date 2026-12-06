import { TextAttributes } from "@opentui/core";
import { format } from "date-fns";
import type { InferResponseType } from "hono/client";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { apiClient } from "../../lib/api-client";
import { getErrorMessage } from "../../lib/http-errors";
import { useDialog, useTheme, useToast } from "../../providers";
import { DialogSearchList } from "../dialog-search-list";

type SessionSummary = InferResponseType<
  (typeof apiClient.sessions)["$get"],
  200
>[number];

const matchesTitle = (session: SessionSummary, query: string) =>
  session.title.toLowerCase().includes(query.toLowerCase());
const sessionKey = (session: SessionSummary) => session.id;

/** Past sessions from the server; picking one opens it. */
export function SessionsDialog() {
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const { close } = useDialog();
  const { show } = useToast();
  const { colors } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const res = await apiClient.sessions.$get({ query: {} });
        if (!res.ok) {
          throw new Error(await getErrorMessage(res));
        }
        const data = await res.json();
        if (!ignore) {
          setSessions(data);
        }
      } catch (error) {
        if (!ignore) {
          show({
            variant: "error",
            message:
              error instanceof Error
                ? error.message
                : "Failed to load sessions",
          });
          close();
        }
      }
    };
    void load();
    return () => {
      ignore = true;
    };
  }, [close, show]);

  if (sessions === null) {
    return (
      <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
        Loading sessions...
      </text>
    );
  }

  return (
    <DialogSearchList
      items={sessions}
      onSelect={(session) => {
        close();
        navigate(`/sessions/${session.id}`);
      }}
      filterFn={matchesTitle}
      getKey={sessionKey}
      placeholder="Search sessions"
      emptyText={sessions.length === 0 ? "No sessions yet" : "No matches"}
      renderItem={(session, isSelected) => {
        const fg = isSelected ? colors.selectionText : colors.text;
        const muted = isSelected ? colors.selectionText : colors.textMuted;
        return (
          <box flexDirection="row" width="100%" paddingX={1} gap={2}>
            <box flexGrow={1} flexShrink={1} overflow="hidden">
              <text selectable={false} fg={fg} wrapMode="none">
                {session.title}
              </text>
            </box>
            <box flexShrink={0}>
              <text selectable={false} fg={muted}>
                {format(new Date(session.createdAt), "MMM d, HH:mm")}
              </text>
            </box>
          </box>
        );
      }}
    />
  );
}
