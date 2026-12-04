"use strict";

const sharp = require("sharp");

/**
 * Escapes special XML characters so dynamic text renders safely inside SVG.
 */
function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Splits long text into at most `maxLines` lines capped cleanly to fit certificate width.
 */
function wrapText(text, maxCharsPerLine = 46, maxLines = 2) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["Campus Event"];

  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, maxCharsPerLine - 3) + "...");
        current = "";
      }
      if (lines.length === maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] =
      last.length > maxCharsPerLine - 3
        ? `${last.slice(0, maxCharsPerLine - 3)}...`
        : `${last}...`;
  }

  return lines;
}

/**
 * Renders a high-resolution (1400x990) participation certificate PNG buffer.
 */
async function generateCertificatePngBuffer({
  universityName = "Northern University Bangladesh",
  studentName = "Registered Student",
  studentId = "N/A",
  department = "General",
  eventTitle = "University Event",
  clubName = "University Club",
  adminName = "Club Moderator",
  venue = "Campus Auditorium",
  eventDate = new Date(),
  issuedAt = new Date(),
  ticketId = "EVENTFLOW-CERT",
}) {
  const safeUniversity = escapeXml(universityName.toUpperCase());
  const safeStudent = escapeXml(studentName);
  const safeStudentMeta = escapeXml(
    `Student ID: ${studentId || "N/A"}   •   Department: ${department || "General"}`
  );
  const safeClub = escapeXml(clubName);
  const safeAdmin = escapeXml(adminName);
  const safeTicket = escapeXml(ticketId);
  const safeVenue = escapeXml(venue || "Campus Venue");

  const formattedEventDate = (() => {
    const d = eventDate instanceof Date ? eventDate : new Date(eventDate);
    if (Number.isNaN(d.getTime())) return "Official Campus Event";
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  })();

  const formattedIssuedDate = (() => {
    const d = issuedAt instanceof Date ? issuedAt : new Date(issuedAt);
    if (Number.isNaN(d.getTime())) return new Date().toLocaleDateString("en-US");
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  })();

  const eventLines = wrapText(eventTitle, 44, 2).map(escapeXml);
  const isTwoLineTitle = eventLines.length > 1;
  const eventSvg = isTwoLineTitle
    ? `
      <text x="700" y="542" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="31" font-weight="700" fill="#0f172a">${eventLines[0]}</text>
      <text x="700" y="582" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="31" font-weight="700" fill="#0f172a">${eventLines[1]}</text>
    `
    : `
      <text x="700" y="562" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="34" font-weight="700" fill="#0f172a">${eventLines[0]}</text>
    `;

  const clubY = isTwoLineTitle ? 635 : 624;
  const metaY = isTwoLineTitle ? 672 : 663;
  const eventBoxHeight = isTwoLineTitle ? 102 : 84;
  const eventBoxY = isTwoLineTitle ? 500 : 508;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1400" height="990" viewBox="0 0 1400 990" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fffdf9" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#f8faff" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ea580c" />
      <stop offset="50%" stop-color="#d97706" />
      <stop offset="100%" stop-color="#4338ca" />
    </linearGradient>
    <linearGradient id="navyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" />
      <stop offset="100%" stop-color="#1e1b4b" />
    </linearGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f59e0b" />
      <stop offset="50%" stop-color="#d97706" />
      <stop offset="100%" stop-color="#b45309" />
    </linearGradient>
    <linearGradient id="bannerBg" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#fff7ed" />
      <stop offset="50%" stop-color="#eef2ff" />
      <stop offset="100%" stop-color="#fff7ed" />
    </linearGradient>
  </defs>

  <!-- Outer Canvas -->
  <rect width="1400" height="990" fill="url(#bgGrad)" />

  <!-- Subtle Background Decorative Corners -->
  <polygon points="0,0 240,0 0,240" fill="#0f172a" opacity="0.06" />
  <polygon points="1400,0 1160,0 1400,240" fill="#4338ca" opacity="0.06" />
  <polygon points="0,990 240,990 0,750" fill="#ea580c" opacity="0.05" />
  <polygon points="1400,990 1160,990 1400,750" fill="#0f172a" opacity="0.06" />

  <!-- Ornamental Frames -->
  <rect x="34" y="34" width="1332" height="922" rx="18" fill="none" stroke="url(#navyGrad)" stroke-width="5" />
  <rect x="48" y="48" width="1304" height="894" rx="12" fill="none" stroke="url(#goldGrad)" stroke-width="2" />
  <rect x="60" y="60" width="1280" height="870" rx="8" fill="none" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="6 4" />

  <!-- Top Accent Ribbon -->
  <rect x="470" y="34" width="460" height="8" rx="4" fill="url(#accentGrad)" />

  <!-- Header: University & Platform -->
  <text x="700" y="122" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="23" font-weight="800" letter-spacing="4.5" fill="#0f172a">${safeUniversity}</text>
  <text x="700" y="152" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="3.5" fill="#ea580c">EVENTFLOW  •  OFFICIAL CAMPUS ACTIVITY CERTIFICATION</text>

  <!-- Ornamental Divider under University -->
  <line x1="410" y1="176" x2="660" y2="176" stroke="#d97706" stroke-width="1.5" opacity="0.7" />
  <circle cx="700" cy="176" r="5" fill="#d97706" />
  <line x1="740" y1="176" x2="990" y2="176" stroke="#d97706" stroke-width="1.5" opacity="0.7" />

  <!-- Main Certificate Title -->
  <text x="700" y="242" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="52" font-weight="700" letter-spacing="3" fill="#0f172a">CERTIFICATE</text>
  <text x="700" y="280" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="19" font-weight="700" letter-spacing="7" fill="#4338ca">OF PARTICIPATION</text>

  <!-- Presented To -->
  <text x="700" y="338" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="19" font-style="italic" fill="#475569">This is proudly presented to</text>

  <!-- Student Name -->
  <text x="700" y="405" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="50" font-weight="700" fill="#1e1b4b">${safeStudent}</text>
  <line x1="330" y1="422" x2="1070" y2="422" stroke="url(#accentGrad)" stroke-width="2.5" opacity="0.85" />

  <!-- Student ID & Department -->
  <text x="700" y="452" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="15" font-weight="600" letter-spacing="0.8" fill="#475569">${safeStudentMeta}</text>

  <!-- Statement -->
  <text x="700" y="489" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="17" fill="#334155">for active attendance and valuable participation in the event</text>

  <!-- Event Title Highlight Box -->
  <rect x="210" y="${eventBoxY}" width="980" height="${eventBoxHeight}" rx="14" fill="url(#bannerBg)" stroke="#fed7aa" stroke-width="1.5" />
  ${eventSvg}

  <!-- Organized by Club -->
  <text x="700" y="${clubY}" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="19" fill="#334155">
    Organized by <tspan font-weight="800" fill="#4338ca">${safeClub}</tspan>
  </text>

  <!-- Date & Venue -->
  <text x="700" y="${metaY}" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="14" font-weight="600" fill="#64748b">
    Held on ${escapeXml(formattedEventDate)}   •   Venue: ${safeVenue}
  </text>

  <!-- Bottom Signature & Seal Row -->
  <!-- Left: Club Admin Handwritten Signature + Name -->
  <g transform="translate(170, 745)">
    <text x="160" y="34" text-anchor="middle" font-family="'Segoe Script', 'Brush Script MT', Georgia, serif" font-size="28" font-style="italic" font-weight="700" fill="#1e1b4b">${safeAdmin}</text>
    <!-- Expressive Signature Underline Flourish -->
    <path d="M 70 50 Q 155 39 250 48 Q 210 55 125 54" fill="none" stroke="#4338ca" stroke-width="1.8" stroke-linecap="round" opacity="0.65" />
    <line x1="15" y1="64" x2="305" y2="64" stroke="#334155" stroke-width="1.8" />
    <text x="160" y="88" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="15" font-weight="700" fill="#0f172a">${safeAdmin}</text>
    <text x="160" y="108" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="12" font-weight="600" letter-spacing="0.8" fill="#64748b">Club Admin &amp; Moderator</text>
    <text x="160" y="126" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="12" font-weight="700" fill="#4338ca">${safeClub}</text>
  </g>

  <!-- Center: Verified Official Seal -->
  <g transform="translate(700, 818)">
    <circle cx="0" cy="0" r="68" fill="url(#goldGrad)" opacity="0.16" />
    <circle cx="0" cy="0" r="60" fill="none" stroke="url(#goldGrad)" stroke-width="3" />
    <circle cx="0" cy="0" r="51" fill="none" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="4 3" />
    <circle cx="0" cy="0" r="43" fill="url(#navyGrad)" />
    <text x="0" y="-10" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="9.5" font-weight="800" letter-spacing="1.4" fill="#fbbf24">VERIFIED</text>
    <text x="0" y="6" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="10.5" font-weight="800" letter-spacing="0.8" fill="#ffffff">EVENTFLOW</text>
    <text x="0" y="21" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="8.5" font-weight="700" letter-spacing="1.2" fill="#fdba74">PRESENT</text>
  </g>

  <!-- Right: Issue Date & Verification Ticket ID -->
  <g transform="translate(910, 745)">
    <text x="160" y="42" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="20" font-weight="700" fill="#0f172a">${escapeXml(formattedIssuedDate)}</text>
    <line x1="15" y1="62" x2="305" y2="62" stroke="#334155" stroke-width="1.8" />
    <text x="160" y="86" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="0.8" fill="#0f172a">DATE ISSUED</text>
    <text x="160" y="107" text-anchor="middle" font-family="'Consolas', 'Courier New', monospace" font-size="12" font-weight="700" fill="#4338ca">Cert ID: ${safeTicket}</text>
    <text x="160" y="125" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="11" fill="#64748b">Verified Digital Credential</text>
  </g>
</svg>`;

  return sharp(Buffer.from(svg)).png({ quality: 95 }).toBuffer();
}

module.exports = {
  generateCertificatePngBuffer,
};
