import type { Mail } from './mail.service';
import { escapeHtml, renderLayout } from './layout';

type Recipient = { email: string; firstName: string; lastName: string };

/** Line breaks in a name must not be able to add lines to the text version. */
const fullName = (user: Recipient): string =>
  `${user.firstName} ${user.lastName}`.replace(/\s+/g, ' ').trim();

const codeBlock = (otp: string): string => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;margin:0 0 20px 0;">
    <tr>
      <td style="background:linear-gradient(180deg,#f8fafc 0%,#f2f4f7 100%);border:1px solid #e4e7ec;border-radius:20px;padding:20px;">
        <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#667085;margin:0 0 10px 0;">
          Sign-in code
        </div>
        <div style="background:linear-gradient(180deg,#0d6b84 0%,#015f78 100%);padding:18px 16px;text-align:center;font-family:Roboto, Inter, Arial, sans-serif;font-size:34px;line-height:38px;font-weight:700;letter-spacing:10px;color:#ecfeff;">
          ${otp}
        </div>
        <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:20px;color:#667085;margin:12px 0 0 0;text-align:center;">
          Valid for 10 minutes
        </div>
      </td>
    </tr>
  </table>`;

const buttonBlock = (label: string, url: string): string => `
  <p style="margin:0 0 20px 0;">
    <a href="${escapeHtml(url)}" style="display:inline-block;background-color:#015f78;border-radius:8px;padding:14px 24px;font-family:Inter, Roboto, Arial, sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a>
  </p>`;

export function otpEmail(
  organization: string,
  user: Recipient,
  otp: string,
): Mail {
  const subject = `Your ${organization} sign-in code`;
  const intro = `Hello ${fullName(user)}, use this code to finish signing in. It works for 10 minutes.`;
  const note =
    'If you did not try to sign in, change your password. Never share this code with anyone.';
  return {
    to: user.email,
    subject,
    html: renderLayout({
      organization,
      subject,
      preview: `Your code is ${otp}. It expires in 10 minutes.`,
      heading: 'Finish signing in',
      intro,
      note,
      content: codeBlock(otp),
    }),
    text: `${intro}\n\nCode: ${otp}\n\n${note}`,
  };
}

const LINK_EMAILS = {
  INVITE: {
    subject: (organization: string): string =>
      `You have been invited to ${organization}`,
    heading: 'Set up your account',
    intro: 'an account has been created for you. Choose a password to start.',
    button: 'Choose a password',
    note: 'This link works once, for 3 days. If you were not expecting it, ignore this email.',
  },
  RESET: {
    subject: (organization: string): string =>
      `Reset your ${organization} password`,
    heading: 'Reset your password',
    intro: 'someone asked to reset the password of your account.',
    button: 'Choose a new password',
    note: 'This link works once, for 1 hour. If this was not you, ignore this email; your password stays the same.',
  },
};

export function passwordLinkEmail(
  organization: string,
  user: Recipient,
  purpose: keyof typeof LINK_EMAILS,
  url: string,
): Mail {
  const copy = LINK_EMAILS[purpose];
  const subject = copy.subject(organization);
  const intro = `Hello ${fullName(user)}, ${copy.intro}`;
  return {
    to: user.email,
    subject,
    html: renderLayout({
      organization,
      subject,
      preview: copy.heading,
      heading: copy.heading,
      intro,
      note: copy.note,
      content: buttonBlock(copy.button, url),
    }),
    text: `${intro}\n\n${copy.button}: ${url}\n\n${copy.note}`,
  };
}
