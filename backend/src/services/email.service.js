const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const { EMAIL_HOST, EMAIL_USER, EMAIL_PASS, EMAIL_PORT } = process.env;
  if (!EMAIL_HOST || !EMAIL_USER || !EMAIL_PASS) {
    return null;
  }

  const port = Number(EMAIL_PORT) || 587;

  transporter = nodemailer.createTransport({
    host: EMAIL_HOST,
    port,
    secure: port === 465,
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS,
    },
  });

  return transporter;
}

function getFromAddress() {
  return process.env.EMAIL_FROM || process.env.EMAIL_USER;
}

function getFrontendUrl() {
  return (
    process.env.FRONTEND_URL ||
    process.env.CLIENT_URL ||
    'http://localhost:5173'
  );
}

function buildResetUrl(rawToken) {
  return `${getFrontendUrl()}/reset-password?token=${encodeURIComponent(rawToken)}`;
}

function buildInviteUrl(rawToken) {
  return `${getFrontendUrl()}/accept-invite?token=${encodeURIComponent(rawToken)}`;
}

function logDevEmailLink(label, email, url) {
  const transport = getTransporter();
  const isDev = process.env.NODE_ENV === 'development' || !transport;
  if (!isDev) return;

  console.log(`[DEV] ${label} for ${email} → ${url}`);
}

async function sendAuthLinkEmail({ to, subject, text, html, url, devLabel }) {
  logDevEmailLink(devLabel, to, url);

  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping auth email (see [DEV] log above)');
    return;
  }

  try {
    await transport.sendMail({
      from: getFromAddress(),
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    console.error('[email] Failed to send auth email', { to, err: err.message });
  }
}

async function sendPasswordResetEmail(user, rawToken) {
  const url = buildResetUrl(rawToken);
  await sendAuthLinkEmail({
    to: user.email,
    subject: 'Reset your CentraSpace password',
    text: `Hi ${user.name},\n\nReset your password using this link (valid 48 hours):\n${url}\n\nIf you did not request this, ignore this email.\n\n— CentraSpace`,
    html: `<p>Hi ${user.name},</p><p><a href="${url}">Reset your password</a> (link valid 48 hours).</p><p>If you did not request this, ignore this email.</p><p>— CentraSpace</p>`,
    url,
    devLabel: 'Password reset',
  });
}

async function sendInviteEmail(user, rawToken, invitedByName, workspaceName) {
  const url = buildInviteUrl(rawToken);
  const workspaceLabel = workspaceName ? ` to join **${workspaceName}**` : ' to join CentraSpace';
  const workspaceLabelHtml = workspaceName ? ` to join <strong>${workspaceName}</strong>` : ' to join CentraSpace';
  await sendAuthLinkEmail({
    to: user.email,
    subject: workspaceName ? `You're invited to join ${workspaceName} on CentraSpace` : 'You are invited to CentraSpace',
    text: `Hi ${user.name},\n\n${invitedByName} invited you${workspaceLabel.replace(/\*\*/g, '')}. Accept your invite using this link (valid 48 hours):\n${url}\n\n— CentraSpace`,
    html: `<p>Hi ${user.name},</p><p><strong>${invitedByName}</strong> invited you${workspaceLabelHtml}. <a href="${url}">Accept your invite</a> (link valid 48 hours).</p><p>— CentraSpace</p>`,
    url,
    devLabel: 'Invite',
  });
}

async function sendTaskAssignedEmail({ to, assigneeName, taskTitle, projectName, actorName }) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping task assignment email');
    return;
  }

  try {
    await transport.sendMail({
      from: getFromAddress(),
      to,
      subject: `Task assigned: ${taskTitle}`,
      text: `Hi ${assigneeName},\n\n${actorName} assigned you the task "${taskTitle}" in project "${projectName}".\n\n— CentraSpace`,
      html: `<p>Hi ${assigneeName},</p><p><strong>${actorName}</strong> assigned you the task <strong>${taskTitle}</strong> in project <strong>${projectName}</strong>.</p><p>— CentraSpace</p>`,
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
      from: getFromAddress(),
      to,
      subject: `Meeting invite: ${eventTitle}`,
      text: `Hi ${participantName},\n\n${actorName} invited you to "${eventTitle}" (${start} – ${end}).\n\n— CentraSpace`,
      html: `<p>Hi ${participantName},</p><p><strong>${actorName}</strong> invited you to <strong>${eventTitle}</strong> (${start} – ${end}).</p><p>— CentraSpace</p>`,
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
      from: getFromAddress(),
      to,
      subject: `Missed call from ${callerName}`,
      text: `Hi ${calleeName},\n\nYou missed a voice call from ${callerName}.\n\n— CentraSpace`,
      html: `<p>Hi ${calleeName},</p><p>You missed a voice call from <strong>${callerName}</strong>.</p><p>— CentraSpace</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send missed call email', { to, err: err.message });
  }
}

async function sendBatchedAnnouncementEmail({ to, name, events }) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping batched announcement email');
    return;
  }

  const count = events.length;
  const subject =
    count === 1
      ? `Company announcement: ${events[0].title || 'Update'}`
      : `${count} new company announcements`;

  const lines = events.map(
    (e) => `• ${e.actorName ? `${e.actorName}: ` : ''}${e.title || 'Announcement'}`
  );

  try {
    await transport.sendMail({
      from: getFromAddress(),
      to,
      subject,
      text: `Hi ${name},\n\nYou have ${count} new company announcement(s):\n\n${lines.join('\n')}\n\n— CentraSpace`,
      html: `<p>Hi ${name},</p><p>You have <strong>${count}</strong> new company announcement(s):</p><ul>${lines.map((l) => `<li>${l.replace('• ', '')}</li>`).join('')}</ul><p>— CentraSpace</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send batched announcement email', { to, err: err.message });
  }
}

async function sendBatchedChatMentionEmail({ to, name, events }) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping batched mention email');
    return;
  }

  const count = events.length;
  const subject =
    count === 1
      ? `${events[0].actorName || 'Someone'} mentioned you in ${events[0].channelName || 'chat'}`
      : `You were mentioned ${count} times`;

  const lines = events.map(
    (e) =>
      `• ${e.actorName || 'Someone'} in ${e.channelName || 'chat'}: "${(e.preview || '').slice(0, 80)}"`
  );

  try {
    await transport.sendMail({
      from: getFromAddress(),
      to,
      subject,
      text: `Hi ${name},\n\nYou were mentioned in chat:\n\n${lines.join('\n')}\n\n— CentraSpace`,
      html: `<p>Hi ${name},</p><p>You were mentioned in chat:</p><ul>${lines.map((l) => `<li>${l.replace('• ', '')}</li>`).join('')}</ul><p>— CentraSpace</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send batched mention email', { to, err: err.message });
  }
}

async function sendBatchedDirectMessageEmail({ to, name, events }) {
  const transport = getTransporter();
  if (!transport) {
    console.warn('[email] EMAIL_* env vars not configured; skipping batched DM email');
    return;
  }

  const count = events.length;
  const subject =
    count === 1
      ? `New message from ${events[0].actorName || 'a teammate'}`
      : `${count} new direct messages`;

  const lines = events.map(
    (e) => `• ${e.actorName || 'Someone'}: "${(e.preview || '').slice(0, 80)}"`
  );

  try {
    await transport.sendMail({
      from: getFromAddress(),
      to,
      subject,
      text: `Hi ${name},\n\nYou have new direct messages:\n\n${lines.join('\n')}\n\n— CentraSpace`,
      html: `<p>Hi ${name},</p><p>You have new direct messages:</p><ul>${lines.map((l) => `<li>${l.replace('• ', '')}</li>`).join('')}</ul><p>— CentraSpace</p>`,
    });
  } catch (err) {
    console.error('[email] Failed to send batched DM email', { to, err: err.message });
  }
}

module.exports = {
  buildInviteUrl,
  sendPasswordResetEmail,
  sendInviteEmail,
  sendTaskAssignedEmail,
  sendMeetingInviteEmail,
  sendMissedCallEmail,
  sendBatchedAnnouncementEmail,
  sendBatchedChatMentionEmail,
  sendBatchedDirectMessageEmail,
};
