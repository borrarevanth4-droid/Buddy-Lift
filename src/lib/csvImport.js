/**
 * Reads the admin's member-import CSV. Tolerant of what spreadsheet apps produce: a UTF-8 BOM
 * (Excel "CSV UTF-8"), semicolon separators (Excel in many regions), Windows line endings, quoted
 * cells, and header names written with spaces, underscores, hyphens or any capitalisation.
 */

export const MAX_ROWS = 5000;

/** Accepted header names for each field (compared after removing spaces, _ and -, lowercased). */
export const CSV_COLUMNS = [
  { field: 'email', label: 'email', required: true, names: ['email', 'emailaddress', 'e-mail', 'mail'] },
  { field: 'fullName', label: 'fullName', names: ['fullname', 'name'] },
  { field: 'currentCompany', label: 'company', names: ['company', 'currentcompany', 'companyname', 'organisation', 'organization'] },
  { field: 'designation', label: 'designation', names: ['designation', 'role', 'title', 'jobtitle'] },
  { field: 'location', label: 'location', names: ['location', 'city'] },
  { field: 'phoneNumber', label: 'phoneNumber', names: ['phonenumber', 'phone', 'mobile', 'mobilenumber'] },
];

const normalizeHeader = (h) => h.replace(/^﻿/, '').trim().toLowerCase().replace(/[\s_-]+/g, '');

export function parseCsvLine(line, separator = ',') {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else inQuotes = !inQuotes;
    } else if (char === separator && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else current += char;
  }
  result.push(current.trim());
  return result;
}

/**
 * Returns { users, truncated } or { error }. Each user has the fields in CSV_COLUMNS
 * (email lowercased; missing optional cells are null).
 */
export function rowsFromCsv(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { error: 'The CSV is empty or has only a header row.' };

  // Excel in many regions saves "CSV" with semicolons.
  const separator = !lines[0].includes(',') && lines[0].includes(';') ? ';' : ',';
  const headers = parseCsvLine(lines[0], separator).map(normalizeHeader);
  const index = {};
  for (const col of CSV_COLUMNS) index[col.field] = headers.findIndex((h) => col.names.includes(h));
  if (index.email === -1) return { error: 'The CSV needs an "email" column in the first row.' };

  const cell = (row, i) => (i === -1 ? '' : (row[i] || '').trim());
  const dataLines = lines.slice(1);
  const users = dataLines.slice(0, MAX_ROWS).map((line) => {
    const row = parseCsvLine(line, separator);
    return {
      email: cell(row, index.email).toLowerCase(),
      fullName: cell(row, index.fullName),
      currentCompany: cell(row, index.currentCompany) || null,
      designation: cell(row, index.designation) || null,
      location: cell(row, index.location) || null,
      phoneNumber: cell(row, index.phoneNumber) || null,
    };
  });
  return { users, truncated: Math.max(0, dataLines.length - MAX_ROWS) };
}
