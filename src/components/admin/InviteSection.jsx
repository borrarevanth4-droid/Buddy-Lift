'use client';

import { useMemo, useState } from 'react';
import { CheckCircle, FileText, Mail, Send, Upload, UserPlus, X } from 'lucide-react';
import API_BASE_URL from '@/utils/apiConfig';
import { useDialog } from '@/components/DialogProvider';
import { Action, Badge, Empty, fmtDate, inputCls, labelCls, List, matches, muted, Pills, SearchBox, ShowMore, useVisible } from './ui';

const INVITE_STATUS = {
  NOT_JOINED: ['gray', 'Not joined yet'],
  PENDING: ['amber', 'Waiting for approval'],
  JOINED: ['green', 'Joined'],
  REJECTED: ['rose', 'Rejected'],
};

// Columns the member import reads (lib/csvImport.js accepts these plus common alternatives).
const CSV_COLUMNS = ['email', 'fullName', 'company', 'designation', 'location', 'phoneNumber'];
function downloadCsvTemplate() {
  const csv = `${CSV_COLUMNS.join(',')}\npriya@example.com,Priya Sharma,Infosys,Software Engineer,Bengaluru,9876543210\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'buddylift-members-template.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Result({ ok, children }) {
  return (
    <div role="status" className={`p-3.5 rounded-2xl text-[13px] flex items-start gap-2 ${ok ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'}`}>
      {ok ? <CheckCircle size={16} className="shrink-0 mt-0.5" /> : <X size={16} className="shrink-0 mt-0.5" />}<div>{children}</div>
    </div>
  );
}

/** Invite by email, add one member, import many from a CSV, and the list of sent invitations. */
export default function InviteSection({ invitations, onChanged }) {
  const { notify } = useDialog();
  const [how, setHow] = useState('invite');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [q, setQ] = useState('');

  const switchTo = (id) => { setHow(id); setResult(null); };

  const sendInvite = async (e) => {
    e?.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true); setResult(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/invitations`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
      const data = await res.json().catch(() => ({}));
      setResult({ ok: res.ok, text: data.message || (res.ok ? 'Invitation sent.' : 'Could not send the invitation.') });
      if (res.ok) { setEmail(''); onChanged(); }
    } catch { setResult({ ok: false, text: 'Network error. Please try again.' }); } finally { setLoading(false); }
  };

  const upload = async (blobFile) => {
    const formData = new FormData();
    formData.append('file', blobFile);
    const res = await fetch(`${API_BASE_URL}/api/admin/import-legacy`, { method: 'POST', body: formData });
    return { res, data: await res.json().catch(() => ({})) };
  };

  const addOne = async (e) => {
    e?.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true); setResult(null);
    try {
      const qv = (v) => `"${v.trim().replace(/"/g, '""')}"`;
      const blob = new File([new Blob([`email,fullName\n${qv(email)},${qv(name)}`], { type: 'text/csv' })], 'single.csv', { type: 'text/csv' });
      const { res, data } = await upload(blob);
      if (res.ok && data.imported > 0) {
        setResult({ ok: true, text: 'Added. We emailed them a link to set their password (valid 7 days).' });
        setEmail(''); setName(''); onChanged();
      } else {
        setResult({ ok: false, text: data.errors?.[0] || data.message || 'This email already has an account or is invalid.' });
      }
    } catch { setResult({ ok: false, text: 'Network error. Please try again.' }); } finally { setLoading(false); }
  };

  const importCsv = async () => {
    if (!file || loading) return;
    setLoading(true); setResult(null);
    try {
      const { res, data } = await upload(file);
      if (!res.ok) { notify(data.message || data.error || 'Could not import the file.', 'error'); return; }
      setResult({ ok: true, csv: data });
      setFile(null); onChanged();
    } catch { notify('Network error during the import. Please try again.', 'error'); } finally { setLoading(false); }
  };

  const query = q.trim().toLowerCase();
  const list = useMemo(() => invitations.filter((i) => matches(query, i.email, i.sentBy, INVITE_STATUS[i.status]?.[1])), [invitations, query]);
  const { shown, more, showMore } = useVisible(list, 30, query);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border p-4 sm:p-5 space-y-4 bg-white/80 border-cream-dark dark:bg-dk-surface dark:border-dk-border">
        <Pills label="How to add" value={how} onChange={switchTo}
          options={[{ id: 'invite', label: 'Invite' }, { id: 'add', label: 'Add one' }, { id: 'csv', label: 'CSV import' }]} />

        {how === 'invite' && (
          <form onSubmit={sendInvite} className="space-y-3">
            <p className={`text-[13px] ${muted}`}>Emails a sign-up link. After they sign up and verify their email, they show up under <strong>Requests</strong> for you to approve and price.</p>
            <input type="email" inputMode="email" autoCapitalize="none" className={inputCls} placeholder="friend@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Action tone="primary" icon={Send} onClick={sendInvite} disabled={!email.trim() || loading} className="w-full">{loading ? 'Sending…' : 'Send invitation'}</Action>
          </form>
        )}

        {how === 'add' && (
          <form onSubmit={addOne} className="space-y-3">
            <p className={`text-[13px] ${muted}`}>Adds them as an approved legacy member without the request step. They get an email to set their password.</p>
            <div><label className={labelCls} htmlFor="add-email">Email</label>
              <input id="add-email" type="email" inputMode="email" autoCapitalize="none" className={inputCls} placeholder="buddy@company.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label className={labelCls} htmlFor="add-name">Name (optional)</label>
              <input id="add-name" className={inputCls} maxLength={255} placeholder="Priya Sharma" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <Action tone="primary" icon={UserPlus} onClick={addOne} disabled={!email.trim() || loading} className="w-full">{loading ? 'Adding…' : 'Add member'}</Action>
          </form>
        )}

        {how === 'csv' && (
          <div className="space-y-3">
            <p className={`text-[13px] ${muted}`}>Add many members at once. Each is approved straight away and gets an email to set their password.</p>
            <label className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-7 text-center cursor-pointer ${file ? 'border-forest bg-forest/5' : 'border-cream-medium dark:border-dk-border'}`}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]); }}>
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
              {file ? <><CheckCircle size={22} className="text-forest" /><span className="text-[14px] font-semibold text-forest break-all">{file.name}</span><span className={`text-[12px] ${muted}`}>Tap to choose another file</span></>
                : <><Upload size={22} className={muted} /><span className="text-[14px] font-semibold">Choose a CSV file</span><span className={`text-[12px] ${muted}`}>Up to 5,000 rows · 5 MB</span></>}
            </label>
            <div className={`text-[12px] ${muted}`}>
              Columns: <span className="font-mono">email</span> (required), {CSV_COLUMNS.slice(1).map((c) => <span key={c} className="font-mono">{c} </span>)}
              <button type="button" onClick={downloadCsvTemplate} className="ml-1 font-semibold text-forest underline inline-flex items-center gap-1"><FileText size={12} /> Get template</button>
            </div>
            <Action tone="primary" icon={Upload} onClick={importCsv} disabled={!file || loading} className="w-full">{loading ? 'Importing…' : 'Import members'}</Action>
          </div>
        )}

        {result && (result.csv ? (
          <Result ok>
            <strong>{result.csv.imported || 0} added</strong>, {result.csv.skipped || 0} skipped.
            {result.csv.errors?.length > 0 && (
              <ul className="mt-1.5 max-h-28 overflow-y-auto text-[12px] text-rose-600 dark:text-rose-300">{result.csv.errors.map((er, i) => <li key={i}>• {er}</li>)}</ul>
            )}
          </Result>
        ) : <Result ok={result.ok}>{result.text}</Result>)}
      </div>

      <div className="space-y-3">
        <h2 className="text-[17px] font-display font-bold flex items-center gap-2"><Mail size={18} className="text-forest" /> Sent invitations <span className={`text-[13px] font-medium ${muted}`}>{invitations.length}</span></h2>
        <SearchBox value={q} onChange={setQ} placeholder="Search email or sender" />
        {list.length === 0 ? <Empty>{query ? 'No invitations match.' : 'No invitations sent yet.'}</Empty> : (
          <>
            <List>
              {shown.map((i) => {
                const [tone, label] = INVITE_STATUS[i.status] || INVITE_STATUS.NOT_JOINED;
                return (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-3 min-h-[60px]">
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-semibold truncate">{i.email}</div>
                      <div className={`text-[12px] truncate ${muted}`}>By {i.sentBy} · {fmtDate(i.sentAt)}</div>
                    </div>
                    <Badge tone={tone}>{label}</Badge>
                  </li>
                );
              })}
            </List>
            <ShowMore more={more} onClick={showMore} />
          </>
        )}
      </div>
    </div>
  );
}
