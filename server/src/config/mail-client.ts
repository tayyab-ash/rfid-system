import { Resend } from 'resend';
import { ENV } from './env.config';
import { Logger } from '@nestjs/common';

const resend = new Resend(ENV.RESEND_API_KEY);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const buildOtpEmailHtml = (username: string, otp: string): string => {
  const safeUser = escapeHtml(username);
  const safeOtp = escapeHtml(otp);
  return `
  <!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>RFID System Login OTP</title>
    </head>
    <body style="margin:0;padding:0;background-color:#f5f7fb;">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        Your RFID System login code is ${safeOtp}. It expires in 10 minutes.
      </div>

      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;background-color:#f5f7fb;background-image:radial-gradient(#d7dce5 1px, transparent 1px);background-size:20px 20px;">
        <tr>
          <td align="center" style="padding:32px 16px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;border-collapse:separate;">
              <tr>
                <td style="padding-bottom:16px;text-align:center;font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:20px;color:#667085;">
                  Secure sign-in for RFID System
                </td>
              </tr>
              <tr>
                <td style="background:linear-gradient(180deg,#ffffff 0%,#fbfcfe 100%);border:1px solid #e4e7ec;border-radius:24px;box-shadow:0 20px 45px rgba(15,23,42,0.08);padding:0;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                    <tr>
                      <td style="padding:28px 28px 20px 28px;border-bottom:1px solid #eef2f6;">
                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                          <tr>
                            <td valign="middle">
                              <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:18px;line-height:24px;font-weight:700;color:#101828;">
                                RFID System
                              </div>
                              <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:20px;color:#667085;">
                                Login verification code
                              </div>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:28px;">
                        <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:28px;line-height:34px;font-weight:700;color:#101828;margin:0 0 12px 0;">
                          Login to your account
                        </div>
                        <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:15px;line-height:24px;color:#475467;margin:0 0 20px 0;">
                          Hello ${safeUser}, use the one-time password below to continue signing in. This message follows the same clean card style as your app so the verification step feels consistent.
                        </div>

                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;margin:0 0 20px 0;">
                          <tr>
                            <td style="background:linear-gradient(180deg,#f8fafc 0%,#f2f4f7 100%);border:1px solid #e4e7ec;border-radius:20px;padding:20px;">
                              <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#667085;margin:0 0 10px 0;">
                                One-time password
                              </div>
                              <div style="background:linear-gradient(180deg,#0d6b84 0%,#015f78 100%);padding:18px 16px;text-align:center;font-family:Roboto, Inter, Arial, sans-serif;font-size:34px;line-height:38px;font-weight:700;letter-spacing:10px;color:#ecfeff;">
                                ${safeOtp}
                              </div>
                              <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:20px;color:#667085;margin:12px 0 0 0;text-align:center;">
                                Valid for 10 minutes
                              </div>
                            </td>
                          </tr>
                        </table>

                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                          <tr>
                            <td style="padding:14px 16px;background-color:#fafbfc;border:1px solid #eaecf0;border-radius:16px;font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:21px;color:#475467;">
                              If you did not request this code, you can safely ignore this email. Do not share the OTP with anyone.
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding-top:16px;text-align:center;font-family:Inter, Roboto, Arial, sans-serif;font-size:12px;line-height:18px;color:#98a2b3;">
                  RFID System authentication email
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>
`;
};

const buildOtpEmailText = (username: string, otp: string): string =>
  `RFID System Login OTP

Hello ${username.replace(/[\r\n]/g, ' ')},

Use this one-time password to sign in: ${otp.replace(/[\r\n]/g, '')}

This code is valid for 10 minutes. If you did not request it, you can ignore this email.`;

export const sendOTPEmail = async (
  to: string,
  username: string,
  otp: string,
): Promise<{ success: boolean; messageId?: string; error?: string }> => {
  try {
    const { data, error } = await resend.emails.send({
      from: 'RFID System <onboarding@resend.dev>',
      to: to,
      subject: 'Your RFID System sign-in code',
      html: buildOtpEmailHtml(username, otp),
      text: buildOtpEmailText(username, otp),
    });

    if (error) {
      Logger.error(error.message);
      return { success: false, error: error.message };
    }

    return { success: true, messageId: data?.id };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    Logger.error(message);
    return { success: false, error: message };
  }
};
