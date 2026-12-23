import type { CardNews } from '../../../generated/prisma/client';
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
        <div style="background:#0e6b5c;padding:18px 16px;text-align:center;font-family:Roboto, Inter, Arial, sans-serif;font-size:34px;line-height:38px;font-weight:700;letter-spacing:10px;color:#ecfeff;">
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
    <a href="${escapeHtml(url)}" style="display:inline-block;background-color:#0e6b5c;border-radius:8px;padding:14px 24px;font-family:Inter, Roboto, Arial, sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a>
  </p>`;

export function otpEmail(
  organization: string,
  user: Recipient,
  otp: string,
  note = 'If you did not try to sign in, change your password. Never share this code with anyone.',
): Mail {
  const subject = `Your ${organization} sign-in code`;
  const intro = `Hello ${fullName(user)}, use this code to finish signing in. It works for 10 minutes.`;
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

type Notice = {
  subject: string;
  heading: string;
  /** Follows "Hello Ada Lovelace, ". */
  text: string;
  note: string;
  button: string;
};

function noticeEmail(
  organization: string,
  user: Recipient,
  { subject, heading, text, note, button }: Notice,
  url: string,
): Mail {
  const intro = `Hello ${fullName(user)}, ${text}`;
  return {
    to: user.email,
    subject,
    html: renderLayout({
      organization,
      subject,
      preview: heading,
      heading,
      intro,
      note,
      content: buttonBlock(button, url),
    }),
    text: `${intro}\n\n${button}: ${url}\n\n${note}`,
  };
}

export const photoRefusedEmail = (
  organization: string,
  user: Recipient,
  reason: string,
  url: string,
): Mail =>
  noticeEmail(
    organization,
    user,
    {
      subject: `Please send another photo to ${organization}`,
      heading: 'Your photo was not accepted',
      text: `the photo you sent for your card could not be used: ${reason}`,
      note: 'Until a new photo is approved, your current one stays in use.',
      button: 'Send another photo',
    },
    url,
  );

export type CardNewsDetails = {
  news: CardNews;
  /** Name of the card type, such as "Student ID". */
  card: string;
  isReprint: boolean;
  /** What still has to be paid, such as "PKR 500". */
  fee: string | null;
  /** Why it was cancelled. */
  reason: string | null;
};

/** The heading, also used as the subject, and what comes after the greeting. */
const CARD_NEWS: Record<
  CardNews,
  (details: CardNewsDetails) => { heading: string; text: string }
> = {
  PENDING: ({ card, isReprint, fee }) => ({
    heading: `Your new ${card} was requested`,
    text: [
      `a new ${card} was requested for you.`,
      isReprint && 'Your old card no longer works.',
      fee
        ? `The fee is ${fee}. Download the voucher and pay it; your card is printed after that.`
        : 'It will be printed next.',
    ]
      .filter(Boolean)
      .join(' '),
  }),
  PAID: ({ card }) => ({
    heading: `We received your payment for your ${card}`,
    text: `we received the payment for your ${card}. It will be printed next.`,
  }),
  PRINTED: ({ card }) => ({
    heading: `Your ${card} is printed`,
    text: `your ${card} is printed and is being set up for the gates. We will email you when you can collect it.`,
  }),
  ASSIGNED: ({ card }) => ({
    heading: `Your ${card} is ready to collect`,
    text: `your ${card} is ready. Please collect it from the card office.`,
  }),
  DELIVERED: ({ card }) => ({
    heading: `Your ${card} was handed over`,
    text: `your ${card} was handed over and is now in use. If you did not receive it, tell the card office at once.`,
  }),
  LOST: ({ card }) => ({
    heading: `Your ${card} was reported lost`,
    text: `your ${card} was reported lost and no longer works. If this was a mistake, contact the card office.`,
  }),
  CANCELLED: ({ card, reason }) => ({
    heading: `Your request for a ${card} was cancelled`,
    text: `your request for a ${card} was cancelled. ${reason ? `Reason: ${reason}` : 'Please ask the card office why.'}`,
  }),
};

export function cardNewsEmail(
  organization: string,
  user: Recipient,
  details: CardNewsDetails,
  url: string,
): Mail {
  const { heading, text } = CARD_NEWS[details.news](details);
  return noticeEmail(
    organization,
    user,
    {
      subject: heading,
      heading,
      text,
      note: `You get this email because you have a card of ${organization}.`,
      button: 'See your card',
    },
    url,
  );
}
