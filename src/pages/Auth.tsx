import { useState, type FormEvent } from 'react';
import { Banner, Field } from '../components/ui';
import { repo, supabase } from '../lib/backend';
import { useData } from '../lib/data';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (err) setError(err.message);
    else setSent(true);
  }

  return (
    <div className="centre">
      <h1>SubGuard</h1>
      <p className="muted">Never miss a notice deadline on your subcontracts.</p>
      {sent ? (
        <Banner kind="ok">Check {email} for a sign-in link.</Banner>
      ) : (
        <form onSubmit={onSubmit} className="form">
          <Field label="Work email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <button type="submit">Email me a sign-in link</button>
          {error && <Banner kind="error">{error}</Banner>}
        </form>
      )}
    </div>
  );
}

export function Onboarding() {
  const { reload } = useData();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await repo.createOrganisation(name.trim());
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="centre">
      <h1>Set up your company</h1>
      <p className="muted">Notices are sent in this name.</p>
      <form onSubmit={onSubmit} className="form">
        <Field label="Company name">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Acme Groundworks Ltd" />
        </Field>
        <button type="submit" disabled={busy}>
          Continue
        </button>
        {error && <Banner kind="error">{error}</Banner>}
      </form>
    </div>
  );
}
