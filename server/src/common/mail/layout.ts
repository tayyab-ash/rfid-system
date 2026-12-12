export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

type LayoutOptions = {
  organization: string;
  subject: string;
  /** Shown next to the subject in most inboxes. */
  preview: string;
  heading: string;
  intro: string;
  /** Closing advice, such as what to do if the email was unexpected. */
  note: string;
  /** Trusted HTML. Everything else is escaped here. */
  content: string;
};

/** The frame shared by every email. */
export function renderLayout(options: LayoutOptions): string {
  const { content } = options;
  const [organization, subject, preview, heading, intro, note] = [
    options.organization,
    options.subject,
    options.preview,
    options.heading,
    options.intro,
    options.note,
  ].map(escapeHtml);
  return `
  <!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${subject}</title>
    </head>
    <body style="margin:0;padding:0;background-color:#f5f7fb;">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        ${preview}
      </div>

      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;background-color:#f5f7fb;background-image:radial-gradient(#d7dce5 1px, transparent 1px);background-size:20px 20px;">
        <tr>
          <td align="center" style="padding:32px 16px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;border-collapse:separate;">
              <tr>
                <td style="padding-bottom:16px;text-align:center;font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:20px;color:#667085;">
                  ${organization}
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
                                ${organization}
                              </div>
                              
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:28px;">
                        <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:28px;line-height:34px;font-weight:700;color:#101828;margin:0 0 12px 0;">
                          ${heading}
                        </div>
                        <div style="font-family:Inter, Roboto, Arial, sans-serif;font-size:15px;line-height:24px;color:#475467;margin:0 0 20px 0;">
                          ${intro}
                        </div>

                        ${content}

                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
                          <tr>
                            <td style="padding:14px 16px;background-color:#fafbfc;border:1px solid #eaecf0;border-radius:16px;font-family:Inter, Roboto, Arial, sans-serif;font-size:13px;line-height:21px;color:#475467;">
                              ${note}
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
                  Sent by ${organization}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>
`;
}
