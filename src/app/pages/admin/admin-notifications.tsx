import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Send } from "lucide-react";
import { apiClient } from "../../lib/api-client";

type UserOption = {
  id: string;
  displayName?: string;
  email?: string;
  role?: string;
};

export function AdminNotifications() {
  const [recipients, setRecipients] = useState("all");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [testTo, setTestTo] = useState("");
  const [statusInfo, setStatusInfo] = useState<string>("");
  const [students, setStudents] = useState<UserOption[]>([]);
  const [instructors, setInstructors] = useState<UserOption[]>([]);
  const [selectedRole, setSelectedRole] = useState<"students" | "instructors">("students");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const [studentsData, instructorsData] = await Promise.all([
          apiClient.get("/users/students"),
          apiClient.get("/users/instructors"),
        ]);
        setStudents(Array.isArray(studentsData) ? studentsData : []);
        setInstructors(Array.isArray(instructorsData) ? instructorsData : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load users");
      }
    };

    loadUsers();
  }, []);

  const selectableUsers = useMemo(
    () => (selectedRole === "students" ? students : instructors),
    [selectedRole, students, instructors],
  );

  const toggleUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSend = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult("");

    try {
      if (recipients === "selected" && selectedUserIds.length === 0) {
        setError("Select at least one user");
        setLoading(false);
        return;
      }

      const response = await apiClient.post("/notifications/send", {
        recipients,
        subject,
        message,
        recipientUserIds: recipients === "selected" ? selectedUserIds : undefined,
        recipientRole: recipients === "selected" ? selectedRole : undefined,
      });

      if (response?.skipped) {
        setResult(response?.guidance || "Bulk send skipped while onboarding sender is configured. Use Send Test.");
      } else {
        setResult(`Email task completed. Sent: ${response?.sent ?? 0}, Failed: ${response?.failed ?? 0}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckStatus = async () => {
    try {
      setError("");
      const status = await apiClient.get("/notifications/status");
      setStatusInfo(
        `API Key Loaded: ${status?.apiKeyLoaded ? "Yes" : "No"} | Key: ${status?.apiKeyPrefix || "-"} | Configured From: ${status?.configuredFrom || "-"} | Effective From: ${status?.effectiveFrom || "-"}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch status");
    }
  };

  const handleTestEmail = async () => {
    if (!testTo) {
      setError("Enter test recipient email");
      return;
    }
    try {
      setLoading(true);
      setError("");
      const response = await apiClient.post("/notifications/test", {
        to: testTo,
        subject: subject || "LMS Test Email",
        message: message || "This is a test email from LMS.",
      });
      setResult(`Test sent. Provider ID: ${response?.result?.id || "n/a"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send test email");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout role="admin">
      <div className="p-8 space-y-8">
        <div>
          <h1 className="text-3xl mb-2">Email Notifications</h1>
          <p className="text-muted-foreground">Send notifications to students and instructors</p>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
          <h3 className="text-lg mb-6">Compose Email</h3>
          <form className="space-y-6" onSubmit={handleSend}>
            <div className="space-y-2">
              <label className="text-sm">Recipients</label>
              <select
                className="w-full h-11 px-4 rounded-lg border border-border bg-input-background"
                value={recipients}
                onChange={(event) => {
                  const nextRecipients = event.target.value;
                  setRecipients(nextRecipients);
                  if (nextRecipients !== "selected") {
                    setSelectedUserIds([]);
                  }
                }}
              >
                <option value="all">All Users</option>
                <option value="students">All Students</option>
                <option value="instructors">All Instructors</option>
                <option value="selected">Selected Users</option>
              </select>
            </div>

            {recipients === "selected" && (
              <div className="space-y-3 rounded-lg border border-border p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-1">
                    <label className="text-sm">Select User Type</label>
                    <select
                      className="h-10 px-3 rounded-lg border border-border bg-input-background"
                      value={selectedRole}
                      onChange={(event) => {
                        const nextRole = event.target.value as "students" | "instructors";
                        setSelectedRole(nextRole);
                        setSelectedUserIds([]);
                      }}
                    >
                      <option value="students">Students</option>
                      <option value="instructors">Instructors</option>
                    </select>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedUserIds(selectableUsers.map((user) => user.id))}
                    >
                      Select All
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setSelectedUserIds([])}>
                      Clear
                    </Button>
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                  {selectableUsers.length === 0 ? (
                    <p className="p-3 text-sm text-muted-foreground">No users found</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {selectableUsers.map((user) => {
                        const checked = selectedUserIds.includes(user.id);
                        return (
                          <label key={user.id} className="flex cursor-pointer items-center gap-3 p-3 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleUser(user.id)}
                            />
                            <span>
                              {user.displayName || "Unnamed"} ({user.email || "No email"})
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <p className="text-xs text-muted-foreground">Selected: {selectedUserIds.length}</p>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-sm">Subject</label>
              <Input
                placeholder="Enter email subject"
                className="h-11"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm">Message</label>
              <textarea
                placeholder="Enter email message"
                className="w-full h-40 px-4 py-3 rounded-lg border border-border bg-input-background resize-none"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                required
              />
            </div>

            <div className="flex gap-4">
              <Button className="gap-2" type="submit" disabled={loading}>
                <Send className="w-4 h-4" />
                {loading ? "Sending..." : "Send Email"}
              </Button>
              <Button type="button" variant="outline" onClick={handleCheckStatus}>
                Check Resend Status
              </Button>
              <Input
                type="email"
                placeholder="test@domain.com"
                value={testTo}
                onChange={(event) => setTestTo(event.target.value)}
              />
              <Button type="button" variant="outline" disabled={loading} onClick={handleTestEmail}>
                Send Test
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  setSubject("");
                  setMessage("");
                  setResult("Draft cleared");
                }}
              >
                Clear Draft
              </Button>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            {result && <p className="text-sm text-green-600">{result}</p>}
            {statusInfo && <p className="text-sm text-muted-foreground">{statusInfo}</p>}
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
