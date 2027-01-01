// Connect Figma (/figma/connect?code=...): the SLICE Figma plugin opens this
// page so the person can sign in here, in the browser, and let the plugin use
// their account. Signed-out visitors log in first and come back.

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout, { AuthMessage } from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { approveFigmaSignIn, checkFigmaSignIn } from '../lib/api';
import { rememberReturnPath } from '../lib/pendingInvite';

const CODE = /^[\w-]{10,200}$/;

export default function FigmaConnect() {
  const { session, loading, user } = useAuth();
  const [params] = useSearchParams();
  const code = params.get('code') || '';
  const valid = CODE.test(code);
  const [state, setState] = useState({ step: 'checking', error: '' }); // checking | ready | connecting | done | expired

  useEffect(() => {
    if (!loading && !session && valid) rememberReturnPath(`/figma/connect?code=${code}`);
  }, [loading, session, valid, code]);

  useEffect(() => {
    if (loading || !session || !valid) return undefined;
    let live = true;
    checkFigmaSignIn(code)
      .then(() => live && setState({ step: 'ready', error: '' }))
      .catch(error => live && setState({ step: 'expired', error: error.status === 410 ? '' : error.message }));
    return () => { live = false; };
  }, [loading, session, valid, code]);

  const connect = async () => {
    setState({ step: 'connecting', error: '' });
    try {
      await approveFigmaSignIn(code);
      setState({ step: 'done', error: '' });
    } catch (error) {
      setState(error.status === 410 ? { step: 'expired', error: '' } : { step: 'ready', error: error.message });
    }
  };

  if (loading) {
    return <AuthLayout title="Connect Figma"><div role="status">Loading…</div></AuthLayout>;
  }

  if (!valid || state.step === 'expired') {
    return (
      <AuthLayout title="This sign-in link has expired" intro="Go back to Figma, open the SLICE plugin and click Sign in again. Links last 10 minutes and work once.">
        {state.error && <AuthMessage tone="error">{state.error}</AuthMessage>}
      </AuthLayout>
    );
  }

  if (!session) {
    return (
      <AuthLayout title="Connect Figma to SLICE" intro="Log in or create a free account, and you’ll come straight back here to finish connecting the plugin.">
        <div className="auth-form">
          <Link className="btn btn--primary" to="/login">Log in</Link>
          <Link className="btn btn--quiet" to="/register">Create a free account</Link>
        </div>
      </AuthLayout>
    );
  }

  if (state.step === 'done') {
    return (
      <AuthLayout title="Figma is connected" intro="Go back to Figma. The SLICE plugin has signed in by itself, and you can close this tab.">
        <div className="auth-form">
          <Link className="btn btn--quiet" to="/projects">Open SLICE</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Connect Figma to SLICE"
      intro={`The SLICE plugin in Figma will slice frames, use your workspace’s brands and send templates to Klaviyo as ${user?.email || 'you'}. It can’t change billing, your team or brand settings.`}
    >
      <div className="auth-form">
        {state.error && <AuthMessage tone="error">{state.error}</AuthMessage>}
        <button type="button" className="btn btn--primary" onClick={connect} disabled={state.step !== 'ready'}>
          {state.step === 'connecting' ? 'Connecting…' : state.step === 'checking' ? 'Checking…' : 'Connect Figma'}
        </button>
        <p className="auth-intro">Only continue if you just clicked Sign in in the SLICE plugin yourself. If someone sent you this link, close the tab.</p>
      </div>
    </AuthLayout>
  );
}
