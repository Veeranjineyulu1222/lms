import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { GraduationCap, Loader2 } from "lucide-react";
import { authService, instructorRejectedMessage } from "../lib/auth-service";
import { getRoleHomeRoute } from "../lib/role-route";
import { FaceAuthCapture } from "../components/face-auth-capture";
import { toast } from "sonner";
import { isFaceAuthEnabled } from "../lib/face-auth-feature";

type SignInMethod = "email" | "google";

export function LoginPage() {
  const FACE_AUTH_ENABLED = isFaceAuthEnabled();
  const navigate = useNavigate();
  const [method, setMethod] = useState<SignInMethod | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleEmailLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (FACE_AUTH_ENABLED && (!faceDescriptor || faceDescriptor.length !== 128)) {
      setError("Please capture and accept your face photo before sign-in.");
      return;
    }

    setLoading(true);
    try {
      const user = await authService.signInWithEmail(
        email,
        password,
        FACE_AUTH_ENABLED ? (faceDescriptor ?? undefined) : undefined,
      );
      toast.success("Login successful");
      navigate(getRoleHomeRoute(user.role, user.status));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed";
      if (message === instructorRejectedMessage) {
        navigate("/instructor/rejected");
        return;
      }
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError("");

    if (FACE_AUTH_ENABLED && (!faceDescriptor || faceDescriptor.length !== 128)) {
      setError("Please capture and accept your face photo before Google sign-in.");
      return;
    }

    setLoading(true);
    try {
      const user = await authService.signInWithGoogle(
        "student",
        FACE_AUTH_ENABLED ? (faceDescriptor ?? undefined) : undefined,
      );
      toast.success("Login successful");
      navigate(getRoleHomeRoute(user.role, user.status));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Google sign-in failed";
      if (message === instructorRejectedMessage) {
        navigate("/instructor/rejected");
        return;
      }
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const resetMethod = () => {
    setMethod(null);
    setFaceDescriptor(null);
    setError("");
  };

  return (
    <div className="min-h-screen flex">
      {/* Left side - Login Form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary rounded-2xl mb-4">
              <GraduationCap className="w-8 h-8 text-primary-foreground" />
            </div>
            <h1 className="text-3xl">Welcome Back</h1>
            <p className="text-muted-foreground mt-2">
              Sign in to continue learning
            </p>
          </div>

          <form className="space-y-6" onSubmit={handleEmailLogin}>
            {!method && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Choose sign-in method</p>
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

            {method === "email" && (
              <>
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
                    placeholder="Enter your password"
                    className="h-12"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>

                {FACE_AUTH_ENABLED && (
                  <FaceAuthCapture
                    title="Face Verification"
                    description="Capture and accept your face photo before email sign-in."
                    captureLabel="Capture Face For Email Login"
                    disabled={loading}
                    onDescriptorReady={setFaceDescriptor}
                  />
                )}
              </>
            )}

            {method === "google" && FACE_AUTH_ENABLED && (
              <FaceAuthCapture
                title="Face Verification"
                description="Capture and accept your face photo before Google sign-in."
                captureLabel="Capture Face For Google Login"
                disabled={loading}
                onDescriptorReady={setFaceDescriptor}
              />
            )}

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="rounded" />
                <span className="text-sm">Remember me</span>
              </label>
              <a href="#" className="text-sm text-primary hover:underline">
                Forgot password?
              </a>
            </div>

            <div className="space-y-4">
              {method === "email" && (
                <Button
                  className="w-full h-12"
                  type="submit"
                  disabled={loading || (FACE_AUTH_ENABLED && !faceDescriptor)}
                >
                  {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing In...</> : "Sign In"}
                </Button>
              )}

              {method === "google" && (
                <Button
                  className="w-full h-12"
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading || (FACE_AUTH_ENABLED && !faceDescriptor)}
                >
                  {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing In...</> : "Sign In with Google"}
                </Button>
              )}

              {method && (
                <Button
                  className="w-full"
                  type="button"
                  variant="outline"
                  onClick={resetMethod}
                  disabled={loading}
                >
                  Change Sign-in Method
                </Button>
              )}

              {error && (
                <p className="text-sm text-destructive text-center">{error}</p>
              )}
            </div>

            <p className="text-center text-sm text-muted-foreground">
              Don't have an account?{" "}
              <Link to="/signup" className="text-primary hover:underline">
                Sign up
              </Link>
            </p>
          </form>

          <div className="flex gap-4 justify-center text-sm text-muted-foreground">
            <Link to="/admin" className="hover:text-primary">Demo: Admin</Link>
            <Link to="/instructor" className="hover:text-primary">Demo: Instructor</Link>
            <Link to="/student" className="hover:text-primary">Demo: Student</Link>
          </div>
        </div>
      </div>

      {/* Right side - Image/Pattern */}
      <div className="hidden lg:flex flex-1 bg-gradient-to-br from-primary to-accent items-center justify-center p-8">
        <div className="max-w-lg text-primary-foreground text-center space-y-6">
          <h2 className="text-4xl">Start Your Learning Journey</h2>
          <p className="text-lg opacity-90">
            Join thousands of students and instructors in the most innovative
            learning platform
          </p>
          <div className="flex gap-8 justify-center mt-8">
            <div className="text-center">
              <div className="text-3xl mb-2">10K+</div>
              <div className="text-sm opacity-80">Active Students</div>
            </div>
            <div className="text-center">
              <div className="text-3xl mb-2">500+</div>
              <div className="text-sm opacity-80">Expert Instructors</div>
            </div>
            <div className="text-center">
              <div className="text-3xl mb-2">1000+</div>
              <div className="text-sm opacity-80">Courses</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
