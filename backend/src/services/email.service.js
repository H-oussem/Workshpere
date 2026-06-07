const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const { EMAIL_HOST, EMAIL_USER, EMAIL_PASS } = process.env;
  if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS,
    },
  });

  return transporter;
}

async function sendTaskAssignedEmail({ to, assigneeName, taskTitle, projectName, actorName }) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping task assignment email');
    return;
  }

  try {
    await transport.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject: `Task assigned: ${taskTitle}`,
      text: `Hi ${assigneeName},\n\n${actorName} assigned you the task "${taskTitle}" in project "${projectName}".\n\n— WorkSphere`,
      html: `<p>Hi ${assigneeName},</p><p><strong>${actorName}</strong> assigned you the task <strong>${taskTitle}</strong> in project <strong>${projectName}</strong>.</p><p>— WorkSphere</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send task assignment email', { to, err: err.message });
  }
}

async function sendMeetingInviteEmail({
  to,
  participantName,
  eventTitle,
  startTime,
  endTime,
  actorName,
}) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping meeting invite email');
    return;
  }

  const start = new Date(startTime).toLocaleString();
  const end = endTime ? new Date(endTime).toLocaleString() : 'open-ended';

  try {
    await transport.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject: `Meeting invite: ${eventTitle}`,
      text: `Hi ${participantName},\n\n${actorName} invited you to "${eventTitle}" (${start} – ${end}).\n\n— WorkSphere`,
      html: `<p>Hi ${participantName},</p><p><strong>${actorName}</strong> invited you to <strong>${eventTitle}</strong> (${start} – ${end}).</p><p>— WorkSphere</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send meeting invite email', { to, err: err.message });
  }
}

async function sendMissedCallEmail({ to, calleeName, callerName }) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping missed call email');
    return;
  }

  try {
    await transport.sendMail({
      from: process.env.EMAIL_USER,
      to,
      subject: `Missed call from ${callerName}`,
      text: `Hi ${calleeName},\n\nYou missed a voice call from ${callerName}.\n\n— WorkSphere`,
      html: `<p>Hi ${calleeName},</p><p>You missed a voice call from <strong>${callerName}</strong>.</p><p>— WorkSphere</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send missed call email', { to, err: err.message });
  }
}

module.exports = {
  sendTaskAssignedEmail,
  sendMeetingInviteEmail,
  sendMissedCallEmail,
};
