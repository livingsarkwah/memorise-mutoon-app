/**
 * The CMS: a separate page (cms.html) for the team that edits texts.
 * Routes: #/ texts, #/text/<id> edit, #/new, #/requests.
 * Only editors (see supabase/schema.sql) get past the sign-in.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { SignInSheet } from '../components/SignInSheet';
import { supabase } from '../data/supabase';
import { isEditor } from './api';
import { EditText } from './EditText';
import { Requests } from './Requests';
import { TextsList } from './TextsList';

function useHash() {
  return useSyncExternalStore(
    (l) => (window.addEventListener('hashchange', l), () => window.removeEventListener('hashchange', l)),
    () => location.hash.replace(/^#\/?/, ''),
  );
}

type Access = 'loading' | 'signed-out' | 'not-editor' | 'editor';

export function CmsApp() {
  const [access, setAccess] = useState<Access>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const hash = useHash();

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setEmail(session?.user.email ?? null);
      if (!session) return setAccess('signed-out');
      setTimeout(() => isEditor().then((ok) => setAccess(ok ? 'editor' : 'not-editor'), () => setAccess('not-editor')), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) {
    return <Gate>Supabase is not set up for this build. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local and rebuild.</Gate>;
  }
  if (access === 'loading') return <Gate>Loading…</Gate>;
  if (access !== 'editor') {
    return (
      <Gate>
        {access === 'not-editor' ? (
          <>
            <p>{email} is signed in but isn't an editor yet. Ask an admin to add you (see supabase/schema.sql).</p>
            <button className="btn outline" onClick={() => supabase!.auth.signOut()}>Sign out</button>
          </>
        ) : (
          <>
            <p>Sign in with your editor email.</p>
            <button className="btn" onClick={() => setSigningIn(true)}>Sign in</button>
            {signingIn && <SignInSheet onClose={() => setSigningIn(false)} />}
          </>
        )}
      </Gate>
    );
  }

  const [page, id] = hash.split('/');
  return (
    <div className="cms">
      <nav className="cms-nav" aria-label="CMS">
        <div className="brand">Memorise CMS</div>
        <a href="#/" aria-current={page === '' || page === 'text' || page === 'new' ? 'page' : undefined}>Texts</a>
        <a href="#/requests" aria-current={page === 'requests' ? 'page' : undefined}>Requests</a>
        <div style={{ flex: 1 }} />
        <div className="who">{email}</div>
        <button className="nav-btn" onClick={() => supabase!.auth.signOut()}>Sign out</button>
      </nav>
      <main className="cms-main">
        {page === 'requests' ? <Requests />
          : page === 'new' ? <EditText key="new" />
          : page === 'text' && id ? <EditText key={id} id={decodeURIComponent(id)} />
          : <TextsList />}
      </main>
    </div>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div className="gate">
      <div className="card">
        <h1>Memorise CMS</h1>
        {children}
      </div>
    </div>
  );
}
