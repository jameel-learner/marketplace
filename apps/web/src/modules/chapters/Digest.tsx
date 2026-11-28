/**
 * Weekly lead digest card (CH11, ADR-029): on / off, a preview of this week's email, and a test send.
 * Shown on chapter pages to the chapter's lead and co-leads.
 * @feature CH11
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { ErrorNote, ICONS, Icon } from '../../components/ui';
import { timeAgo } from './forum';

export function DigestCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['chapters', 'digest'], queryFn: () => api.digestSettings().then((r) => r.settings) });
  const [showPreview, setShowPreview] = useState(false);
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api.setDigest(enabled),
    onSuccess: ({ settings }) => qc.setQueryData(['chapters', 'digest'], settings),
  });
  const test = useMutation({ mutationFn: () => api.sendTestDigest() });
  const s = q.data;
  if (!s?.isLead) return null;
  return (
    <div className="card space-y-3 text-sm">
      <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.mail} className="h-4 w-4 text-brand-700" />Weekly email digest</h2>
      <label className="flex items-start gap-2 text-ink">
        <input type="checkbox" className="mt-1" checked={s.enabled} disabled={toggle.isPending} onChange={(e) => toggle.mutate(e.target.checked)} />
        <span>
          Email me on Monday mornings what needs me in the chapters I lead
          <span className="block text-xs text-subtle">
            New members, help requests, unanswered posts, reports and referral requests. No email in a quiet week.
            {s.lastSentAt ? ` Last sent ${timeAgo(s.lastSentAt)}.` : ''}
          </span>
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-subtle btn-sm" onClick={() => setShowPreview((v) => !v)}>{showPreview ? 'Hide preview' : "Preview this week's"}</button>
        <button className="btn-subtle btn-sm" disabled={test.isPending} onClick={() => test.mutate()}>Email me a test</button>
      </div>
      {test.data && (
        <p className="text-xs text-subtle">
          {test.data.sent ? `Sent to ${test.data.deliveredTo ?? 'your inbox'}.` : 'Not sent: email is not set up on this server.'}
        </p>
      )}
      {showPreview && s.preview && (
        <div className="rounded-lg border border-line bg-raised/50 p-3">
          <p className="mb-2 text-xs font-semibold text-ink">{s.preview.subject}</p>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-muted">{s.preview.text}</pre>
        </div>
      )}
      <ErrorNote error={toggle.error ?? test.error} />
    </div>
  );
}
