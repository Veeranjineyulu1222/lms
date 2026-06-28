import { useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { MessageCircle, Send, X } from "lucide-react";
import { Button } from "./ui/button";
import { apiClient } from "../lib/api-client";
import { toast } from "sonner";

type ChatMode = "explain" | "summary" | "doubt";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

const modeOptions: Array<{ value: ChatMode; label: string }> = [
  { value: "doubt", label: "Ask doubt" },
  { value: "explain", label: "Explain" },
  { value: "summary", label: "Summarize" },
];

const getCourseIdFromPath = (pathname: string) => {
  const parts = pathname.split("/").filter(Boolean);
  const courseIndex = parts.findIndex((part) => part === "courses");
  if (courseIndex >= 0 && parts[courseIndex + 1]) {
    return parts[courseIndex + 1];
  }
  return "";
};

export function StudentChatbotWidget() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ChatMode>("doubt");
  const [chatInput, setChatInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const currentVideoId = searchParams.get("videoId") || "";
  const currentCourseId = useMemo(() => getCourseIdFromPath(location.pathname), [location.pathname]);

  const submitChat = async () => {
    const question = chatInput.trim();
    if (!question || loading) return;

    setLoading(true);
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setChatInput("");

    try {
      const response = await apiClient.post("/chat", {
        userQuery: question,
        mode,
        videoId: currentVideoId || undefined,
        courseId: currentCourseId || undefined,
      });

      const contextSuffix = response?.usedTranscriptContext
        ? `\n\n(Context: ${response?.contextSource || "video transcript"})`
        : "";

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `${String(response?.answer ?? "No response returned.")}${contextSuffix}`,
        },
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Chat request failed";
      toast.error(message);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Unable to answer right now: ${message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h3 className="text-sm font-medium">AI Study Assistant</h3>
            <button
              type="button"
              className="rounded p-1 hover:bg-accent"
              onClick={() => setOpen(false)}
              aria-label="Close chatbot"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-border px-3 py-2">
            {modeOptions.map((option) => (
              <Button
                key={option.value}
                type="button"
                variant={mode === option.value ? "default" : "outline"}
                size="sm"
                onClick={() => setMode(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>

          <div className="max-h-72 space-y-3 overflow-y-auto p-3">
            {messages.map((message, index) => (
              <div key={`${message.role}-${index}`} className="space-y-1">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{message.role}</p>
                <p className="text-sm whitespace-pre-wrap">{message.text}</p>
              </div>
            ))}
            {!messages.length && (
              <p className="text-sm text-muted-foreground">
                Ask questions about your course. If you are watching a video, answers will use transcript context.
              </p>
            )}
            {loading && <p className="text-sm text-muted-foreground">Thinking...</p>}
          </div>

          <div className="border-t border-border p-3">
            <div className="flex items-end gap-2">
              <textarea
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                placeholder="Type your question"
                rows={2}
                className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <Button type="button" size="icon" onClick={() => void submitChat()} disabled={loading}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-6 right-6 z-50 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105"
        aria-label="Open chatbot"
      >
        <MessageCircle className="h-6 w-6" />
      </button>
    </>
  );
}
