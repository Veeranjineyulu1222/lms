import { Resend } from "resend";
import { env } from "../config/env.js";

const resend = env.resendApiKey ? new Resend(env.resendApiKey) : null;
const fallbackFrom = "LMS <onboarding@resend.dev>";
const isSandboxFrom = (fromValue = "") => String(fromValue).toLowerCase().includes("onboarding@resend.dev");
const isPlaceholderFrom = (fromValue = "") => /yourdomain\.com|example\.com/i.test(String(fromValue));
const hasCustomFrom = (fromValue = "") => Boolean(fromValue) && !isSandboxFrom(fromValue) && !isPlaceholderFrom(fromValue);

const send = async ({ to, subject, html }) => {
  if (!resend) return { ok: false, error: "RESEND_API_KEY missing" };
  if (!to) return { ok: false, error: "Recipient email missing" };
  const configuredFrom = env.emailFrom || "";
  const primaryFrom = configuredFrom && !isPlaceholderFrom(configuredFrom)
    ? configuredFrom
    : fallbackFrom;
  const canFallbackToSandbox = !hasCustomFrom(configuredFrom);

  try {
    const response = await resend.emails.send({
      from: primaryFrom,
      to,
      subject,
      html,
    });
    return { ok: true, from: primaryFrom, id: response?.data?.id || response?.id || null };
  } catch (error) {
    console.error("Email send failed with primary sender", {
      to,
      subject,
      from: primaryFrom,
      error,
    });

    if (canFallbackToSandbox && primaryFrom !== fallbackFrom) {
      try {
        const fallbackResponse = await resend.emails.send({
          from: fallbackFrom,
          to,
          subject,
          html,
        });
        return {
          ok: true,
          from: fallbackFrom,
          id: fallbackResponse?.data?.id || fallbackResponse?.id || null,
        };
      } catch (fallbackError) {
        console.error("Email send failed with fallback sender", {
          to,
          subject,
          from: fallbackFrom,
          error: fallbackError,
        });
      }
    }

    return {
      ok: false,
      error: error?.message || "Email send failed",
      from: primaryFrom,
      statusCode: error?.statusCode || error?.status || null,
      code: error?.code || null,
    };
  }
};

export const sendEnrollmentEmail = async ({ recipient, courseTitle, role }) => {
  const courseLink = env.clientUrl ? `${env.clientUrl}/courses` : "#";
  await send({
    to: recipient,
    subject: `You have been enrolled: ${courseTitle}`,
    html: `
      <p>Hello,</p>
      <p>We\u2019re excited to inform you that you have been successfully enrolled in:</p>
      <ul>
        <li><strong>Course:</strong> ${courseTitle}</li>
        <li><strong>Enrollment Date:</strong> ${new Date().toISOString().split("T")[0]}</li>
      </ul>
      <p>Your learning journey starts now. <a href="${courseLink}">Start Learning Now</a></p>
      <p>Best Regards,<br/>Easy Smart Learning Team</p>
    `,
  });
};

export const sendLoginNotification = async ({ recipient, device, ip, time, securityLink }) => {
  await send({
    to: recipient,
    subject: `New login detected for your account`,
    html: `
      <p>Hello,</p>
      <p>A new login was detected in your Easy Smart Learning account.</p>
      <ul>
        <li><strong>Device:</strong> ${device || "Unknown"}</li>
        <li><strong>Location/IP:</strong> ${ip || "Unknown"}</li>
        <li><strong>Time:</strong> ${time || new Date().toISOString()}</li>
      </ul>
      <p>If this was you, no action is needed. If you do not recognize this activity, secure your account immediately by changing your password.</p>
      <p><a href="${securityLink || (env.clientUrl || "#")}">Secure Your Account</a></p>
      <p>Stay safe,<br/>Easy Smart Learning Security Team</p>
    `,
  });
};

export const sendProgressUpdateEmail = async ({ recipient, courseTitle, progressPercent, courseId }) => {
  const courseLink = env.clientUrl && courseId ? `${env.clientUrl}/courses/${courseId}` : env.clientUrl || "#";
  await send({
    to: recipient,
    subject: `Progress update: ${courseTitle} — ${progressPercent}%`,
    html: `
      <p>Hello,</p>
      <p>Great work! You are making steady progress in your learning journey.</p>
      <ul>
        <li><strong>Course:</strong> ${courseTitle}</li>
        <li><strong>Current Progress:</strong> ${progressPercent}%</li>
      </ul>
      <p><a href="${courseLink}">Continue Your Course</a></p>
      <p>Keep Learning,<br/>Easy Smart Learning Team</p>
    `,
  });
};

export const sendCourseCompletedEmail = async ({ recipient, courseTitle, completedAt, certificateLink }) => {
  await send({
    to: recipient,
    subject: `Congratulations — you completed ${courseTitle}`,
    html: `
      <p>Hello,</p>
      <p>Congratulations on completing your course successfully!</p>
      <ul>
        <li><strong>Course Completed:</strong> ${courseTitle}</li>
        <li><strong>Completion Date:</strong> ${completedAt || new Date().toISOString().split("T")[0]}</li>
      </ul>
      <p><a href="${certificateLink || (env.clientUrl || "#")}">Download Your Certificate</a></p>
      <p>Warm Regards,<br/>Easy Smart Learning Team</p>
    `,
  });
};

export const sendInstructorApprovalEmail = async ({ recipient, instructorName }) => {
  await send({
    to: recipient,
    subject: `Your instructor request has been approved`,
    html: `
      <p>Hello ${instructorName || "Instructor"},</p>
      <p>Good news! Your request to become an instructor on Easy Smart Learning has been approved.</p>
      <p>You can now access instructor features and publish courses.</p>
      <p>Best Regards,<br/>Easy Smart Learning Team</p>
    `,
  });
};

export const sendInstructorRejectionEmail = async ({ recipient, instructorName }) => {
  await send({
    to: recipient,
    subject: `Your instructor request has been reviewed`,
    html: `
      <p>Hello ${instructorName || "Applicant"},</p>
      <p>We reviewed your instructor request and decided not to approve it at this time.</p>
      <p>If you believe this is an error or would like feedback, please contact support.</p>
      <p>Best Regards,<br/>Easy Smart Learning Team</p>
    `,
  });
};

export const sendCourseAssignedEmail = async ({ recipient, courseTitle }) => {
  await send({
    to: recipient,
    subject: `Course Assigned: ${courseTitle}`,
    html: `<p>You were assigned to course <strong>${courseTitle}</strong>.</p>`,
  });
};

export const sendQuizAvailableEmail = async ({ recipient, quizTitle, courseTitle }) => {
  await send({
    to: recipient,
    subject: `New Quiz Available: ${quizTitle}`,
    html: `<p>A new quiz <strong>${quizTitle}</strong> is available for <strong>${courseTitle}</strong>.</p>`,
  });
};

export const sendLiveClassEmail = async ({ recipient, classTitle, schedule, meetingLink }) => {
  await send({
    to: recipient,
    subject: `Live Class Scheduled: ${classTitle}`,
    html: `<p>Your live class <strong>${classTitle}</strong> is scheduled for ${schedule}.<br/>Join: <a href="${meetingLink}">${meetingLink}</a></p>`,
  });
};

export const sendCustomEmail = async ({ recipient, subject, message }) => {
  return send({
    to: recipient,
    subject,
    html: `<p>${String(message || "").replace(/\n/g, "<br/>")}</p>`,
  });
};

export const getEmailDebugStatus = () => ({
  hasResendClient: Boolean(resend),
  apiKeyLoaded: Boolean(env.resendApiKey),
  apiKeyPrefix: env.resendApiKey ? `${env.resendApiKey.slice(0, 6)}...` : "",
  configuredFrom: env.emailFrom,
  effectiveFrom: isPlaceholderFrom(env.emailFrom || "") ? fallbackFrom : (env.emailFrom || fallbackFrom),
  fallbackFrom,
  sandboxSender: isSandboxFrom(env.emailFrom || fallbackFrom),
  guidance: isSandboxFrom(env.emailFrom || fallbackFrom)
    ? "Using onboarding@resend.dev (sandbox). Bulk sends are restricted. Verify your own domain in Resend and set EMAIL_FROM to a verified sender."
    : "Sender appears to be custom. Ensure domain is verified in Resend.",
});

export const isSandboxSenderConfigured = () => isSandboxFrom(env.emailFrom || fallbackFrom);
