import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { apiClient } from "../../lib/api-client";

type Question = {
  id: string;
  question: string;
  options: string[];
};

export function StudentQuiz() {
  const { id } = useParams();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ scorePercent: number } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        if (!id) return;
        const data = await apiClient.get(`/quizzes/${id}/questions`);
        const list = Array.isArray(data) ? data : [];
        setQuestions(list);
        setAnswers(new Array(list.length).fill(-1));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load quiz");
      }
    };

    load();
  }, [id]);

  const canSubmit = useMemo(() => answers.length > 0 && answers.every((value) => value >= 0), [answers]);

  const submit = async () => {
    try {
      if (!id) return;
      setLoading(true);
      setError("");
      const response = await apiClient.post(`/quizzes/${id}/attempt`, { answers });
      setResult(response || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit quiz");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Quiz</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}

        {questions.map((q, qIndex) => (
          <div key={q.id} className="bg-card border border-border rounded-lg p-4 space-y-3">
            <p className="font-medium">{qIndex + 1}. {q.question}</p>
            <div className="space-y-2">
              {q.options.map((option, optionIndex) => (
                <button
                  key={optionIndex}
                  type="button"
                  className={`w-full text-left p-2 rounded border ${answers[qIndex] === optionIndex ? "border-primary" : "border-border"}`}
                  onClick={() => {
                    const updated = [...answers];
                    updated[qIndex] = optionIndex;
                    setAnswers(updated);
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        ))}

        <Button disabled={!canSubmit || loading} onClick={submit}>
          {loading ? "Submitting..." : "Submit Quiz"}
        </Button>

        {result && <p className="text-sm text-green-600">Score: {result.scorePercent}%</p>}
      </div>
    </DashboardLayout>
  );
}
