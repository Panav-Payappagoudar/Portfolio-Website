import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import validator from 'validator';
import { z } from 'zod';
import { verifySolution, extractParams } from 'altcha-lib';
import { isDisposableDomain, isProfaneText } from './blocklists.js';
import { getValidatedHmacKey, getCorsHeaders, getClientIp, logDiagnostic } from './security.js';
import {
  isReplayPersisted,
  persistReplayClaim,
  checkPersistentRateLimit,
  checkAndIncrementDailyQuota
} from './persistence.js';

dotenv.config();

// Bounded anti-replay token cache + atomic in-flight lock
const usedCaptchas = new Map();
const inFlightCaptchas = new Set();
const MAX_CACHE_ENTRIES = 1000;
const REPLAY_TTL_MS = 10 * 60 * 1000; // 10 minutes (aligned with challenge TTL)

function purgeExpiredCaptchas() {
  const now = Date.now();
  for (const [token, timestamp] of usedCaptchas.entries()) {
    if (now - timestamp > REPLAY_TTL_MS) {
      usedCaptchas.delete(token);
    }
  }
}

// Strict schema with defense against control characters, CRLF injection, and SMTP address escaping
const submissionSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(2, { message: 'Name must contain at least 2 characters' })
    .max(100, { message: 'Name must not exceed 100 characters' })
    .regex(/^[^\r\n\t\x00-\x1F\x7F]+$/, { message: 'Name contains invalid control characters' }),

  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .max(150, { message: 'Email must not exceed 150 characters' })
    .regex(/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/, {
      message: 'A valid email address is required'
    })
    .refine((val) => {
      const domain = val.split('@')[1];
      return !isDisposableDomain(domain);
    }, { message: 'Disposable/burner email domains are prohibited.' }),

  message: z
    .string({ required_error: 'Message is required' })
    .trim()
    .min(5, { message: 'Message must contain at least 5 characters' })
    .max(2000, { message: 'Message must not exceed 2000 characters' }),

  topic: z
    .enum([
      'General Inquiry',
      'Internship / Engineering Role',
      'Research Collaboration',
      'Project / Technical Question'
    ])
    .optional(),

  consent: z
    .literal(true, { message: 'Please confirm your communication consent before submitting.' }),

  altcha: z
    .string({ required_error: 'CAPTCHA verification token is required' })
    .trim()
    .min(1, { message: 'CAPTCHA verification token is required' })
    .max(4096, { message: 'CAPTCHA token exceeds maximum allowable length' }),

  _honeypot: z
    .string()
    .optional()
    .or(z.literal(''))
}).strict();

const SITE_URL = 'https://panav.xyz';
const CONTACT_EMAIL = 'panav.p@proton.me';
const CAL_URL = 'https://cal.com/panav-payappagoudar/consulting';

function sanitizeHeaderValue(value) {
  return String(value ?? '').replace(/[\r\n\t"<>\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlWithBreaks(value) {
  return validator.escape(String(value ?? '')).replace(/\r\n|\r|\n/g, '<br>');
}

function getGreetingName(cleanName) {
  const tokens = cleanName.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 'there';
  const first = tokens[0];
  if (first.length <= 2 || /^(mr|mrs|ms|dr|prof)\.?$/i.test(first)) {
    return cleanName;
  }
  return first;
}

function formatTimestampIST(date) {
  try {
    const formatted = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kolkata'
    }).format(date);
    return `${formatted} IST`;
  } catch {
    return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
  }
}

function buildEmailShell({ title, preheader, eyebrowLeft, eyebrowRight, contentHtml, footerHtml }) {
  const safeTitle = validator.escape(title);
  const safePreheader = validator.escape(preheader);
  const safeEyebrowLeft = validator.escape(eyebrowLeft);
  const safeEyebrowRight = validator.escape(eyebrowRight);

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${safeTitle}</title>
  <style type="text/css">
    html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; -webkit-text-size-adjust: 100% !important; -ms-text-size-adjust: 100% !important; }
    table, td { mso-table-lspace: 0pt !important; mso-table-rspace: 0pt !important; }
    a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font-size: inherit !important; font-family: inherit !important; font-weight: inherit !important; line-height: inherit !important; }
    @media only screen and (max-width: 600px) {
      .email-outer-pad { padding: 16px 10px 24px 10px !important; }
      .email-section-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .email-body-pad { padding: 24px 20px 24px 20px !important; }
      .email-label-col { width: 74px !important; }
      .email-cta-table { width: 100% !important; }
      .email-cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
      .email-stack-cell { display: block !important; width: 100% !important; text-align: left !important; padding-top: 2px !important; padding-bottom: 2px !important; }
    }
  </style>
</head>
<body id="body" style="margin:0;padding:0;width:100%;background-color:#F6F6F5;color:#0B0B0C;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#F6F6F5;">${safePreheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#F6F6F5;margin:0;padding:0;mso-table-lspace:0pt;mso-table-rspace:0pt;">
    <tr>
      <td align="center" class="email-outer-pad" style="padding:36px 16px 40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:580px;background-color:#FFFFFF;border:1px solid #E5E5E3;border-top:2px solid #0B0B0C;border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;">
          <tr>
            <td class="email-section-pad" style="padding:20px 32px;border-bottom:1px solid #E5E5E3;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" style="font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#0B0B0C;line-height:1.4;">${safeEyebrowLeft}</td>
                  <td align="right" style="font-size:11px;font-weight:500;letter-spacing:0.12em;text-transform:uppercase;color:#66666E;line-height:1.4;">${safeEyebrowRight}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="email-body-pad" style="padding:32px 32px 30px 32px;">
              ${contentHtml}
            </td>
          </tr>
          <tr>
            <td class="email-section-pad" style="padding:18px 32px;background-color:#FAFAFA;border-top:1px solid #E5E5E3;">
              ${footerHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildOwnerEmail({ smtpUser, recipientEmail, name, sanitizedHeaderName, email, safeTopic, message, clientIp, receivedAt }) {
  const greetingName = getGreetingName(sanitizedHeaderName);
  const replySubject = safeTopic ? `Re: ${safeTopic}` : 'Re: Your inquiry on panav.xyz';
  const emailSubject = safeTopic ? `${safeTopic} — ${sanitizedHeaderName}` : `New inquiry — ${sanitizedHeaderName}`;
  const replyHref = escapeAttr(`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(replySubject)}`);
  const plainSnippet = message.replace(/\s+/g, ' ').trim().slice(0, 120);
  const safeName = validator.escape(name);
  const safeEmail = validator.escape(email);
  const topicRowHtml = safeTopic
    ? `\n      <tr>
        <td class="email-label-col" style="padding:11px 12px 11px 0;width:96px;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:11px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#66666E;">Topic</td>
        <td style="padding:11px 0;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:14px;line-height:1.45;color:#0B0B0C;">${validator.escape(safeTopic)}</td>
      </tr>`
    : '';
  const safeReceivedAt = validator.escape(receivedAt);
  const safeIp = validator.escape(clientIp);
  const safeGreeting = validator.escape(greetingName);
  const messageHtml = escapeHtmlWithBreaks(message);

  const contentHtml = `
    <h1 style="margin:0 0 6px 0;font-size:24px;font-weight:600;letter-spacing:-0.025em;line-height:1.25;color:#0B0B0C;">New inquiry</h1>
    <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#66666E;">Submitted through the contact form on panav.xyz.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-top:1px solid #E5E5E3;border-collapse:collapse;margin-bottom:26px;">
      <tr>
        <td class="email-label-col" style="padding:11px 12px 11px 0;width:96px;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:11px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#66666E;">From</td>
        <td style="padding:11px 0;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:14px;font-weight:500;line-height:1.45;color:#0B0B0C;word-break:break-word;">${safeName}</td>
      </tr>
      <tr>
        <td class="email-label-col" style="padding:11px 12px 11px 0;width:96px;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:11px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#66666E;">Email</td>
        <td style="padding:11px 0;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:14px;line-height:1.45;color:#0B0B0C;word-break:break-all;overflow-wrap:anywhere;"><a href="mailto:${escapeAttr(email)}" style="color:#0B0B0C;text-decoration:underline;text-underline-offset:2px;"><span style="color:#0B0B0C;text-decoration:underline;">${safeEmail}</span></a></td>
      </tr>${topicRowHtml}
      <tr>
        <td class="email-label-col" style="padding:11px 12px 11px 0;width:96px;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:11px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#66666E;">Received</td>
        <td style="padding:11px 0;vertical-align:top;border-bottom:1px solid #E5E5E3;font-size:14px;line-height:1.45;color:#3E3E44;">${safeReceivedAt}</td>
      </tr>
    </table>

    <p style="margin:0 0 10px 0;font-size:11px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#66666E;">Message</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#F6F6F5;border:1px solid #E5E5E3;border-collapse:collapse;margin-bottom:26px;">
      <tr>
        <td style="padding:20px 22px;font-size:14px;line-height:1.7;color:#1E1E22;word-break:break-word;overflow-wrap:anywhere;">${messageHtml}</td>
      </tr>
    </table>

    <table role="presentation" class="email-cta-table" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="background-color:#0B0B0C;">
          <a href="${replyHref}" class="email-cta-btn" style="display:inline-block;padding:12px 20px;font-size:13px;font-weight:500;letter-spacing:0.01em;color:#F6F6F5;text-decoration:none;border:1px solid #0B0B0C;"><span style="color:#F6F6F5;text-decoration:none;">Reply to ${safeGreeting} &rarr;</span></a>
        </td>
      </tr>
    </table>
  `;

  const footerHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td align="left" class="email-stack-cell" style="font-size:11px;line-height:1.5;color:#66666E;"><a href="${SITE_URL}/contact" style="color:#66666E;text-decoration:none;">panav.xyz/contact</a></td>
        <td align="right" class="email-stack-cell" style="font-size:11px;line-height:1.5;color:#8A8A92;">IP ${safeIp}</td>
      </tr>
    </table>
  `;

  return {
    from: `"${sanitizedHeaderName} via panav.xyz" <${smtpUser}>`,
    to: recipientEmail,
    replyTo: email,
    subject: emailSubject,
    text: [
      `NEW INQUIRY — PANAV.XYZ`,
      ``,
      `From: ${name}`,
      `Email: ${email}`,
      ...(safeTopic ? [`Topic: ${safeTopic}`] : []),
      `Received: ${receivedAt}`,
      `Client IP: ${clientIp}`,
      ``,
      `Message:`,
      `${message}`,
      ``,
      `---`,
      `Sent via ${SITE_URL}/contact`
    ].join('\n'),
    html: buildEmailShell({
      title: emailSubject,
      preheader: `${name}: ${plainSnippet}`,
      eyebrowLeft: 'panav.xyz',
      eyebrowRight: 'Inbound Inquiry',
      contentHtml,
      footerHtml
    })
  };
}

function buildAcknowledgmentEmail({ smtpUser, replyToEmail, name, sanitizedHeaderName, email, safeTopic, message, receivedAt }) {
  const greetingName = getGreetingName(sanitizedHeaderName);
  const safeGreeting = validator.escape(greetingName);
  const boxLabel = safeTopic ? validator.escape(safeTopic) : 'Message';
  const emailSubject = safeTopic ? `Message received — ${safeTopic}` : 'Message received — Panav Payappagoudar';
  const safeReceivedAt = validator.escape(receivedAt);
  const messageHtml = escapeHtmlWithBreaks(message);

  const contentHtml = `
    <h1 style="margin:0 0 20px 0;font-size:24px;font-weight:600;letter-spacing:-0.025em;line-height:1.25;color:#0B0B0C;">Message received</h1>

    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.7;color:#0B0B0C;">Hi ${safeGreeting},</p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.7;color:#3E3E44;">Thanks for getting in touch through <a href="${SITE_URL}" style="color:#0B0B0C;text-decoration:underline;text-underline-offset:2px;"><span style="color:#0B0B0C;text-decoration:underline;">panav.xyz</span></a>. I've received your message and will reply directly once I've had a chance to read through it.</p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.7;color:#3E3E44;">For your records, here is a copy of what you submitted:</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#F6F6F5;border:1px solid #E5E5E3;border-collapse:collapse;margin-bottom:24px;">
      <tr>
        <td style="padding:12px 20px;border-bottom:1px solid #E5E5E3;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td align="left" class="email-stack-cell" style="font-size:11px;font-weight:500;letter-spacing:0.1em;text-transform:uppercase;color:#66666E;line-height:1.4;">${boxLabel}</td>
              <td align="right" class="email-stack-cell" style="font-size:11px;color:#66666E;line-height:1.4;">${safeReceivedAt}</td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 20px;font-size:14px;line-height:1.7;color:#1E1E22;word-break:break-word;overflow-wrap:anywhere;">${messageHtml}</td>
      </tr>
    </table>

    <p style="margin:0 0 26px 0;font-size:13px;line-height:1.65;color:#66666E;">If you'd like to add more context, simply reply to this email. For time-sensitive discussions, you can also <a href="${CAL_URL}" target="_blank" rel="noopener noreferrer" style="color:#0B0B0C;font-weight:600;text-decoration:underline;text-underline-offset:3px;"><span style="color:#0B0B0C;font-weight:600;text-decoration:underline;">schedule a time directly &#8599;</span></a>.</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-top:1px solid #E5E5E3;border-collapse:collapse;">
      <tr>
        <td style="padding-top:18px;font-size:14px;line-height:1.6;color:#0B0B0C;">
          <strong style="font-weight:600;color:#0B0B0C;">Panav Payappagoudar</strong><br>
          <span style="font-size:13px;color:#66666E;"><a href="${SITE_URL}" style="color:#66666E;text-decoration:none;">panav.xyz</a> &nbsp;&middot;&nbsp; <a href="mailto:${CONTACT_EMAIL}" style="color:#66666E;text-decoration:none;">${CONTACT_EMAIL}</a></span>
        </td>
      </tr>
    </table>
  `;

  const footerHtml = `
    <p style="margin:0;font-size:11px;line-height:1.6;color:#66666E;">This is an automated confirmation sent because this email address was submitted on <a href="${SITE_URL}/contact" style="color:#66666E;text-decoration:underline;"><span style="color:#66666E;text-decoration:underline;">panav.xyz/contact</span></a>. If this wasn't you, you can safely disregard it.</p>
  `;

  return {
    from: `"Panav Payappagoudar" <${smtpUser}>`,
    to: email,
    replyTo: replyToEmail,
    subject: emailSubject,
    headers: {
      'Auto-Submitted': 'auto-replied',
      'X-Auto-Response-Suppress': 'All',
      Precedence: 'bulk'
    },
    text: [
      `Hi ${greetingName},`,
      ``,
      `Thanks for getting in touch through ${SITE_URL}. I've received your message and will reply directly once I've had a chance to read through it.`,
      ``,
      `For your records, here is a copy of what you submitted:`,
      ``,
      ...(safeTopic ? [`Topic: ${safeTopic}`] : []),
      `Sent: ${receivedAt}`,
      ``,
      `${message}`,
      ``,
      `If you'd like to add more context, simply reply to this email. For time-sensitive discussions, you can also schedule a time directly: ${CAL_URL}`,
      ``,
      `Panav Payappagoudar`,
      `panav.xyz · ${CONTACT_EMAIL}`,
      ``,
      `---`,
      `Automated confirmation for ${name} (${email}). If you did not submit this form, you can safely disregard this email.`
    ].join('\n'),
    html: buildEmailShell({
      title: emailSubject,
      preheader: `Thanks for reaching out via panav.xyz. I've received your message and will reply directly.`,
      eyebrowLeft: 'Panav Payappagoudar',
      eyebrowRight: 'Confirmation',
      contentHtml,
      footerHtml
    })
  };
}

export async function handler(event) {
  const origin = event.headers?.origin || event.headers?.Origin || '';
  const corsHeaders = getCorsHeaders(origin, 'POST, OPTIONS');

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: corsHeaders,
      body: JSON.stringify({ success: false, code: 'METHOD_NOT_ALLOWED', message: 'Method Not Allowed' })
    };
  }

  const clientIp = getClientIp(event);

  // 1. Resource Exhaustion Defense: Restrict incoming body size (Max 20KB)
  const rawBodyStr = event.isBase64Encoded && typeof event.body === 'string'
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : (event.body || '');

  if (Buffer.byteLength(rawBodyStr, 'utf8') > 20480) {
    const correlationId = logDiagnostic('PAYLOAD_TOO_LARGE', { endpoint: 'submit', clientIp, size: Buffer.byteLength(rawBodyStr, 'utf8') });
    return {
      statusCode: 413,
      headers: corsHeaders,
      body: JSON.stringify({
        success: false,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Payload exceeds maximum permissible size.',
        correlationId
      })
    };
  }

  // 2. Client IP Rate Limiting (Separate attempt throttling from successful send quota)
  const attemptLimit = await checkPersistentRateLimit(event, `submit_attempt_${clientIp}`, 30, 60 * 60 * 1000);
  if (!attemptLimit.allowed) {
    const correlationId = logDiagnostic('RATE_LIMITED', { endpoint: 'submit', clientIp, type: 'attempts' });
    return {
      statusCode: 429,
      headers: {
        ...corsHeaders,
        'Retry-After': '3600'
      },
      body: JSON.stringify({
        success: false,
        code: 'RATE_LIMITED',
        message: 'Too many submission attempts from this IP. Please try again later.',
        correlationId
      })
    };
  }

  try {
    let body;
    try {
      body = JSON.parse(rawBodyStr || '{}');
    } catch {
      const correlationId = logDiagnostic('INVALID_PAYLOAD', { endpoint: 'submit', clientIp, reason: 'Malformed JSON' });
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'INVALID_PAYLOAD',
          message: 'Invalid JSON payload.',
          correlationId
        })
      };
    }

    const parseResult = submissionSchema.safeParse(body);
    if (!parseResult.success) {
      const firstError = parseResult.error.issues?.[0]?.message || parseResult.error.errors?.[0]?.message || 'Invalid input provided.';
      const correlationId = logDiagnostic('INVALID_PAYLOAD', { endpoint: 'submit', clientIp, reason: firstError });
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'INVALID_PAYLOAD',
          message: firstError,
          correlationId
        })
      };
    }

    const { name, email, message, topic, altcha, _honeypot } = parseResult.data;

    // 3. Honeypot check (Silent 200 OK drop)
    if (_honeypot && _honeypot.trim().length > 0) {
      logDiagnostic('HONEYPOT_TRIGGERED', { endpoint: 'submit', clientIp });
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, message: 'Message sent successfully!' })
      };
    }

    // 4. Cryptographic Configuration Check (Fail closed if secret is unconfigured)
    const hmacKey = getValidatedHmacKey();
    if (!hmacKey) {
      const correlationId = logDiagnostic('MISSING_CONFIG', { endpoint: 'submit', clientIp });
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'MISSING_CONFIG',
          message: 'Security verification service is temporarily unavailable.',
          correlationId
        })
      };
    }

    // 5. Altcha Parameter Extraction and Expiration Check
    let altchaParams = null;
    try {
      altchaParams = extractParams(altcha);
    } catch {
      const correlationId = logDiagnostic('INVALID_PAYLOAD', { endpoint: 'submit', clientIp, reason: 'Failed to decode Altcha token' });
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'INVALID_PAYLOAD',
          message: 'Invalid verification token format. Please re-verify.',
          correlationId
        })
      };
    }

    const expiresSec = altchaParams?.expires || altchaParams?.expire;
    if (expiresSec) {
      const expDate = new Date(parseInt(expiresSec, 10) * 1000);
      if (!Number.isNaN(expDate.getTime()) && expDate.getTime() < Date.now()) {
        const correlationId = logDiagnostic('EXPIRED_CHALLENGE', { endpoint: 'submit', clientIp, expiredAt: expDate.toISOString() });
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            code: 'EXPIRED_CHALLENGE',
            message: 'Security challenge has expired. Please verify the checkbox again.',
            correlationId
          })
        };
      }
    }

    const replayRejectedResponse = () => {
      const correlationId = logDiagnostic('REPLAY_REJECTED', { endpoint: 'submit', clientIp });
      return {
        statusCode: 400,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'REPLAY_REJECTED',
          message: 'Verification token has already been used. Please re-verify.',
          correlationId
        })
      };
    };

    // 6. Atomic Anti-Replay Check: claim the synchronous in-flight lock BEFORE any await
    purgeExpiredCaptchas();
    if (usedCaptchas.has(altcha) || inFlightCaptchas.has(altcha)) {
      return replayRejectedResponse();
    }

    inFlightCaptchas.add(altcha);
    let isSignatureValid = false;
    try {
      if (await isReplayPersisted(event, altcha)) {
        return replayRejectedResponse();
      }
      try {
        isSignatureValid = await verifySolution(altcha, hmacKey);
      } catch (cryptoErr) {
        const correlationId = logDiagnostic('SIGNATURE_FAILED', { endpoint: 'submit', clientIp, reason: cryptoErr.message });
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            code: 'SIGNATURE_FAILED',
            message: 'Security verification failed. Please try again.',
            correlationId
          })
        };
      }

      if (!isSignatureValid) {
        const correlationId = logDiagnostic('SIGNATURE_FAILED', { endpoint: 'submit', clientIp, reason: 'Hash or signature mismatch' });
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            code: 'SIGNATURE_FAILED',
            message: 'Invalid CAPTCHA solution. Please try again.',
            correlationId
          })
        };
      }

      const blobClaimed = await persistReplayClaim(event, altcha, REPLAY_TTL_MS);
      if (!blobClaimed) {
        const correlationId = logDiagnostic('REPLAY_REJECTED', { endpoint: 'submit', clientIp });
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({
            success: false,
            code: 'REPLAY_REJECTED',
            message: 'Verification token has already been used. Please re-verify.',
            correlationId
          })
        };
      }

      // Record verified token into bounded anti-replay cache atomically before releasing lock
      if (usedCaptchas.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = usedCaptchas.keys().next().value;
        if (oldestKey) usedCaptchas.delete(oldestKey);
      }
      usedCaptchas.set(altcha, Date.now());
    } finally {
      inFlightCaptchas.delete(altcha);
    }

    // 7. Profanity Shadow-Ban
    if (isProfaneText(name) || isProfaneText(message)) {
      logDiagnostic('PROFANITY_SHADOW_BAN', { endpoint: 'submit', clientIp });
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({ success: true, message: 'Message sent successfully!' })
      };
    }

    // 8. Verify SMTP Availability
    if (!process.env.EMAIL_USER?.trim() || !process.env.EMAIL_PASS?.trim()) {
      const correlationId = logDiagnostic('SMTP_UNAVAILABLE', { endpoint: 'submit', clientIp });
      return {
        statusCode: 503,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'SMTP_UNAVAILABLE',
          message: 'Email service is temporarily unavailable. Please email directly at panav.p@proton.me.',
          correlationId
        })
      };
    }

    // 9. Global UTC Daily Outbound Quota Guard
    const quotaResult = await checkAndIncrementDailyQuota(event);
    if (!quotaResult.allowed) {
      const correlationId = logDiagnostic('DAILY_QUOTA_EXCEEDED', { endpoint: 'submit', clientIp });
      return {
        statusCode: 429,
        headers: {
          ...corsHeaders,
          'Retry-After': '3600'
        },
        body: JSON.stringify({
          success: false,
          code: 'DAILY_QUOTA_EXCEEDED',
          message: 'Daily message quota reached. Please email directly at panav.p@proton.me.',
          correlationId
        })
      };
    }

    // 10. Send Owner Notification + Sender Acknowledgment Emails (bounded network timeouts)
    const smtpUser = process.env.EMAIL_USER.trim();
    const sanitizedHeaderName = sanitizeHeaderValue(name) || 'Visitor';
    const safeTopic = typeof topic === 'string' ? topic.trim() : '';
    const rawRecipient = (process.env.NOTIFICATION_EMAIL || smtpUser || CONTACT_EMAIL).trim();
    const recipientEmail = validator.isEmail(rawRecipient) ? rawRecipient : smtpUser;
    const rawAckReplyTo = (process.env.NOTIFICATION_EMAIL || CONTACT_EMAIL).trim();
    const ackReplyToEmail = validator.isEmail(rawAckReplyTo) ? rawAckReplyTo : CONTACT_EMAIL;
    const receivedAt = formatTimestampIST(new Date());

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
      auth: {
        user: smtpUser,
        pass: process.env.EMAIL_PASS.replace(/\s+/g, '')
      }
    });

    const ownerMailOptions = buildOwnerEmail({
      smtpUser,
      recipientEmail,
      name,
      sanitizedHeaderName,
      email,
      safeTopic,
      message,
      clientIp,
      receivedAt
    });

    try {
      await transporter.sendMail(ownerMailOptions);
    } catch (smtpErr) {
      const correlationId = logDiagnostic('SMTP_FAILED', { endpoint: 'submit', clientIp, reason: smtpErr.message });
      return {
        statusCode: 500,
        headers: corsHeaders,
        body: JSON.stringify({
          success: false,
          code: 'SMTP_FAILED',
          message: 'Unable to deliver message at this time. Please email directly at panav.p@proton.me.',
          correlationId
        })
      };
    }

    // Best-effort sender acknowledgment: never fail an already-delivered inquiry if the ack bounces
    const ackMailOptions = buildAcknowledgmentEmail({
      smtpUser,
      replyToEmail: ackReplyToEmail,
      name,
      sanitizedHeaderName,
      email,
      safeTopic,
      message,
      receivedAt
    });

    try {
      await transporter.sendMail(ackMailOptions);
    } catch (ackErr) {
      logDiagnostic('ACK_SMTP_FAILED', { endpoint: 'submit', clientIp, reason: ackErr.message });
    }

    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ success: true, message: 'Message sent successfully!' })
    };
  } catch (error) {
    const correlationId = logDiagnostic('UNCAUGHT_SUBMISSION_ERROR', { endpoint: 'submit', clientIp, reason: error.message });
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({
        success: false,
        code: 'INTERNAL_ERROR',
        message: 'An unexpected internal error occurred.',
        correlationId
      })
    };
  }
}

