import "server-only";
import fsp from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { formatBytes, formatLongDate, pluralize } from "@/lib/format";
import { config } from "./config";
import { newId } from "./ids";

export type MailResult = { status: "sent" } | { status: "logged" } | { status: "failed"; error: string };

export type TransferMail = {
  to: string;
  senderName: string;
  senderEmail: string;
  title: string;
  message: string | null;
  files: { name: string; size: number }[];
  url: string;
  expiresAt: number;
  hasPassword: boolean;
};

/** Of er een echte mailserver is ingesteld. Zonder SMTP_URL komt mail in DATA_DIR/outbox terecht. */
export const mailConfigured = config.smtpUrl !== null;

let transporter: Transporter | undefined;
function transport(): Transporter {
  if (!transporter) {
    transporter = config.smtpUrl
      ? nodemailer.createTransport(config.smtpUrl)
      : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  }
  return transporter;
}

/** Het kale adres uit MAIL_FROM ("Naam <adres>" of alleen een adres). */
function fromAddress(): string {
  const match = config.mailFrom.match(/<([^>]+)>/);
  return (match ? match[1] : config.mailFrom).trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderText(mail: TransferMail): string {
  const lines = [
    `${mail.senderName} (${mail.senderEmail}) heeft je ${pluralize(mail.files.length, "bestand", "bestanden")} gestuurd via Satchel.`,
    "",
    mail.title,
  ];
  if (mail.message) lines.push("", mail.message);
  lines.push("", ...mail.files.map((file) => `- ${file.name} (${formatBytes(file.size)})`));
  lines.push("", `Downloaden: ${mail.url}`);
  if (mail.hasPassword) {
    lines.push("Deze verzending is beveiligd met een wachtwoord. Vraag het wachtwoord aan de afzender.");
  }
  lines.push(`De link is geldig tot en met ${formatLongDate(mail.expiresAt)}.`);
  lines.push("", "Verwacht je deze bestanden niet? Open de link dan niet en negeer deze e-mail.");
  return lines.join("\n");
}

function renderHtml(mail: TransferMail): string {
  const files = mail.files
    .map(
      (file) => `
        <tr>
          <td style="padding:8px 0;border-top:1px solid #e9e2d6;font-size:14px;color:#1d1a16;">${escapeHtml(file.name)}</td>
          <td style="padding:8px 0 8px 16px;border-top:1px solid #e9e2d6;font-size:13px;color:#6b6358;text-align:right;white-space:nowrap;">${formatBytes(file.size)}</td>
        </tr>`,
    )
    .join("");
  const message = mail.message
    ? `<p style="margin:0 0 24px;padding:12px 16px;border-left:3px solid #b5521b;background:#f8f3ea;font-size:15px;line-height:1.55;color:#1d1a16;white-space:pre-wrap;">${escapeHtml(mail.message)}</p>`
    : "";
  const password = mail.hasPassword
    ? `<p style="margin:0 0 8px;font-size:13px;color:#6b6358;">Deze verzending is beveiligd met een wachtwoord. Vraag het wachtwoord aan de afzender.</p>`
    : "";

  return `<!doctype html>
<html lang="nl">
  <body style="margin:0;padding:32px 16px;background:#f6f2ea;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fffdf9;border:1px solid #e4dccf;border-radius:14px;">
      <tr><td style="padding:32px;">
        <p style="margin:0 0 24px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#b5521b;font-weight:600;">Satchel</p>
        <p style="margin:0 0 8px;font-size:15px;line-height:1.55;color:#6b6358;">
          <strong style="color:#1d1a16;">${escapeHtml(mail.senderName)}</strong> (${escapeHtml(mail.senderEmail)}) heeft je
          ${pluralize(mail.files.length, "bestand", "bestanden")} gestuurd.
        </p>
        <h1 style="margin:0 0 20px;font-size:24px;line-height:1.25;color:#1d1a16;font-weight:600;">${escapeHtml(mail.title)}</h1>
        ${message}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 28px;border-bottom:1px solid #e9e2d6;">${files}</table>
        <p style="margin:0 0 24px;">
          <a href="${escapeHtml(mail.url)}" style="display:inline-block;padding:12px 22px;background:#1d1a16;color:#fffdf9;text-decoration:none;border-radius:999px;font-size:15px;font-weight:600;">Bestanden downloaden</a>
        </p>
        ${password}
        <p style="margin:0 0 8px;font-size:13px;color:#6b6358;">De link is geldig tot en met ${escapeHtml(formatLongDate(mail.expiresAt))}.</p>
        <p style="margin:0;font-size:13px;color:#6b6358;">Verwacht je deze bestanden niet? Open de link dan niet en negeer deze e-mail.</p>
      </td></tr>
    </table>
  </body>
</html>`;
}

export async function sendTransferMail(mail: TransferMail): Promise<MailResult> {
  try {
    const info = await transport().sendMail({
      from: { name: `${mail.senderName} via Satchel`, address: fromAddress() },
      replyTo: { name: mail.senderName, address: mail.senderEmail },
      to: mail.to,
      subject: `${mail.senderName} heeft je bestanden gestuurd: ${mail.title}`,
      text: renderText(mail),
      html: renderHtml(mail),
    });

    if (mailConfigured) return { status: "sent" };

    // Geen mailserver ingesteld: bewaar het bericht zodat het na te lezen is.
    const outbox = path.join(config.dataDir, "outbox");
    await fsp.mkdir(outbox, { recursive: true });
    await fsp.writeFile(path.join(outbox, `${Date.now()}-${newId()}.eml`), info.message as Buffer);
    return { status: "logged" };
  } catch (error) {
    console.error("[satchel] e-mail versturen mislukt", error);
    return { status: "failed", error: "De e-mail kon niet worden verstuurd." };
  }
}
