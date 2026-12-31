import { emailTemplates, type EmailTemplateId } from "./templates.generated";

const URL_KEYS = new Set([
  "site_url",
  "catalog_url",
  "seller_url",
  "cabinet_url",
  "request_url",
  "account_settings_url",
  "personal_data_url",
  "terms_url",
  "consents_url",
  "support_url",
]);

const DEFAULT_ALLOWED_ORIGINS = [
  "https://lakomio.ru",
  "https://lakomio.example",
  "http://localhost:3000",
];

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

function assertAllowedUrl(key: string, value: string, allowedOrigins: string[]): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid email URL value: ${key}`);
  }
  const isLocalHttp =
    url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (url.protocol !== "https:" && !isLocalHttp) {
    throw new Error(`Disallowed email URL protocol: ${key}`);
  }
  if (!allowedOrigins.includes(url.origin)) {
    throw new Error(`Disallowed email URL origin: ${key}`);
  }
}

export interface RenderEmailOptions {
  allowedOrigins?: string[];
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

export function renderEmail(
  templateId: EmailTemplateId,
  values: Record<string, string | number | null | undefined>,
  options: RenderEmailOptions = {}
): RenderedEmail {
  const template = emailTemplates[templateId];
  if (!template) throw new Error(`Unknown email template: ${String(templateId)}`);
  const allowedOrigins = options.allowedOrigins ?? DEFAULT_ALLOWED_ORIGINS;

  const raw: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    const text = String(value);
    if (URL_KEYS.has(key)) assertAllowedUrl(key, text, allowedOrigins);
    raw[key] = text;
  }

  let html = template.html.replace(
    /<!-- if:([a-z_]+) -->([\s\S]*?)<!-- \/if:\1 -->/g,
    (_match, key: string, inner: string) => {
      const value = raw[key];
      return value && value.trim() !== "" ? inner : "";
    }
  );

  const interpolate = (source: string, transform: (value: string) => string): string =>
    source.replace(/\{\{([a-z_]+)\}\}/g, (_match, key: string) => {
      const value = raw[key];
      if (value === undefined) throw new Error(`Missing email value: ${key}`);
      return transform(value);
    });

  html = interpolate(html, escapeHtml);
  const subject = interpolate(template.subject, (value) =>
    escapeHtml(value.replace(/[\r\n]+/g, " "))
  );

  if (/\{\{[a-z_]+\}\}/.test(html) || /\{\{[a-z_]+\}\}/.test(subject)) {
    throw new Error(`Unresolved placeholder in template: ${templateId}`);
  }
  return { subject, html };
}
