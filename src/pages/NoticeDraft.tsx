import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { rulesForProject } from '../engine/deadlines';
import { NOTICE_LABELS, draftApplicationNotice, draftEventNotice } from '../engine/notices';
import type { NoticeType } from '../engine/types';
import { Banner, DateInput, Field } from '../components/ui';
import { loadProfile, repo, saveProfile } from '../lib/backend';
import { useData } from '../lib/data';
import { newId } from '../lib/repo';

const EVENT_NOTICES: NoticeType[] = ['nec_ce_notification', 'nec_failure_to_reply', 'instruction_confirmation'];
const APP_NOTICES: NoticeType[] = ['default_payment_notice', 'suspension_notice'];

export default function NoticeDraft() {
  const { sourceType, sourceId, type } = useParams();
  const { org, projects, events, applications, today, reload } = useData();
  const [senderName, setSenderName] = useState(loadProfile().senderName);
  const [sentDate, setSentDate] = useState<string | null>(today);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; msg: string } | null>(null);
  const [edited, setEdited] = useState<string | null>(null);

  const noticeType = type as NoticeType;
  const isEvent = sourceType === 'event';
  const source = isEvent ? events.find((e) => e.id === sourceId) : applications.find((a) => a.id === sourceId);
  const project = source ? projects.find((p) => p.id === source.projectId) : undefined;
  const validType = (isEvent ? EVENT_NOTICES : APP_NOTICES).includes(noticeType);

  const draft = useMemo(() => {
    if (!source || !project || !validType) return '';
    const ctx = { project, rules: rulesForProject(project), today, senderCompany: org?.name ?? '', senderName };
    return isEvent
      ? draftEventNotice(noticeType, source as (typeof events)[number], ctx)
      : draftApplicationNotice(noticeType, source as (typeof applications)[number], ctx);
  }, [source, project, validType, isEvent, noticeType, today, org, senderName]);

  if (!source || !project) return <Banner kind="warn">Save the event or application first, then draft the notice from its deadline.</Banner>;
  if (!validType) return <Banner kind="error">That notice type does not apply here.</Banner>;

  const body = edited ?? draft;

  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
      setStatus({ kind: 'ok', msg: 'Copied. Paste it into your email or letterhead.' });
    } catch {
      setStatus({ kind: 'error', msg: 'Could not copy. Select the text and copy it manually.' });
    }
  }

  async function markSent() {
    if (!sentDate) {
      setStatus({ kind: 'error', msg: 'Enter the date the notice was sent.' });
      return;
    }
    try {
      await repo.saveNotice({
        id: newId(),
        projectId: project!.id,
        sourceType: isEvent ? 'event' : 'application',
        sourceId: source!.id,
        type: noticeType,
        body,
        sentDate,
        createdAt: new Date().toISOString(),
      });
      // Record the matching date on the source so the deadlines move on.
      if (isEvent) {
        const e = source as (typeof events)[number];
        if (noticeType === 'nec_failure_to_reply') await repo.saveEvent({ ...e, failureNoticeDate: sentDate });
        else await repo.saveEvent({ ...e, notifiedDate: e.notifiedDate ?? sentDate, status: e.status === 'open' ? 'notified' : e.status });
      } else {
        const a = source as (typeof applications)[number];
        if (noticeType === 'default_payment_notice') await repo.saveApplication({ ...a, defaultNoticeDate: sentDate });
        else await repo.saveApplication({ ...a, suspensionNoticeDate: sentDate });
      }
      await reload();
      setStatus({ kind: 'ok', msg: 'Recorded as sent. Deadlines updated.' });
    } catch (err) {
      setStatus({ kind: 'error', msg: (err as Error).message });
    }
  }

  return (
    <section>
      <h1>{NOTICE_LABELS[noticeType]}</h1>
      <p className="muted">
        <Link to={`/projects/${project.id}`}>{project.name}</Link>
      </p>
      <Banner kind="warn">
        Draft only. Check it against your subcontract, including who to serve it on and how, before sending. SubGuard is not
        legal advice.
      </Banner>
      <div className="row">
        <Field label="Your name (signs the notice)">
          <input
            value={senderName}
            onChange={(e) => {
              setSenderName(e.target.value);
              saveProfile({ senderName: e.target.value });
            }}
          />
        </Field>
      </div>
      <textarea className="notice" rows={24} value={body} onChange={(e) => setEdited(e.target.value)} />
      {edited !== null && (
        <button className="link" onClick={() => setEdited(null)}>
          Reset to generated draft
        </button>
      )}
      <div className="actions">
        <button onClick={copy}>Copy text</button>
        <button className="secondary" onClick={() => window.print()}>
          Print
        </button>
      </div>
      <h2>Record as sent</h2>
      <div className="row align-end">
        <Field label="Date sent">
          <DateInput value={sentDate} onChange={setSentDate} />
        </Field>
        <button onClick={markSent}>Mark as sent</button>
      </div>
      {status && <Banner kind={status.kind}>{status.msg}</Banner>}
    </section>
  );
}
