"use strict";

const path = require("node:path");
const fs = require("node:fs");

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function processCertificateEmail({
  universityName = "Northern University Bangladesh",
  studentName = "Student",
  eventTitle = "Campus Event",
  clubName = "University Club",
  venue = "Campus Venue",
  ticketId = "N/A",
}) {
  const htmlFilePath = path.join(__dirname, "../../views/mail/certificate.html");
  let htmlTemplate = fs.readFileSync(htmlFilePath, "utf-8");

  htmlTemplate = htmlTemplate
    .replaceAll("{{universityName}}", escapeHtml(universityName))
    .replaceAll("{{studentName}}", escapeHtml(studentName))
    .replaceAll("{{eventTitle}}", escapeHtml(eventTitle))
    .replaceAll("{{clubName}}", escapeHtml(clubName))
    .replaceAll("{{venue}}", escapeHtml(venue))
    .replaceAll("{{ticketId}}", escapeHtml(ticketId));

  return htmlTemplate;
}

module.exports = processCertificateEmail;
