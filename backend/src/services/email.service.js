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

module.exports = {
  sendTaskAssignedEmail,
};
