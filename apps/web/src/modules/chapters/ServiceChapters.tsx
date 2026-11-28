/**
 * Services in chapters (CH10): the chapters a service is listed in, the facilitator's editor on the
 * service page, the picker in the service builder, and the catalogue's chapter filter. All of it
 * renders nothing when the chapters module is off.
 * @feature CH10
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, useModule } from '../../api';
import { ErrorNote, ICONS, Icon } from '../../components/ui';

/** Service page: chips for the chapters it is listed in; facilitators of its industry can change them. */
export function ServiceChaptersCard({ serviceId }: { serviceId: string }) {
  const on = useModule('chapters');
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['chapters', 'service-tags', serviceId], queryFn: () => api.serviceChapters(serviceId).then((r) => r.tags), enabled: on, retry: false });
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: () => api.setServiceChapters(serviceId, { chapterIds: picked }),
    onSuccess: ({ tags }) => {
      qc.setQueryData(['chapters', 'service-tags', serviceId], tags);
      qc.invalidateQueries({ queryKey: ['chapters', 'one'] });
      qc.invalidateQueries({ queryKey: ['services'] });
      setEditing(false);
    },
  });
  const t = q.data;
  if (!on || !t || (!t.chapters.length && !t.canEdit)) return null;
  return (
    <div className="card space-y-3 text-sm">
      <div className="flex items-center gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-ink"><Icon d={ICONS.circles} className="h-4 w-4 text-brand-700" />Listed in chapters</h2>
        {t.canEdit && !editing && (
          <button className="btn-subtle btn-sm ml-auto" onClick={() => { setPicked(t.chapters.map((c) => c.id)); setEditing(true); }}>Edit</button>
        )}
      </div>
      {editing && t.options ? (
        <div className="space-y-2">
          <ChapterCheckboxes options={t.options} value={picked} onChange={setPicked} />
          <div className="flex gap-2">
            <button className="btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>
            <button className="btn-subtle btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          <ErrorNote error={save.error} />
        </div>
      ) : t.chapters.length ? (
        <div className="flex flex-wrap gap-1.5">
          {t.chapters.map((c) => <Link key={c.id} to={`/chapters/${c.slug}`} className="chip hover:text-brand-700">{c.name}</Link>)}
        </div>
      ) : (
        <p className="text-subtle">Not listed in any chapter yet.</p>
      )}
    </div>
  );
}

function ChapterCheckboxes({ options, value, onChange }: {
  options: { id: string; name: string; industryId: string | null }[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  if (!options.length) return <p className="text-subtle">No active chapters for this industry yet.</p>;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {options.map((o) => (
        <label key={o.id} className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={value.includes(o.id)} onChange={() => toggle(o.id)} />
          {o.name}{o.industryId === null && <span className="text-xs text-subtle">(across industries)</span>}
        </label>
      ))}
    </div>
  );
}

/** Service builder: pick chapters before the service exists (saved right after it is created). */
export function BuilderChapterPicker({ industryId, value, onChange }: { industryId: string; value: string[]; onChange: (ids: string[]) => void }) {
  const on = useModule('chapters');
  const q = useQuery({ queryKey: ['chapters', 'list', industryId], queryFn: () => api.chapters(industryId).then((r) => r.chapters), enabled: on });
  if (!on) return null;
  const options = (q.data ?? []).map((c) => ({ id: c.id, name: c.name, industryId: c.industryId }));
  return (
    <fieldset className="space-y-2 rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-semibold text-ink">List it in chapters (optional)</legend>
      <ChapterCheckboxes options={options} value={value} onChange={onChange} />
      <p className="text-xs text-subtle">Chapter members see it on the chapter page and can suggest it in replies. You can change this later on the service page.</p>
    </fieldset>
  );
}

/** Catalogue: filter by chapter (the industry's chapters and cross-industry ones). */
export function CatalogueChapterFilter({ industryId, value, onChange }: { industryId: string; value: string; onChange: (slug: string) => void }) {
  const on = useModule('chapters');
  const q = useQuery({ queryKey: ['chapters', 'list', industryId], queryFn: () => api.chapters(industryId).then((r) => r.chapters), enabled: on });
  if (!on) return null;
  return (
    <select className="input w-auto" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Chapter">
      <option value="">Any chapter</option>
      {(q.data ?? []).map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
    </select>
  );
}
