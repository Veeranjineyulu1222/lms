# LMS (Frontend + Firebase Backend)

This project now includes:
- React + Vite frontend
- Express backend with Firebase Auth + Firestore
- Role-based access control for Admin, Instructor, Student
- Cloudinary video upload integration
- Resend email notification integration

Original UI source: https://www.figma.com/design/2AbSNqTJb8wct85BAB3cKX/lms

## 1) Frontend setup

From project root:

1. Install dependencies:
  - `npm install`
2. Start frontend:
  - `npm run dev`

Optional frontend env:
- `VITE_API_BASE_URL=http://localhost:5000/api`
- `VITE_FACE_AUTH_ENABLED=false`

Production frontend env:
- `VITE_API_BASE_URL=https://api.easysmartlearningwithveeru.tech/api`
- `VITE_FACE_AUTH_ENABLED=false`

### Face auth feature flag (frontend)

- Set `VITE_FACE_AUTH_ENABLED=true` to enforce face enrollment and face verification.
- Set `VITE_FACE_AUTH_ENABLED=false` to bypass all face auth checks and UI.

When disabled:
- Webcam capture UI is hidden on login/signup.
- Face descriptor capture/verification is skipped.
- Email/password and Google auth continue normally through Firebase.

When enabled:
- Signup requires face capture and descriptor enrollment.
- Login requires face capture and backend face verification.

Vercel setup:
1. Open your Vercel project.
2. Go to `Settings -> Environment Variables`.
3. Add `VITE_FACE_AUTH_ENABLED` with value `false` (or `true` to re-enable).
4. Redeploy the project so the build picks up the new value.

## 2) Backend setup

From project root:

1. Install backend dependencies:
  - `npm --prefix backend install`
2. Create backend env file:
  - Copy `backend/.env.example` -> `backend/.env`
3. Fill required variables:
  - `PORT=5000`
  - `CLIENT_URL=http://localhost:5173`
  - `CLIENT_URLS=http://localhost:5173,http://localhost:5174,https://easysmartlearningwithveeru.tech,https://www.easysmartlearningwithveeru.tech`
  - `FIREBASE_PROJECT_ID=user-managment-ba5af`
  - `FIREBASE_CLIENT_EMAIL=<service-account-client-email>`
  - `FIREBASE_PRIVATE_KEY=<service-account-private-key-with-escaped-newlines>`
  - `RESEND_API_KEY=<your-resend-api-key>`
  - `EMAIL_FROM=<verified-sender@example.com>`
  - `CLOUDINARY_CLOUD_NAME=<your-cloudinary-cloud-name>`
  - `CLOUDINARY_API_KEY=738147692623442`
  - `CLOUDINARY_API_SECRET=<your-cloudinary-api-secret>`
  - `GROQ_API_KEY=<your-groq-api-key>`
  - `GROQ_MODEL=llama-3.1-8b-instant`
  - `WHISPER_COMMAND=whisper`
  - `WHISPER_MODEL=base`
  - `FFMPEG_PATH=ffmpeg`
4. Start backend:
  - `npm run dev:backend`

### Whisper local setup (required for transcription)

1. Install FFmpeg and ensure `ffmpeg` is available in terminal.
2. Install Python 3.10+.
3. Install Whisper locally:
  - `pip install -U openai-whisper`
4. Verify tools:
  - `whisper --help`
  - `ffmpeg -version`

When a video is uploaded, backend now auto-triggers transcription in background.

Production backend notes:
- Keep `CLIENT_URLS` set in Render so CORS explicitly allows the deployed frontend domain.
- `GET /` and `GET /api` now return a small JSON status response.
- Use `GET /api/health` for uptime checks.

## 3) Implemented backend features

### Auth & RBAC
- Firebase ID token verification on protected APIs
- User role stored in Firestore `users`
- Role guards for Admin/Instructor/Student endpoints

### User management
- Admin: list users, list/create instructors

### Course management
- Admin: create/update/delete courses, assign instructors
- Instructor/Admin: add modules and lessons
- Instructor/Admin/Student: enroll students (role-aware)

### Video system
- Instructor/Admin upload videos to Cloudinary
- Firestore `videos` metadata storage
- Student watch progress + resume point
- Anti-skip check endpoint

### Quiz system
- Instructor/Admin create quizzes/questions and publish
- Student attempts with scoring and results

### Forum system
- Course discussion posts and thread replies

### Live classes
- Instructor/Admin schedule classes with meeting links
- Email notifications to enrolled students

### Rewards & payments
- Reward points/badges/certificates tracking
- Payments collection APIs

### Notifications
- Resend email hooks for enrollment, assignment, quiz, and live class events

## 4) Firestore collections used

- `users`
- `courses`
- `modules`
- `lessons`
- `enrollments`
- `videos`
- `video_progress`
- `video_transcripts`
- `chat_daily_usage`
- `quizzes`
- `questions`
- `quiz_attempts`
- `forum_posts`
- `replies`
- `live_classes`
- `rewards`
- `payments`
- `activity_logs`

## 5) API base routes

- `/api/auth`
- `/api/users`
- `/api/courses`
- `/api/videos`
- `/api/quizzes`
- `/api/forum`
- `/api/live-classes`
- `/api/rewards`
- `/api/payments`
- `/api/activity`
- `/api/generate-transcript/:videoId`
- `/api/transcript/:videoId`
- `/api/search-transcript?query=...&videoId=...`
- `/api/chat`

Health check:
- `GET /api/health`

## 6) Face Authentication (Email + Face)

This project supports face-based enrollment and verification for email/password auth.

### Added flow

- Signup (`/signup`)
  - User creates account with email/password.
  - Webcam opens automatically.
  - Face descriptor is captured in browser via `face-api.js`.
  - Descriptor is sent to backend and stored encrypted under `users/{uid}.faceAuth`.

- Login (`/login`)
  - User enters email/password.
  - Webcam opens automatically.
  - New descriptor is captured and sent to backend.
  - Backend decrypts stored descriptor and computes Euclidean distance.
  - If `distance < threshold`, sign-in continues.

### Backend env for face auth

Add these in `backend/.env`:

- `FACE_DISTANCE_THRESHOLD=0.48`
- `FACE_DESCRIPTOR_SECRET=<long-random-secret>`

### Model source

The frontend currently loads face-api models from:

- `https://justadudewhohacks.github.io/face-api.js/models`

For production, host these model files yourself (for reliability and CSP control) and update `src/app/lib/face-auth.ts`.

### Face auth endpoints

- `POST /api/auth/face-enroll`
- `POST /api/auth/face-verify`
