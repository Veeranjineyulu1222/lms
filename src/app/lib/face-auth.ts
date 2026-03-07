import * as tf from "@tensorflow/tfjs";
import * as faceapi from "face-api.js";

const MODEL_URL = "https://justadudewhohacks.github.io/face-api.js/models";
let modelsLoaded = false;

const premiumDetectorOptions = new faceapi.SsdMobilenetv1Options({
  minConfidence: 0.5,
  maxResults: 1,
});

const fallbackDetectorOptions = new faceapi.TinyFaceDetectorOptions({
  inputSize: 416,
  scoreThreshold: 0.5,
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const averageDescriptors = (descriptors: number[][]): number[] => {
  const descriptorLength = descriptors[0]?.length ?? 0;
  if (!descriptorLength) return [];

  const output = new Array(descriptorLength).fill(0);
  for (const descriptor of descriptors) {
    for (let i = 0; i < descriptorLength; i += 1) {
      output[i] += descriptor[i];
    }
  }

  for (let i = 0; i < descriptorLength; i += 1) {
    output[i] /= descriptors.length;
  }

  return output;
};

const detectSingleDescriptor = async (video: HTMLVideoElement): Promise<number[]> => {
  let detections = await faceapi
    .detectAllFaces(video, premiumDetectorOptions)
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    detections = await faceapi
      .detectAllFaces(video, fallbackDetectorOptions)
      .withFaceLandmarks()
      .withFaceDescriptors();
  }

  if (detections.length === 0) {
    throw new Error("No face detected. Center your face and try again.");
  }

  if (detections.length > 1) {
    throw new Error("Multiple faces detected. Ensure only one face is visible.");
  }

  return Array.from(detections[0].descriptor);
};

export const faceAuth = {
  async loadModels() {
    if (modelsLoaded) return;

    await tf.ready();
    try {
      await tf.setBackend("webgl");
    } catch {
      await tf.setBackend("cpu");
    }

    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);

    modelsLoaded = true;
  },

  async startCamera(video: HTMLVideoElement) {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: "user",
      },
      audio: false,
    });

    video.srcObject = stream;
    await video.play();
    return stream;
  },

  stopCamera(video: HTMLVideoElement) {
    const stream = video.srcObject as MediaStream | null;
    if (!stream) return;

    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  },

  async captureDescriptor(video: HTMLVideoElement, samples = 3) {
    if (samples <= 1) {
      return detectSingleDescriptor(video);
    }

    const descriptors: number[][] = [];
    for (let i = 0; i < samples; i += 1) {
      const descriptor = await detectSingleDescriptor(video);
      descriptors.push(descriptor);
      if (i < samples - 1) {
        await wait(300);
      }
    }

    return averageDescriptors(descriptors);
  },

  captureSnapshot(video: HTMLVideoElement) {
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not create image preview.");
    }

    context.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.92);
  },

  euclideanDistance(a: number[], b: number[]) {
    if (a.length !== b.length) {
      return Number.POSITIVE_INFINITY;
    }

    let sum = 0;
    for (let i = 0; i < a.length; i += 1) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }

    return Math.sqrt(sum);
  },
};
