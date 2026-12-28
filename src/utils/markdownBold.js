// Turns **text** into <strong> for job descriptions and AI insights. That text comes from other
// members and the AI, so HTML in it is escaped first; otherwise a job description containing
// <img onerror=...> would run in every viewer's browser.

const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const markdownBold = (text, className) =>
  escapeHtml(text || '').replace(/\*\*(.*?)\*\*/g, `<strong class="${className}">$1</strong>`);
