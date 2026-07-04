const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Send insight report email
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {object} data - Insight data to include
 */
async function sendInsightEmail(to, subject, data) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error('Email credentials not configured. Set SMTP_USER and SMTP_PASS in .env');
  }

  const fromName = process.env.SMTP_FROM_NAME || 'Sawant Infotech Dashboard';
  const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;

  const html = buildEmailHTML(subject, data);

  const mailOptions = {
    from: `"${fromName}" <${fromEmail}>`,
    to,
    subject: `[Dashboard] ${subject}`,
    html,
  };

  const info = await transporter.sendMail(mailOptions);
  return { messageId: info.messageId, accepted: info.accepted };
}

function buildEmailHTML(subject, data) {
  const { insights, kpis, recommendations, generatedAt } = data;

  let kpiRows = '';
  if (kpis && kpis.length) {
    kpiRows = kpis.map(k => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;font-weight:600;">${k.name}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;">${k.unit === '₹' ? '₹' : ''}${Number(k.value).toLocaleString('en-IN')}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;color:${k.trend === 'up' ? '#10b981' : '#ef4444'};">
          ${k.trend === 'up' ? '↑' : '↓'} ${Math.abs(k.change)}%
        </td>
      </tr>
    `).join('');
  }

  let insightSection = '';
  if (insights) {
    insightSection = `
      <div style="margin:20px 0;padding:16px;background:#f0f9ff;border-radius:8px;border-left:4px solid #2563eb;">
        <h3 style="margin:0 0 8px 0;color:#1e40af;">AI Insights</h3>
        <p style="margin:0;color:#334155;line-height:1.6;">${insights}</p>
      </div>
    `;
  }

  let recommendationSection = '';
  if (recommendations && recommendations.length) {
    recommendationSection = `
      <div style="margin:20px 0;">
        <h3 style="color:#1e40af;">Recommendations</h3>
        <ul style="padding-left:20px;color:#334155;line-height:1.8;">
          ${recommendations.map(r => `<li><strong>${r.title}:</strong> ${r.text}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  return `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="font-family:'Segoe UI',Arial,sans-serif;max-width:650px;margin:0 auto;padding:20px;background:#f8fafc;">
      <div style="background:#fff;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,0.08);overflow:hidden;">
        <!-- Header -->
        <div style="background:linear-gradient(135deg,#1e40af,#3b82f6);padding:24px 32px;color:#fff;">
          <h1 style="margin:0;font-size:22px;">📊 ${subject}</h1>
          <p style="margin:6px 0 0;opacity:0.9;font-size:13px;">Sawant Infotech, Kolhapur</p>
        </div>

        <!-- Body -->
        <div style="padding:24px 32px;">
          ${kpiRows ? `
            <h3 style="color:#1e40af;margin-bottom:12px;">Key Performance Indicators</h3>
            <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
              <thead>
                <tr style="background:#f1f5f9;">
                  <th style="padding:10px 12px;text-align:left;font-size:13px;color:#64748b;">Metric</th>
                  <th style="padding:10px 12px;text-align:left;font-size:13px;color:#64748b;">Value</th>
                  <th style="padding:10px 12px;text-align:left;font-size:13px;color:#64748b;">Change</th>
                </tr>
              </thead>
              <tbody>${kpiRows}</tbody>
            </table>
          ` : ''}

          ${insightSection}
          ${recommendationSection}

          <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;">
            Generated at: ${generatedAt || new Date().toISOString()}<br>
            This is an automated report from your Business Analytics Dashboard.
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
}

module.exports = { sendInsightEmail };
