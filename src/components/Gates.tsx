import { useEffect, useRef, useState, type ReactNode } from 'react';
import logoUrl from '../assets/logo.png';
import { authOn, emailStart, emailVerify, renderGoogleButton, signIn, useAccount } from '../lib/auth';
import { canUse, useTripAccess } from '../lib/membership';
import { go } from '../lib/useHash';
import { getStore, rememberTrip } from '../lib/store';
import { Loader } from './ui';

/**
 * Sign in with Google (v0.27). Shown before anything else when the planner runs on the shared
 * Sheet with a Google client ID set.
 */
export function SignInPage() {
  const btn = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<null | 'new' | 'back'>(null);
  useEffect(() => {
    if (!btn.current) return;
    const w = Math.min(320, btn.current.parentElement?.clientWidth || 300);
    renderGoogleButton(btn.current, async (cred) => {
      setBusy(true);
      setErr('');
      try {
        await signIn(cred);
        const back = sessionStorage.getItem('srtp:afterSignIn');
        sessionStorage.removeItem('srtp:afterSignIn');
        if (back) location.hash = back;
      } catch (e) {
        setErr(String((e as Error).message || e));
      } finally {
        setBusy(false);
      }
    }, w).catch((e) => setErr(String(e.message || e)));
  }, []);
  return (
    <div className="signin">
      <div className="signin-in">
        <img src={logoUrl} alt="" className="signin-logo" />
        <h1>SRO Planner</h1>
        <p className="signin-lead">Plan whitewater trips with your crew: who's coming, boats, meals, gear and the route.</p>
        <div className="signin-btn" style={mode ? { display: "none" } : undefined}>{busy ? <Loader /> : <div ref={btn} />}</div>
        {err && !mode && <p className="warn small" role="alert">{err}</p>}
        {!mode ? (
          <>
            <div className="signin-or"><span>or</span></div>
            <div className="signin-email-btns">
              <button type="button" className="outlined" onClick={() => setMode('new')}>Create an account with email</button>
              <button type="button" className="text-btn small" onClick={() => setMode('back')}>Already made one? Sign in with email</button>
            </div>
            <div className="signin-note">
              <p><strong>With Google,</strong> your name, email address and profile photo start your paddler profile. <strong>With email,</strong> you get a 6-digit code by email each time you sign in on a new device. Either way you fill in the rest, like paddling skills and an emergency contact.</p>
              <p className="muted small">The planner never sees your Google password and gets nothing else from your account.</p>
            </div>
          </>
        ) : <EmailSignIn mode={mode} onBack={() => setMode(null)} />}
      </div>
    </div>
  );
}

/**
 * Email sign-in (v0.205): for people without a Google account. Step 1 asks for the email (and, for a
 * new account, the name); step 2 takes the 6-digit code the planner emails.
 */
function EmailSignIn({ mode, onBack }: { mode: 'new' | 'back'; onBack: () => void }) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sentNote, setSentNote] = useState('');
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const send = async () => {
    if (!okEmail || (mode === 'new' && !name.trim())) return;
    setBusy(true); setErr('');
    try { await emailStart(email); setStep('code'); setSentNote(`We sent a 6-digit code to ${email.trim()}. It works for 15 minutes.`); }
    catch (e) { setErr(String((e as Error).message || e)); }
    finally { setBusy(false); }
  };
  const verify = async () => {
    if (code.replace(/\D/g, '').length !== 6) return;
    setBusy(true); setErr('');
    try {
      await emailVerify(email, code.replace(/\D/g, ''), mode === 'new' ? name : undefined);
      const back = sessionStorage.getItem('srtp:afterSignIn');
      sessionStorage.removeItem('srtp:afterSignIn');
      if (back) location.hash = back;
    } catch (e) { setErr(String((e as Error).message || e)); setBusy(false); }
  };
  return (
    <form className="signin-email" onSubmit={(e) => { e.preventDefault(); if (step === 'email') send(); else verify(); }}>
      <h2>{mode === 'new' ? 'Create an account with email' : 'Sign in with email'}</h2>
      {step === 'email' ? (
        <>
          {mode === 'new' && <label className="field"><span className="field-label">Your name</span><input value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} autoFocus /></label>}
          <label className="field"><span className="field-label">Email address</span><input type="email" value={email} autoComplete="email" inputMode="email" onChange={(e) => setEmail(e.target.value)} autoFocus={mode === 'back'} /></label>
          <p className="muted small">We'll email you a 6-digit code to sign in. {mode === 'new' ? 'If you already have an account with this address (email or Google), the code signs you in to it.' : ''}</p>
          <button type="submit" className="filled" disabled={busy || !okEmail || (mode === 'new' && !name.trim())}>{busy ? 'Sending…' : 'Email me a code'}</button>
        </>
      ) : (
        <>
          <p className="small">{sentNote} Check your junk folder if it isn't there in a minute.</p>
          <label className="field"><span className="field-label">6-digit code</span><input className="signin-code" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={7} onChange={(e) => setCode(e.target.value)} autoFocus /></label>
          <button type="submit" className="filled" disabled={busy || code.replace(/\D/g, '').length !== 6}>{busy ? 'Signing in…' : mode === 'new' ? 'Create my account' : 'Sign in'}</button>
          <button type="button" className="text-btn small" disabled={busy} onClick={() => { setCode(''); send(); }}>Send a new code</button>
        </>
      )}
      {err && <p className="warn small" role="alert">{err}</p>}
      <button type="button" className="text-btn small signin-back" onClick={onBack}>‹ Back to Sign in with Google</button>
    </form>
  );
}

/** Remember where a trip link was going, so sign-in can land there. */
export function rememberDestination() {
  if (location.hash && location.hash !== '#/' && !/^#\/?$/.test(location.hash)) sessionStorage.setItem('srtp:afterSignIn', location.hash);
}

export function NeedsSignIn({ children }: { children: ReactNode }) {
  const a = useAccount();
  if (!authOn || a) return <>{children}</>;
  rememberDestination();
  return <SignInPage />;
}

/** Leaders and approved members get the trip; everyone else can ask to join. */
export function TripGate({ tripId, children }: { tripId: string; children: ReactNode }) {
  const { info, request, check } = useTripAccess(tripId);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // A trip someone asked to join shows in My trips, tagged "Waiting for approval".
  useEffect(() => { if (info?.tripName && !canUse(info.access)) rememberTrip({ id: tripId, name: info.tripName, river: '', dates: info.startDate }); }, [info?.tripName, info?.access, tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!authOn) return <>{children}</>;
  if (!info) return <div className="gate"><Loader /></div>;
  if (canUse(info.access)) {
    // Observers (v0.79): everything is view only.
    const obs = info.access === 'observer';
    getStore(tripId).readOnly = obs;
    return obs ? <ObserverShell>{children}</ObserverShell> : <>{children}</>;
  }
  const name = info.tripName || 'this trip';
  const leaders = info.leaders?.length ? info.leaders.join(', ') : 'the trip leaders';
  const ask = async () => {
    setBusy(true);
    setErr('');
    try { await request(note); } catch (e) { setErr(String((e as Error).message || e)); } finally { setBusy(false); }
  };
  return (
    <div className="gate">
      <section className="card gate-card">
        <p className="overline">Trip</p>
        <h1>{name}</h1>
        {info.access === 'pending' ? (
          <>
            <p className="gate-status"><span className="tag warn">Waiting for approval</span></p>
            <p>You asked to join{info.requestedAt ? ` ${new Date(info.requestedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}. {leaders} got an email about it. You'll get an email as soon as one of them approves.</p>
            <div className="row wrap">
              <button className="tonal" onClick={check}>Check again</button>
              <button className="text-btn" onClick={() => go('')}>Back to my trips</button>
            </div>
          </>
        ) : info.access === 'declined' || info.access === 'removed' || info.access === 'left' ? (
          <>
            <p>{info.access === 'declined' ? 'Your request to join this trip was declined.' : info.access === 'left' ? 'You left this trip.' : 'You are no longer on this trip.'} If you think that's a mistake, talk to {leaders}.</p>
            <button className="text-btn" onClick={() => go('')}>Back to my trips</button>
          </>
        ) : info.access === 'signin' ? (
          <SignInPage />
        ) : (
          <>
            <p>{leaders === 'the trip leaders' ? 'The trip leaders approve' : `${leaders} ${info.leaders!.length > 1 ? 'approve' : 'approves'}`} everyone who joins. Ask to join and they'll get an email.</p>
            <label className="field">
              <span className="field-label">Message to the leaders (optional)</span>
              <textarea rows={3} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="For example: I can bring my own canoe" />
            </label>
            {err && <p className="warn small">{err}</p>}
            <div className="row wrap">
              <button className="filled" disabled={busy} onClick={ask}>{busy ? 'Sending…' : 'Ask to join'}</button>
              <button className="text-btn" onClick={() => go('')}>Not now</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** The trip as an observer sees it (v0.79): a note at the top, and no way to change anything. */
function ObserverShell({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState(false);
  useEffect(() => {
    let t = 0;
    const on = () => { setToast(true); window.clearTimeout(t); t = window.setTimeout(() => setToast(false), 2600); };
    window.addEventListener('srtp:viewOnly', on);
    return () => window.removeEventListener('srtp:viewOnly', on);
  }, []);
  return (
    <div className="observer-mode">
      {children}
      <div className="observer-banner" role="status">👀 You're following this trip as an observer. Everything is view only.</div>
      {toast && <div className="snackbar" role="status">View only: observers can't change the trip.</div>}
    </div>
  );
}
