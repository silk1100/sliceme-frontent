// Team (/team): the workspace's name, who is in it, and invite links.
// Everyone shares the plan and its monthly emails; projects stay private to
// whoever uploaded them. Owners and admins invite and remove people; only the
// owner changes roles and the plan.

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import {
  getWorkspace,
  renameWorkspace,
  createInvite,
  revokeInvite,
  changeMemberRole,
  removeMember,
  leaveWorkspace
} from '../lib/api';
import './Team.css';

const ROLE_LABEL = { owner: 'Owner', admin: 'Admin', member: 'Member' };

function formatDate(value) {
  return value
    ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '';
}

export default function Team() {
  const [team, setTeam] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const [name, setName] = useState('');
  const [editingName, setEditingName] = useState(false);

  const [inviteRole, setInviteRole] = useState('member');
  const [inviteEmail, setInviteEmail] = useState('');
  const [newLink, setNewLink] = useState(null); // { url, email }
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getWorkspace();
      setTeam(data);
      setName(data.name);
      setLoadError(null);
    } catch (err) {
      setLoadError(err.message || 'Could not load your team');
    }
  }, []);

  useEffect(() => {
    let active = true;
    getWorkspace()
      .then(data => {
        if (!active) return;
        setTeam(data);
        setName(data.name);
      })
      .catch(err => { if (active) setLoadError(err.message || 'Could not load your team'); });
    return () => { active = false; };
  }, []);

  // Runs a change; the API returns the updated workspace for most of them.
  const run = async (key, action, { reload = false } = {}) => {
    if (busy) return null;
    setBusy(key);
    setError(null);
    try {
      const result = await action();
      if (result && result.members) setTeam(result);
      if (reload) await load();
      return result;
    } catch (err) {
      setError(err.message || 'Something went wrong. Try again.');
      return null;
    } finally {
      setBusy(null);
    }
  };

  const saveName = async event => {
    event.preventDefault();
    const result = await run('name', () => renameWorkspace(name));
    if (result) setEditingName(false);
  };

  const makeLink = async event => {
    event.preventDefault();
    const result = await run('invite', () => createInvite(inviteRole, inviteEmail.trim()), { reload: true });
    if (result?.url) {
      setNewLink({ url: result.url, email: inviteEmail.trim() });
      setInviteEmail('');
      setCopied(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(newLink.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (!team) {
    return (
      <div className="team-page">
        <Sidebar />
        <main>
          {loadError ? (
            <div className="team-notice warning" role="alert">
              <span>{loadError}</span>
              <button className="btn btn--quiet btn--sm" onClick={load}>Try again</button>
            </div>
          ) : (
            <div className="team-dim">Loading…</div>
          )}
        </main>
      </div>
    );
  }

  const canManage = team.can_manage_people;
  const isOwner = team.role === 'owner';

  return (
    <div className="team-page">
      <Sidebar />
      <main>
        <div className="team-content">
          <h1 className="display display--h2">Team</h1>
          <p className="team-intro">
            Everyone here shares your plan and its emails each month. Projects stay private to whoever uploaded them.
            {' '}<Link to="/billing">See the plan</Link>
          </p>

          {error && <div className="team-notice warning" role="alert">{error}</div>}

          <section className="team-panel">
            <div className="team-dim">Workspace</div>
            {editingName ? (
              <form className="team-inline-form" onSubmit={saveName}>
                <label className="visually-hidden" htmlFor="team-name">Workspace name</label>
                <input
                  id="team-name"
                  className="brand-field"
                  value={name}
                  maxLength={120}
                  onChange={event => setName(event.target.value)}
                  autoFocus
                />
                <button className="btn btn--primary btn--sm" disabled={busy !== null || !name.trim()}>
                  {busy === 'name' ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="btn btn--quiet btn--sm"
                  onClick={() => { setEditingName(false); setName(team.name); }}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="team-row">
                <span className="team-name">{team.name}</span>
                {canManage && (
                  <button className="btn btn--quiet btn--sm" onClick={() => setEditingName(true)}>Rename</button>
                )}
              </div>
            )}
            <div className="team-dim">Your role: {ROLE_LABEL[team.role] ?? team.role}</div>
          </section>

          {canManage && (
            <section className="team-panel">
              <h2 className="display display--h3">Invite someone</h2>
              <p className="team-dim">
                Create a link and send it to them however you like. Each link works once, for 7 days.
                Admins can also invite and remove people.
              </p>
              <form className="team-invite-form" onSubmit={makeLink}>
                <div className="team-field">
                  <label htmlFor="invite-email">Who it’s for (optional)</label>
                  <input
                    id="invite-email"
                    className="brand-field"
                    type="email"
                    placeholder="name@company.com"
                    value={inviteEmail}
                    onChange={event => setInviteEmail(event.target.value)}
                  />
                </div>
                <div className="team-field">
                  <label htmlFor="invite-role">Role</label>
                  <select
                    id="invite-role"
                    className="brand-field"
                    value={inviteRole}
                    onChange={event => setInviteRole(event.target.value)}
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <button className="btn btn--primary" disabled={busy !== null}>
                  {busy === 'invite' ? 'Creating…' : 'Create invite link'}
                </button>
              </form>

              {newLink && (
                <div className="team-link" role="status">
                  <div className="team-dim">
                    Invite link{newLink.email ? ` for ${newLink.email}` : ''}. Copy it now: it won’t be shown again.
                  </div>
                  <div className="team-row">
                    <code className="team-link-url">{newLink.url}</code>
                    <button className="btn btn--quiet btn--sm" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
                  </div>
                </div>
              )}

              {team.invites.length > 0 && (
                <div className="team-list">
                  <div className="team-dim">Open invites</div>
                  <ul>
                    {team.invites.map(invite => (
                      <li key={invite.id} className="team-row">
                        <span>
                          {invite.email || 'Invite link'} · {ROLE_LABEL[invite.role]}
                          <span className="team-dim"> · expires {formatDate(invite.expires_at)}</span>
                        </span>
                        <button
                          className="btn btn--quiet btn--sm"
                          onClick={() => run(`revoke:${invite.id}`, () => revokeInvite(invite.id), { reload: true })}
                          disabled={busy !== null}
                        >
                          {busy === `revoke:${invite.id}` ? 'Cancelling…' : 'Cancel invite'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          <section className="team-panel">
            <h2 className="display display--h3">People ({team.members.length})</h2>
            <ul className="team-members">
              {team.members.map(member => {
                const canRemove = !member.is_you && member.role !== 'owner'
                  && (isOwner || (canManage && member.role === 'member'));
                return (
                  <li key={member.user_id} className="team-row team-member">
                    <div>
                      <div>{member.full_name || member.email}{member.is_you ? ' (you)' : ''}</div>
                      {member.full_name && <div className="team-dim">{member.email}</div>}
                    </div>
                    <div className="team-member-actions">
                      {isOwner && member.role !== 'owner' ? (
                        <>
                          <label className="visually-hidden" htmlFor={`role-${member.user_id}`}>
                            Role for {member.full_name || member.email}
                          </label>
                          <select
                            id={`role-${member.user_id}`}
                            className="brand-field team-role-select"
                            value={member.role}
                            disabled={busy !== null}
                            onChange={event => run(`role:${member.user_id}`, () => changeMemberRole(member.user_id, event.target.value))}
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                        </>
                      ) : (
                        <span className="team-role">{ROLE_LABEL[member.role] ?? member.role}</span>
                      )}
                      {canRemove && (
                        <button
                          className="btn btn--quiet btn--sm"
                          onClick={() => {
                            if (window.confirm(`Remove ${member.full_name || member.email} from ${team.name}? They keep their projects and move to the Free plan.`)) {
                              run(`remove:${member.user_id}`, () => removeMember(member.user_id));
                            }
                          }}
                          disabled={busy !== null}
                        >
                          {busy === `remove:${member.user_id}` ? 'Removing…' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {!isOwner && (
            <section className="team-panel">
              <div className="team-row">
                <div>
                  <h2 className="display display--h3">Leave this workspace</h2>
                  <p className="team-dim">You keep your projects and move to the Free plan.</p>
                </div>
                <button
                  className="btn btn--quiet btn--sm"
                  onClick={() => {
                    if (window.confirm(`Leave ${team.name}? You keep your projects and move to the Free plan.`)) {
                      run('leave', () => leaveWorkspace());
                    }
                  }}
                  disabled={busy !== null}
                >
                  {busy === 'leave' ? 'Leaving…' : 'Leave'}
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
