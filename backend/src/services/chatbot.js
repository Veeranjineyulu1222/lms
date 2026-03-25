import { env } from "../config/env.js";

const MODE_INSTRUCTIONS = {
  explain: "Explain in simple words with practical examples from the transcript context.",
  summary: "Summarize clearly in concise bullet points with key takeaways only.",
  doubt: "Answer directly and briefly. If unsure from transcript context, say what is missing.",
};

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "what",
  "when",
  "where",
  "why",
  "how",
  "from",
  "are",
  "was",
  "were",
  "you",
  "your",
  "about",
  "into",
  "have",
  "has",
  "had",
  "can",
  "could",
  "would",
  "should",
  "video",
]);

const tokenize = (value = "") =>
  value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 3 && !STOPWORDS.has(item));

const selectRelevantTranscriptContext = (transcript, userQuery) => {
  if (!transcript) {
    return "";
  }

  const segments = Array.isArray(transcript.segments) ? transcript.segments : [];
  if (!segments.length) {
    return String(transcript.fullText ?? "").slice(0, 6000);
  }

  const keywords = tokenize(userQuery);
  if (!keywords.length) {
    return segments
      .slice(0, 20)
      .map((segment) => `${Number(segment.startTime ?? 0).toFixed(1)}s: ${segment.text}`)
      .join("\n");
  }

  const hits = segments.filter((segment) => {
    const text = String(segment.text ?? "").toLowerCase();
    return keywords.some((keyword) => text.includes(keyword));
  });

  const selected = hits.length ? hits.slice(0, 30) : segments.slice(0, 20);

  return selected
    .map((segment) => `${Number(segment.startTime ?? 0).toFixed(1)}s: ${segment.text}`)
    .join("\n")
    .slice(0, 7000);
};

const buildMessages = ({ mode, userQuery, transcriptContext, hasTranscript }) => {
  const modeInstruction = MODE_INSTRUCTIONS[mode] ?? MODE_INSTRUCTIONS.doubt;

  return [
    {
      role: "system",
      content: [
        "You are an LMS assistant. Keep answers concise and useful.",
        modeInstruction,
        "If transcript context is provided, prioritize it over generic knowledge.",
        "If context is insufficient, clearly state that and ask for a clearer question.",
      ].join(" "),
    },
    {
      role: "user",
      content: hasTranscript
        ? `Transcript Context:\n${transcriptContext}\n\nQuestion:\n${userQuery}`
        : `No transcript context provided.\n\nQuestion:\n${userQuery}`,
    },
  ];
};

export const askGroqWithTranscript = async ({ userQuery, mode, transcript }) => {
  if (!env.groqApiKey) {
    throw new Error("GROQ_API_KEY is not configured");
  }

  const transcriptContext = selectRelevantTranscriptContext(transcript, userQuery);
  const hasTranscript = Boolean(transcriptContext);

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.groqApiKey}`,
    },
    body: JSON.stringify({
      model: env.groqModel,
      messages: buildMessages({ mode, userQuery, transcriptContext, hasTranscript }),
      temperature: 0.3,
      max_tokens: 500,
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Groq request failed (${response.status}): ${body}`);
  }

  const data = await response.json();
  const answer = data?.choices?.[0]?.message?.content;

  return {
    answer: typeof answer === "string" ? answer.trim() : "",
    usedTranscriptContext: hasTranscript,
  };
};
