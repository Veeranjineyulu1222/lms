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
  await send({
    to: recipient,
    subject: `Enrollment Update: ${courseTitle}`,
    html: `<p>You have been enrolled in <strong>${courseTitle}</strong> as ${role}.</p>`,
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
