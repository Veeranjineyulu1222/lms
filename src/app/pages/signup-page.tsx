import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { GraduationCap, Loader2 } from "lucide-react";
import { authService, UserRole } from "../lib/auth-service";
import { getRoleHomeRoute } from "../lib/role-route";
import { FaceAuthCapture } from "../components/face-auth-capture";
import { toast } from "sonner";
import { isFaceAuthEnabled } from "../lib/face-auth-feature";

type SignupMethod = "email" | "google";

export function SignupPage() {
  const FACE_AUTH_ENABLED = isFaceAuthEnabled();
  const navigate = useNavigate();
  const [method, setMethod] = useState<SignupMethod | null>(null);
  const [roleConfirmed, setRoleConfirmed] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSignup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!acceptedTerms) {
      setError("Please accept terms and privacy policy.");
      return;
    }

    if (FACE_AUTH_ENABLED && (!faceDescriptor || faceDescriptor.length !== 128)) {
      setError("Please capture your face before creating the account.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const user = await authService.signUpWithEmail({
        email,
        password,
        firstName,
        lastName,
        role,
        descriptor: FACE_AUTH_ENABLED ? (faceDescriptor ?? undefined) : undefined,
      });
      toast.success("Account created successfully");
      navigate(getRoleHomeRoute(user.role, user.status));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Signup failed";
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    if (!acceptedTerms) {
      setError("Please accept terms and privacy policy.");
      return;
    }

    if (FACE_AUTH_ENABLED && (!faceDescriptor || faceDescriptor.length !== 128)) {
      setError("Please capture and accept your face photo before continuing.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const user = await authService.signUpWithGoogle({
        role,
        descriptor: FACE_AUTH_ENABLED ? (faceDescriptor ?? undefined) : undefined,
      });
      toast.success("Account created successfully");
      navigate(getRoleHomeRoute(user.role, user.status));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Google sign-up failed";
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const resetRoleStep = () => {
    setRoleConfirmed(false);
    setFaceDescriptor(null);
    setError("");
  };

  const resetMethodStep = () => {
    setMethod(null);
    setRoleConfirmed(false);
    setFaceDescriptor(null);
    setError("");
  };

  return (
    <div className="min-h-screen flex">
      {/* Left side - Image/Pattern */}
      <div className="hidden lg:flex flex-1 bg-gradient-to-br from-accent to-primary items-center justify-center p-8">
        <div className="max-w-lg text-primary-foreground text-center space-y-6">
          <h2 className="text-4xl">Join Our Community</h2>
          <p className="text-lg opacity-90">
            Create an account to access thousands of courses and connect with
            learners worldwide
          </p>
        </div>
      </div>

      {/* Right side - Signup Form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary rounded-2xl mb-4">
              <GraduationCap className="w-8 h-8 text-primary-foreground" />
            </div>
            <h1 className="text-3xl">Create Account</h1>
            <p className="text-muted-foreground mt-2">
              Start your learning journey today
            </p>
          </div>

          <form className="space-y-6" onSubmit={handleSignup}>
            {!method && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Choose signup method</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setMethod("email");
                      setError("");
                    }}
                  >
                    Email
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setMethod("google");
                      setError("");
                    }}
                  >
                    Google
                  </Button>
                </div>
              </div>
            )}

            {method && !roleConfirmed && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Step 2: Select your role before account creation
                </p>
                <div className="space-y-2">
                  <label htmlFor="role" className="text-sm">
                    I want to
                  </label>
                  <select
                    id="role"
                    className="w-full h-12 px-4 rounded-lg border border-border bg-input-background"
                    value={role}
                    onChange={(event) => setRole(event.target.value as UserRole)}
                  >
                    <option value="student">Learn (Student)</option>
                    <option value="instructor">Teach (Instructor)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" variant="outline" onClick={resetMethodStep}>
                    Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setRoleConfirmed(true);
                      setError("");
                    }}
                  >
                    Continue
                  </Button>
                </div>
              </div>
            )}

            {method === "email" && roleConfirmed && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="firstName" className="text-sm">
                      First Name
                    </label>
                    <Input
                      id="firstName"
                      placeholder="John"
                      className="h-12"
                      value={firstName}
                      onChange={(event) => setFirstName(event.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="lastName" className="text-sm">
                      Last Name
                    </label>
                    <Input
                      id="lastName"
                      placeholder="Doe"
                      className="h-12"
                      value={lastName}
                      onChange={(event) => setLastName(event.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm">
                    Email Address
                  </label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    className="h-12"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="password" className="text-sm">
                    Password
                  </label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Create a strong password"
                    className="h-12"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>

                {FACE_AUTH_ENABLED && (
                  <FaceAuthCapture
                    title="Face Enrollment"
                    description="Capture and accept your face photo to finish signup."
                    captureLabel="Capture Face For Signup"
                    disabled={loading}
                    onDescriptorReady={setFaceDescriptor}
                  />
                )}
              </>
            )}

            {method === "google" && roleConfirmed && FACE_AUTH_ENABLED && (
              <>
                <FaceAuthCapture
                  title="Face Enrollment"
                  description="Capture and accept your face photo before Google account creation."
                  captureLabel="Capture Face For Google Signup"
                  disabled={loading}
                  onDescriptorReady={setFaceDescriptor}
                />
              </>
            )}

            <div className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 rounded"
                checked={acceptedTerms}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
              />
              <span className="text-sm text-muted-foreground">
                I agree to the{" "}
                <a href="#" className="text-primary hover:underline">
                  Terms of Service
                </a>{" "}
                and{" "}
                <a href="#" className="text-primary hover:underline">
                  Privacy Policy
                </a>
              </span>
            </div>

            <div className="space-y-4">
              {method === "email" && roleConfirmed && (
                <Button
                  className="w-full h-12"
                  type="submit"
                  disabled={loading || (FACE_AUTH_ENABLED && !faceDescriptor)}
                >
                  {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating Account...</> : "Create Account"}
                </Button>
              )}

              {method === "google" && roleConfirmed && (
                <Button
                  className="w-full h-12"
                  type="button"
                  onClick={handleGoogleSignup}
                  disabled={loading || (FACE_AUTH_ENABLED && !faceDescriptor)}
                >
                  {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating Google Account...</> : "Create Account with Google"}
                </Button>
              )}

              {method && roleConfirmed && (
                <Button
                  className="w-full"
                  type="button"
                  variant="outline"
                  onClick={resetRoleStep}
                  disabled={loading}
                >
                  Change Role
                </Button>
              )}

              {error && (
                <p className="text-sm text-destructive text-center">{error}</p>
              )}
            </div>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
