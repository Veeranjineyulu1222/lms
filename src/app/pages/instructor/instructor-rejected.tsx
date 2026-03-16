import { Link } from "react-router";
import { Button } from "../../components/ui/button";

export function InstructorRejected() {
  return (
    <div className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-xl rounded-xl border border-border bg-card p-8 text-center space-y-4 shadow-sm">
        <h1 className="text-2xl">Instructor Request Rejected</h1>
        <p className="text-muted-foreground">
          Admin rejected your instructor request please try again
        </p>
        <div className="flex justify-center">
          <Button asChild>
            <Link to="/login">Back To Login</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
