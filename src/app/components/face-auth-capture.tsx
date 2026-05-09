import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { faceAuth } from "../lib/face-auth";
import { captureFaceDescriptor, isFaceAuthEnabled } from "../lib/face-auth-feature";

interface FaceAuthCaptureProps {
  title: string;
  description: string;
  captureLabel?: string;
  sampleCount?: number;
  disabled?: boolean;
  onDescriptorReady: (descriptor: number[] | null) => void;
}

export function FaceAuthCapture({
  title,
  description,
  captureLabel = "Capture Face",
  sampleCount = 3,
  disabled = false,
  onDescriptorReady,
}: FaceAuthCaptureProps) {
  const faceAuthEnabled = isFaceAuthEnabled();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingDescriptor, setPendingDescriptor] = useState<number[] | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [shouldReopenCamera, setShouldReopenCamera] = useState(false);
  const [autoCaptureReady, setAutoCaptureReady] = useState(false);
  const [status, setStatus] = useState("Preparing camera and face models...");

  const stopActiveStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      faceAuth.stopCamera(videoRef.current);
    }
  };

  useEffect(() => {
    if (!faceAuthEnabled) {
      setStatus("Face authentication is disabled.");
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        await faceAuth.loadModels();

        if (!videoRef.current) {
          return;
        }

        const stream = await faceAuth.startCamera(videoRef.current);

        if (!mounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        setCameraReady(true);
        setAutoCaptureReady(true);
        setStatus("Camera ready. Keep only your face in the frame.");
      } catch (error) {
        if (!mounted) {
          return;
        }

        if (error instanceof DOMException && error.name === "NotAllowedError") {
          setStatus("Camera permission denied. Allow webcam access and retry.");
          return;
        }
        if (error instanceof DOMException && error.name === "NotFoundError") {
          setStatus("No webcam found. Connect a camera to use face authentication.");
          return;
        }
        if (error instanceof DOMException && error.name === "NotReadableError") {
          setStatus("Webcam is busy. Close other camera apps and retry.");
          return;
        }

        setStatus(error instanceof Error ? error.message : "Could not initialize face capture.");
      }
    };

    init();

    return () => {
      mounted = false;
      stopActiveStream();
    };
  }, [faceAuthEnabled]);

  const captureFace = async () => {
    if (!videoRef.current) {
      return;
    }

    onDescriptorReady(null);
    setAccepted(false);

    setBusy(true);
    setStatus("Capturing face and generating secure descriptor...");
    try {
      const image = faceAuth.captureSnapshot(videoRef.current);
      const descriptor = await captureFaceDescriptor(videoRef.current, sampleCount);
      if (!descriptor) {
        throw new Error("Face authentication is disabled.");
      }
      setPreviewImage(image);
      setPendingDescriptor(descriptor);
      onDescriptorReady(descriptor);
      setAccepted(true);
      setCameraReady(false);
      setStatus("Face captured automatically. You can continue or retake.");
      stopActiveStream();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Face capture failed.");
      setAutoCaptureReady(true);
    } finally {
      setBusy(false);
    }
  };

  const reopenCamera = async () => {
    if (!videoRef.current) {
      return;
    }

    if (streamRef.current) {
      const activeTrack = streamRef.current.getVideoTracks().find((track) => track.readyState === "live");
      if (activeTrack) {
        videoRef.current.srcObject = streamRef.current;
        try {
          await videoRef.current.play();
          setCameraReady(true);
          setStatus("Camera ready. Capture a new face photo.");
          return;
        } catch {
          // If play fails, fall through and create a fresh stream.
        }
      }

      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    try {
      const stream = await faceAuth.startCamera(videoRef.current);
      streamRef.current = stream;
      setCameraReady(true);
      setAutoCaptureReady(true);
      setStatus("Camera ready. Capture a new face photo.");
    } catch {
      setCameraReady(false);
      setStatus("Could not reopen camera. Please allow camera access and retry.");
    }
  };

  const acceptPreview = () => {
    if (!pendingDescriptor) {
      setStatus("No descriptor found. Capture again.");
      return;
    }

    onDescriptorReady(pendingDescriptor);
    setAccepted(true);
    setCameraReady(false);
    setStatus("Photo accepted. Camera turned off for privacy.");
    stopActiveStream();
  };

  const retakePreview = async () => {
    setPreviewImage(null);
    setPendingDescriptor(null);
    setAccepted(false);
    onDescriptorReady(null);
    setCameraReady(false);
    setAutoCaptureReady(false);
    setShouldReopenCamera(true);
    setStatus("Re-opening camera...");
  };

  useEffect(() => {
    if (!shouldReopenCamera || previewImage) {
      return;
    }

    setShouldReopenCamera(false);
    void reopenCamera();
  }, [shouldReopenCamera, previewImage]);

  useEffect(() => {
    if (!cameraReady || !autoCaptureReady || busy || disabled || previewImage) {
      return;
    }

    const timer = window.setTimeout(() => {
      setAutoCaptureReady(false);
      void captureFace();
    }, 2300);

    setStatus("Camera ready. Auto capturing in 2 seconds...");

    return () => {
      window.clearTimeout(timer);
    };
  }, [cameraReady, autoCaptureReady, busy, disabled, previewImage]);

  return (
    !faceAuthEnabled ? null :
    <div className="space-y-3 rounded-xl border border-border p-4 bg-card/40">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </div>

      {!previewImage ? (
        <>
          <div className="overflow-hidden rounded-lg border border-border bg-black/80">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-44 w-full object-cover"
            />
          </div>

          <Button type="button" variant="secondary" className="w-full" onClick={captureFace} disabled={!cameraReady || busy || disabled}>
            {busy ? "Capturing..." : captureLabel}
          </Button>
        </>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-border bg-black/80">
            <img
              src={previewImage}
              alt="Captured face preview"
              className="h-44 w-full object-cover"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={retakePreview}
              disabled={busy || disabled}
            >
              Retake
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={acceptPreview}
              disabled={busy || disabled || !pendingDescriptor}
            >
              {accepted ? "Accepted" : "Accept Photo"}
            </Button>
          </div>
        </>
      )}

      <p className="text-xs text-muted-foreground">{status}</p>
    </div>
  );
}
