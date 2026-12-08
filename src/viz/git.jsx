import { useState, useRef, useEffect, useMemo } from 'react'
import { Viz, Narration, rich, SequenceViz, useInterval } from '../components/engine.jsx'

/* =====================================================================
   Git simulator: a small in-memory Git with a live commit graph
   ===================================================================== */
const hex = () => Math.random().toString(16).slice(2, 9)
function initRepo() {
  const c0 = { id: 'a1b2c3d', msg: 'Initial commit', parents: [], lane: 0, n: 0 }
  return {
    commits: { [c0.id]: c0 }, order: [c0.id], branches: { main: c0.id }, lanes: { main: 0 }, nextLane: 1,
    HEAD: { branch: 'main' }, tags: {}, stash: [], reflog: ['a1b2c3d HEAD@{0}: commit (initial): Initial commit'],
    work: { modified: [], staged: [], files: ['README.md', 'pom.xml'] },
    remote: { main: c0.id }, hidden: {},
  }
}
const clone = (r) => JSON.parse(JSON.stringify(r))
const headId = (r) => (r.HEAD.branch ? r.branches[r.HEAD.branch] : r.HEAD.id)
function ancestors(r, id) { const s = new Set(); const st = [id]; while (st.length) { const x = st.pop(); if (!x || s.has(x)) continue; s.add(x); (r.commits[x]?.parents || []).forEach((p) => st.push(p)) } return s }
function resolve(r, ref) {
  if (!ref) return null
  let m = ref.match(/^(.*?)(~(\d+)|\^+)$/)
  if (m) { let id = resolve(r, m[1]); const n = m[3] ? +m[3] : (m[2].match(/\^/g) || []).length; for (let i = 0; i < n && id; i++) id = r.commits[id].parents[0]; return id }
  if (ref === 'HEAD') return headId(r)
  if (r.branches[ref]) return r.branches[ref]
  if (ref.startsWith('origin/') && r.remote[ref.slice(7)]) return r.remote[ref.slice(7)]
  if (r.tags[ref]) return r.tags[ref]
  const hit = Object.keys(r.commits).filter((k) => k.startsWith(ref) && !r.hidden[k])
  return hit.length === 1 ? hit[0] : null
}
function laneFor(r) { const b = r.HEAD.branch; if (!b) { if (r.lanes.__detached === undefined) r.lanes.__detached = r.nextLane++; return r.lanes.__detached } if (r.lanes[b] === undefined) r.lanes[b] = r.nextLane++; return r.lanes[b] }
function mkCommit(r, msg, parents, extra = {}) {
  const id = hex()
  r.commits[id] = { id, msg, parents, lane: laneFor(r), n: r.order.length, ...extra }
  r.order.push(id)
  return id
}
function moveHead(r, id, why) { if (r.HEAD.branch) r.branches[r.HEAD.branch] = id; else r.HEAD.id = id; r.reflog.unshift(`${id} HEAD@{0}: ${why}`) }
function tokenize(s) { const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m; while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]); return out }

function run(r0, line) {
  const r = clone(r0)
  const t = tokenize(line.trim())
  const out = (text, explain, repo = r) => ({ repo, text, explain })
  if (!t.length) return out('', '')
  if (t[0] === 'clear') return { clear: true, repo: r0 }
  if (t[0] === 'help') return out(HELP, 'Supported commands are listed above. Try the guided missions too!', r0)
  if (t[0] === 'touch' || t[0] === 'edit') {
    const f = t[1] || 'Ticket.java'
    if (!r.work.files.includes(f)) r.work.files.push(f)
    if (!r.work.modified.includes(f)) r.work.modified.push(f)
    return out(`(modified ${f})`, `You changed **${f}** in the working directory. Git sees it as modified but it is NOT staged yet.`)
  }
  if (t[0] !== 'git') return out(`command not found: ${t[0]} (try "help")`, '', r0)
  const [, cmd, ...a] = t
  const flags = a.filter((x) => x.startsWith('-'))
  const args = a.filter((x) => !x.startsWith('-'))
  const cur = headId(r)
  switch (cmd) {
    case 'init': return out('Reinitialized existing Git repository in /trace/.git/', '`git init` creates the hidden **.git** folder (object database + refs).', r0)
    case 'status': {
      const lines = [`On branch ${r.HEAD.branch || '(HEAD detached at ' + cur + ')'}`]
      const ah = r.HEAD.branch && r.remote[r.HEAD.branch] ? [...ancestors(r, cur)].filter((x) => !ancestors(r, r.remote[r.HEAD.branch]).has(x)).length : 0
      if (ah) lines.push(`Your branch is ahead of 'origin/${r.HEAD.branch}' by ${ah} commit(s).`)
      if (r.work.staged.length) lines.push('Changes to be committed:', ...r.work.staged.map((f) => '   modified: ' + f))
      if (r.work.modified.length) lines.push('Changes not staged for commit:', ...r.work.modified.map((f) => '   modified: ' + f))
      if (!r.work.staged.length && !r.work.modified.length) lines.push('nothing to commit, working tree clean')
      return out(lines.join('\n'), '`git status` compares working directory ↔ staging area ↔ last commit.', r0)
    }
    case 'add': {
      const files = args[0] === '.' || flags.includes('-A') ? [...r.work.modified] : args.filter((f) => r.work.modified.includes(f))
      if (!files.length) return out('nothing to add (edit a file first: edit Ticket.java)', '', r0)
      r.work.modified = r.work.modified.filter((f) => !files.includes(f)); r.work.staged = [...new Set([...r.work.staged, ...files])]
      return out('', `**Staged** ${files.join(', ')}. The staging area (index) is a draft of your next commit — you choose exactly what goes in.`)
    }
    case 'commit': {
      const mi = a.findIndex((x) => x === '-m' || x === '-am' || x === '--message'); const msg = mi >= 0 ? a[mi + 1] : 'update'
      if (flags.includes('--amend')) { const old = r.commits[cur]; const id = mkCommit(r, msg || old.msg, old.parents); r.hidden[cur] = true; r.commits[id].lane = old.lane; r.work.staged = []; moveHead(r, id, 'commit (amend): ' + msg); return out(`[${r.HEAD.branch} ${id}] ${msg}`, `**--amend** created a NEW commit ${id} replacing ${cur} (different hash!). Never amend commits you already pushed.`) }
      if (flags.includes('-a') || flags.includes('-am')) { r.work.staged = [...new Set([...r.work.staged, ...r.work.modified])]; r.work.modified = [] }
      if (!r.work.staged.length) return out('nothing to commit (use "edit <file>" then "git add")', '', r0)
      const id = mkCommit(r, msg, [cur]); const n = r.work.staged.length; r.work.staged = []
      moveHead(r, id, 'commit: ' + msg)
      return out(`[${r.HEAD.branch || 'detached HEAD'} ${id}] ${msg}\n ${n} file(s) changed`, `New commit **${id}** = snapshot of the staged files + pointer to parent ${cur}. The branch pointer **${r.HEAD.branch || 'HEAD'}** moved forward to it.${r.HEAD.branch ? '' : ' ⚠️ Detached HEAD: this commit belongs to no branch — create one (git switch -c name) or it can be lost.'}`)
    }
    case 'branch': {
      if (flags.includes('-d') || flags.includes('-D')) { const b = args[0]; if (!r.branches[b]) return out(`error: branch '${b}' not found`, '', r0); if (r.HEAD.branch === b) return out(`error: cannot delete the branch you are on`, '', r0); delete r.branches[b]; return out(`Deleted branch ${b}.`, 'Only the **pointer** was deleted; commits stay (reachable via reflog for a while).') }
      if (!args.length) return out(Object.keys(r.branches).map((b) => (b === r.HEAD.branch ? '* ' : '  ') + b).join('\n'), '', r0)
      if (r.branches[args[0]]) return out(`fatal: a branch named '${args[0]}' already exists`, '', r0)
      r.branches[args[0]] = resolve(r, args[1] || 'HEAD')
      return out('', `Created branch **${args[0]}** → a 41-byte file holding commit id ${r.branches[args[0]]}. Branches are cheap pointers! You are still on ${r.HEAD.branch}.`)
    }
    case 'checkout': case 'switch': {
      const create = flags.includes('-b') || flags.includes('-c')
      const target = args[0]
      if (r.work.modified.length || r.work.staged.length) { /* git carries changes if no conflict – keep simple */ }
      if (create) { if (r.branches[target]) return out(`fatal: branch '${target}' already exists`, '', r0); r.branches[target] = cur; r.HEAD = { branch: target }; r.reflog.unshift(`${cur} HEAD@{0}: checkout: moving to ${target}`); return out(`Switched to a new branch '${target}'`, `Created **${target}** at ${cur} and moved **HEAD** to it. New commits will now advance ${target}.`) }
      if (r.branches[target]) { r.HEAD = { branch: target }; r.reflog.unshift(`${r.branches[target]} HEAD@{0}: checkout: moving to ${target}`); return out(`Switched to branch '${target}'`, `**HEAD** now points to ${target} (${r.branches[target]}). Working files are updated to that snapshot.`) }
      const id = resolve(r, target)
      if (!id || cmd === 'switch') return out(`error: pathspec '${target}' did not match`, '', r0)
      r.HEAD = { id }; r.reflog.unshift(`${id} HEAD@{0}: checkout: moving to ${id}`)
      return out(`Note: switching to '${id}'.\nYou are in 'detached HEAD' state.`, '**Detached HEAD**: HEAD points directly at a commit, not a branch. Fine for looking around; create a branch before committing.')
    }
    case 'merge': {
      const src = args[0]; const sid = resolve(r, src)
      if (!sid) return out(`merge: ${src} - not something we can merge`, '', r0)
      const anc = ancestors(r, cur)
      if (anc.has(sid)) return out('Already up to date.', `${src} is already contained in ${r.HEAD.branch}.`, r0)
      if (ancestors(r, sid).has(cur) && !flags.includes('--no-ff')) { moveHead(r, sid, 'merge ' + src + ': Fast-forward'); return out(`Updating ${cur}..${sid}\nFast-forward`, `**Fast-forward**: ${r.HEAD.branch} had no new commits, so Git just **moved the pointer** to ${sid}. No merge commit, linear history.`) }
      const id = mkCommit(r, `Merge branch '${src}' into ${r.HEAD.branch}`, [cur, sid]); moveHead(r, id, 'merge ' + src)
      return out(`Merge made by the 'ort' strategy.`, `**Three-way merge**: both branches had new commits. Git used the common ancestor + both tips and created merge commit **${id}** with **two parents**. (If both changed the same lines → conflict to resolve manually.)`)
    }
    case 'rebase': {
      const onto = resolve(r, args[0]); if (!onto) return out('fatal: invalid upstream', '', r0)
      if (!r.HEAD.branch) return out('fatal: rebase needs a branch', '', r0)
      const base = ancestors(r, onto)
      const mine = r.order.filter((id) => ancestors(r, cur).has(id) && !base.has(id) && !r.hidden[id])
      if (!mine.length) return out('Current branch is up to date.', '', r0)
      let p = onto; const map = []
      mine.forEach((id) => { const n = mkCommit(r, r.commits[id].msg, [p]); r.hidden[id] = true; map.push(`${id}→${n}`); p = n })
      moveHead(r, p, 'rebase finished onto ' + args[0])
      return out(`Successfully rebased and updated refs/heads/${r.HEAD.branch}.`, `**Rebase** replayed ${mine.length} commit(s) on top of ${args[0]} as NEW commits (${map.join(', ')}). History is linear, but hashes changed → never rebase commits others already pulled; push with **--force-with-lease**.`)
    }
    case 'reset': {
      const mode = flags.find((f) => ['--soft', '--mixed', '--hard'].includes(f)) || '--mixed'
      const id = resolve(r, args[0] || 'HEAD'); if (!id) return out('fatal: ambiguous argument', '', r0)
      const removed = [...ancestors(r, cur)].filter((x) => !ancestors(r, id).has(x)).length
      moveHead(r, id, `reset: moving to ${args[0]}`)
      if (mode === '--soft') { r.work.staged = [...new Set([...r.work.staged, 'changes-from-undone-commits'])] }
      if (mode === '--mixed') { r.work.modified = [...new Set([...r.work.modified, ...r.work.staged, 'changes-from-undone-commits'])]; r.work.staged = [] }
      if (mode === '--hard') { r.work.modified = []; r.work.staged = [] }
      return out(mode === '--hard' ? `HEAD is now at ${id}` : 'Unstaged changes after reset', `**reset ${mode}** moved ${r.HEAD.branch || 'HEAD'} back to ${id} (${removed} commit(s) no longer on the branch). ${mode === '--soft' ? 'Changes kept **staged**.' : mode === '--mixed' ? 'Changes kept in working dir, **unstaged**.' : '⚠️ Changes **discarded**. Recover with git reflog if needed.'} Rewrites history → local branches only.`)
    }
    case 'revert': {
      const id = resolve(r, args[0] || 'HEAD'); if (!id) return out('fatal: bad revision', '', r0)
      const n = mkCommit(r, `Revert "${r.commits[id].msg}"`, [cur], { revert: true }); moveHead(r, n, 'revert')
      return out(`[${r.HEAD.branch} ${n}] Revert "${r.commits[id].msg}"`, `**Revert** added a NEW commit ${n} that applies the opposite changes of ${id}. History is preserved → safe on shared branches like main.`)
    }
    case 'cherry-pick': {
      const id = resolve(r, args[0]); if (!id) return out('fatal: bad revision', '', r0)
      const n = mkCommit(r, r.commits[id].msg + ' (cherry-picked)', [cur], { cherry: true }); moveHead(r, n, 'cherry-pick')
      return out(`[${r.HEAD.branch} ${n}] ${r.commits[id].msg}`, `**Cherry-pick** copied the changes of ${id} as a new commit ${n} on ${r.HEAD.branch}. Typical: bring one hotfix into a release branch.`)
    }
    case 'stash': {
      const sub = args[0]
      if (sub === 'list') return out(r.stash.map((s, k) => `stash@{${k}}: WIP on ${s.branch}: ${s.files.join(', ')}`).join('\n') || '(empty)', '', r0)
      if (sub === 'pop' || sub === 'apply') { if (!r.stash.length) return out('No stash entries found.', '', r0); const s = sub === 'pop' ? r.stash.shift() : r.stash[0]; r.work.modified = [...new Set([...r.work.modified, ...s.files])]; return out(`Restored ${s.files.join(', ')}`, `**stash ${sub}** re-applied your shelved changes${sub === 'pop' ? ' and removed the entry' : ''}.`) }
      const files = [...r.work.modified, ...r.work.staged]; if (!files.length) return out('No local changes to save', '', r0)
      r.stash.unshift({ files, branch: r.HEAD.branch }); r.work.modified = []; r.work.staged = []
      return out(`Saved working directory and index state WIP on ${r.HEAD.branch}`, '**Stash** shelved your uncommitted changes → clean working tree. Switch branches, fix the urgent bug, come back and `git stash pop`.')
    }
    case 'tag': { if (!args.length) return out(Object.keys(r.tags).join('\n') || '(no tags)', '', r0); r.tags[args[0]] = resolve(r, args[1] || 'HEAD'); return out('', `Tag **${args[0]}** marks ${r.tags[args[0]]} permanently (e.g. a release v1.0.0). Unlike branches, tags don’t move. Push with git push origin ${args[0]}.`) }
    case 'log': {
      const seen = ancestors(r, cur)
      const lines = r.order.filter((id) => seen.has(id) && !r.hidden[id]).reverse().map((id) => { const labels = [...Object.entries(r.branches).filter(([, v]) => v === id).map(([k]) => (k === r.HEAD.branch ? 'HEAD -> ' + k : k)), ...Object.entries(r.remote).filter(([, v]) => v === id).map(([k]) => 'origin/' + k), ...Object.entries(r.tags).filter(([, v]) => v === id).map(([k]) => 'tag: ' + k)]; return `${id}${labels.length ? ' (' + labels.join(', ') + ')' : ''} ${r.commits[id].msg}` })
      return out(lines.join('\n'), '`git log --oneline --graph --all` is the text version of the graph on the right.', r0)
    }
    case 'reflog': return out(r.reflog.slice(0, 12).map((l, k) => l.replace('HEAD@{0}', `HEAD@{${k}}`)).join('\n'), '**reflog** records every position HEAD has been in — your safety net after a bad reset/rebase: `git reset --hard <id>`.', r0)
    case 'push': {
      const b = args[1] || r.HEAD.branch; const id = r.branches[b]
      if (!id) return out('error: src refspec does not match any', '', r0)
      const rid = r.remote[b]
      const force = flags.some((f) => f.startsWith('--force') || f === '-f')
      if (rid && !ancestors(r, id).has(rid) && !force) return out(` ! [rejected] ${b} -> ${b} (non-fast-forward)\nhint: Updates were rejected because the remote contains work that you do not have locally. Pull first.`, '❌ **Rejected**: the remote branch has commits you don’t have (or you rewrote history). Run `git pull --rebase` first, or `--force-with-lease` if you intentionally rewrote YOUR branch.', r0)
      r.remote[b] = id
      return out(`To github.com:altruist/trace.git\n   ${rid || '0000000'}..${id}  ${b} -> ${b}`, `**Pushed**: uploaded missing commits and moved **origin/${b}** to ${id}.${force ? ' (forced)' : ''}`)
    }
    case 'fetch': { let n = 0; Object.keys(r.hidden).forEach((k) => { if (r.commits[k]?.remoteOnly) { delete r.hidden[k]; r.commits[k].remoteOnly = false; n++ } }); return out(n ? `From github.com:altruist/trace\n   ${Object.entries(r.remote).map(([b, v]) => `-> origin/${b} ${v}`).join('\n   ')}` : 'Already up to date with remote.', n ? `**Fetch** downloaded ${n} new commit(s) and moved **origin/main**, but your local branch and files are untouched. Inspect, then merge or rebase.` : 'Nothing new on the remote. (Click "👥 Teammate pushes" to simulate a colleague.)') }
    case 'pull': {
      const f = run(r0, 'git fetch'); let rr = f.repo
      const b = rr.HEAD.branch; if (!b || !rr.remote[b]) return out(f.text + '\n(no tracking branch)', '', rr)
      const rebase = flags.includes('--rebase')
      const m = run(rr, rebase ? `git rebase origin/${b}` : `git merge origin/${b}`)
      return out(f.text + '\n' + m.text, `**Pull = fetch + ${rebase ? 'rebase' : 'merge'}**. ${m.explain}`, m.repo)
    }
    case 'restore': {
      if (flags.includes('--staged')) { const fs = args[0] === '.' ? r.work.staged : args; r.work.staged = r.work.staged.filter((x) => !fs.includes(x)); r.work.modified = [...new Set([...r.work.modified, ...fs])]; return out('', '**Unstaged** the file(s): changes still in your working directory.') }
      const fs = args[0] === '.' ? r.work.modified : args; r.work.modified = r.work.modified.filter((x) => !fs.includes(x)); return out('', '⚠️ **Discarded** working-directory changes (back to the last committed/staged version).')
    }
    default: return out(`git: '${cmd}' is not supported in this simulator. Type "help".`, '', r0)
  }
}
const HELP = `Supported:  edit <file> | git status | git add <file|.> | git commit -m "msg" [--amend] [-a]
git branch [name] [-d name] | git checkout [-b] <branch|hash> | git switch [-c] <branch>
git merge <branch> [--no-ff] | git rebase <branch> | git reset [--soft|--mixed|--hard] <ref>
git revert <ref> | git cherry-pick <ref> | git stash [pop|apply|list] | git tag <name>
git log | git reflog | git push [origin <branch>] [--force-with-lease] | git fetch | git pull [--rebase]
git restore [--staged] <file|.>      refs: main, HEAD, HEAD~2, HEAD^, origin/main, abc123d`

function GitGraph({ r }) {
  const vis = r.order.filter((id) => !r.hidden[id])
  const X = (c) => 40 + vis.indexOf(c.id) * 78
  const Y = (c) => 50 + c.lane * 62
  const lanes = Math.max(...vis.map((id) => r.commits[id].lane)) + 1
  const W = Math.max(900, 80 + vis.length * 78), H = 90 + lanes * 62
  const head = headId(r)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: Math.min(W, 1400) }}>
      {vis.flatMap((id) => r.commits[id].parents.filter((p) => !r.hidden[p] && r.commits[p]).map((p, k) => { const a = r.commits[p], b = r.commits[id]; const x1 = X(a), y1 = Y(a), x2 = X(b), y2 = Y(b); return <path key={id + p} d={`M${x1} ${y1} C ${x1 + 40} ${y1}, ${x2 - 40} ${y2}, ${x2} ${y2}`} stroke={k ? '#ff6bd6' : '#5a66a8'} strokeWidth={2.5} fill="none" /> }))}
      {vis.map((id) => {
        const c = r.commits[id]
        const labels = [...Object.entries(r.branches).filter(([, v]) => v === id).map(([k]) => ({ t: k, c: k === r.HEAD.branch ? '#00d4ff' : '#7c5cff', head: k === r.HEAD.branch })), ...Object.entries(r.remote).filter(([, v]) => v === id).map(([k]) => ({ t: 'origin/' + k, c: '#ffb547' })), ...Object.entries(r.tags).filter(([, v]) => v === id).map(([k]) => ({ t: '🏷 ' + k, c: '#2ee59d' }))]
        if (!r.HEAD.branch && head === id) labels.unshift({ t: 'HEAD (detached)', c: '#ff5c7a' })
        const col = c.parents.length > 1 ? '#ff6bd6' : c.revert ? '#ff5c7a' : c.cherry ? '#ffb547' : '#7c5cff'
        return (
          <g key={id} className="fade-in">
            <circle cx={X(c)} cy={Y(c)} r={id === head ? 15 : 12} fill={id === head ? '#00d4ff' : col} stroke="#fff" strokeWidth={id === head ? 3 : 1} />
            <text x={X(c)} y={Y(c) + 30} textAnchor="middle" fill="#8f98c2" fontSize={10} fontFamily="JetBrains Mono, monospace">{id}</text>
            <text x={X(c)} y={Y(c) + 42} textAnchor="middle" fill="#cfd6ff" fontSize={9.5}>{c.msg.length > 14 ? c.msg.slice(0, 13) + '…' : c.msg}</text>
            {labels.map((l, k) => <g key={l.t}><rect x={X(c) - 44} y={Y(c) - 40 - k * 19} width={88} height={16} rx={5} fill={l.c} /><text x={X(c)} y={Y(c) - 28 - k * 19} textAnchor="middle" fontSize={10} fontWeight="800" fill="#000">{l.head ? 'HEAD→' : ''}{l.t}</text></g>)}
          </g>
        )
      })}
    </svg>
  )
}

const MISSIONS = {
  'Feature branch + merge': ['git switch -c feature/ess-sync', 'edit EssClient.java', 'git add .', 'git commit -m "Add ESS client"', 'edit SyncJob.java', 'git commit -am "Add sync job"', 'git switch main', 'edit README.md', 'git commit -am "Update docs"', 'git merge feature/ess-sync'],
  'Fast-forward merge': ['git switch -c hotfix', 'edit Ticket.java', 'git commit -am "Fix NPE"', 'git switch main', 'git merge hotfix', 'git branch -d hotfix'],
  'Rebase onto main': ['git switch -c feature/retry', 'edit Retry.java', 'git commit -am "Add retry"', 'edit Retry.java', 'git commit -am "Backoff"', 'git switch main', 'edit pom.xml', 'git commit -am "Bump Spring Boot"', 'git switch feature/retry', 'git rebase main'],
  'Undo: reset vs revert': ['edit A.java', 'git commit -am "Good change"', 'edit B.java', 'git commit -am "Bad change"', 'git revert HEAD', 'git reset --hard HEAD~2', 'git reflog'],
  'Stash an urgent fix': ['edit Feature.java', 'git stash', 'git switch -c urgent', 'edit Bug.java', 'git commit -am "Urgent fix"', 'git switch main', 'git merge urgent', 'git stash pop', 'git status'],
  'Pull conflict & push': ['edit Local.java', 'git commit -am "My work"', '__teammate', 'git push', 'git pull --rebase', 'git push'],
}

export function GitSim() {
  const [repo, setRepo] = useState(initRepo)
  const [hist, setHist] = useState([{ c: 'help', o: HELP }])
  const [input, setInput] = useState('')
  const [explain, setExplain] = useState('This is a real mini-Git. Type commands below (e.g. `git switch -c feature`, `edit Ticket.java`, `git commit -am "msg"`) or run a guided mission. The graph updates live.')
  const [cmds, setCmds] = useState([])
  const termRef = useRef()
  const repoRef = useRef(repo)
  repoRef.current = repo
  useEffect(() => { termRef.current?.scrollTo(0, 1e6) }, [hist])
  const exec = (line) => {
    if (line === '__teammate') return teammate()
    const res = run(repoRef.current, line)
    if (res.clear) { setHist([]); return }
    repoRef.current = res.repo
    setRepo(res.repo)
    setHist((h) => [...h, { c: line, o: res.text }])
    if (res.explain) setExplain(res.explain)
    setCmds((c) => [line, ...c].slice(0, 50))
  }
  const teammate = () => {
    const r = clone(repoRef.current)
    const base = r.remote.main
    const id = hex()
    if (r.lanes.__team === undefined) r.lanes.__team = r.nextLane++
    r.commits[id] = { id, msg: "Teammate's commit", parents: [base], lane: r.lanes.__team, n: r.order.length, remoteOnly: true }
    r.order.push(id); r.hidden[id] = true; r.remote.main = id
    repoRef.current = r; setRepo(r)
    setHist((h) => [...h, { c: '# 👥 Neha pushed a commit to origin/main', o: '' }])
    setExplain('👥 A teammate pushed to **origin/main** on GitHub. Your local repo does not know yet — run `git fetch` (or `git pull`). If you push now, it will be **rejected**.')
  }
  const mission = (name) => { MISSIONS[name].forEach((c, i) => setTimeout(() => exec(c), i * 700)) }
  return (
    <Viz title="Git simulator — type real commands, watch the graph" desc="Commits are circles, branches are movable labels, HEAD is highlighted in cyan, origin/* in orange (the remote). Pink = merge commits.">
      <div className="controls" style={{ marginTop: 0 }}>
        <span style={{ fontSize: 13, color: '#8f98c2' }}>Guided missions:</span>
        {Object.keys(MISSIONS).map((m) => <button key={m} className="btn small" onClick={() => mission(m)}>{m}</button>)}
        <button className="btn small" onClick={teammate}>👥 Teammate pushes</button>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => { const r = initRepo(); repoRef.current = r; setRepo(r); setHist([]); setExplain('Fresh repository.') }}>⟲ New repo</button>
      </div>
      <div className="stage" style={{ marginTop: 10, overflowX: 'auto' }}><GitGraph r={repo} /></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 12, marginTop: 12 }}>
        <div className="terminal" ref={termRef} onClick={() => document.getElementById('git-in')?.focus()}>
          {hist.map((h, k) => <div key={k}><div><span className="prompt">ankit@trace {repo.HEAD.branch ? `(${repo.HEAD.branch})` : ''} $ </span>{h.c}</div>{h.o && <pre style={{ margin: 0, whiteSpace: 'pre-wrap', color: '#aab4e8' }}>{h.o}</pre>}</div>)}
          <div><span className="prompt">ankit@trace ({repo.HEAD.branch || 'detached'}) $ </span>
            <input id="git-in" value={input} autoComplete="off" spellCheck={false} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { exec(input); setInput('') } if (e.key === 'ArrowUp' && cmds[0]) setInput(cmds[0]) }} placeholder='git commit -am "message"' />
          </div>
        </div>
        <div className="stage">
          <b>Working dir & index</b>
          <div style={{ fontSize: 12.5, marginTop: 8 }}>✏️ modified: <span className="warn">{repo.work.modified.join(', ') || '—'}</span></div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>📥 staged: <span className="ok">{repo.work.staged.join(', ') || '—'}</span></div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>📦 stash: {repo.stash.length} entr{repo.stash.length === 1 ? 'y' : 'ies'}</div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>🧭 HEAD → <b>{repo.HEAD.branch || headId(repo)}</b></div>
          <div style={{ fontSize: 12.5, marginTop: 4 }}>🌿 branches: {Object.keys(repo.branches).join(', ')}</div>
        </div>
      </div>
      <Narration>{rich(explain)}</Narration>
    </Viz>
  )
}

/* ============ Git 4 areas ============ */
export function GitAreas() {
  const [s, setS] = useState({ wd: [], idx: [], local: ['c1'], remote: ['c1'], remoteNew: [], n: 1, note: 'Your project lives in 4 places. Edit a file to begin.', anim: null })
  const act = (k) => setS((o) => {
    const x = { ...o, anim: k }
    if (k === 'edit') { const f = ['Ticket.java', 'SyncJob.java', 'application.yml'][o.wd.length % 3]; if (o.wd.includes(f)) return o; return { ...x, wd: [...o.wd, f], note: `Edited **${f}** → it is in the **working directory** (only on disk, untracked by the next commit).` } }
    if (k === 'add') { if (!o.wd.length) return { ...o, note: 'Nothing modified to add.' }; return { ...x, idx: [...o.idx, ...o.wd], wd: [], note: '`git add` copies the current content into the **staging area (index)** — the draft of the next commit.' } }
    if (k === 'commit') { if (!o.idx.length) return { ...o, note: 'Nothing staged. `git commit` only records what is in the index.' }; const c = 'c' + (o.n + 1); return { ...x, idx: [], local: [...o.local, c], n: o.n + 1, note: `\`git commit\` saved snapshot **${c}** into your **local repository** (.git). Still only on your machine!` } }
    if (k === 'push') { if (o.remoteNew.length) return { ...o, note: '❌ push rejected — remote has commits you don’t have. Fetch/pull first.' }; return { ...x, remote: [...o.local], note: '`git push` uploads your new commits to the **remote** (GitHub) and moves origin/main.' } }
    if (k === 'team') { const c = 't' + (o.remoteNew.length + 1); return { ...x, remoteNew: [...o.remoteNew, c], note: `👥 A teammate pushed **${c}** to GitHub.` } }
    if (k === 'fetch') { if (!o.remoteNew.length) return { ...o, note: 'Fetch: nothing new.' }; return { ...x, fetched: o.remoteNew, note: '`git fetch` downloads remote commits into **origin/main** (remote-tracking branch). Your files and local main are unchanged.' } }
    if (k === 'pull') { if (!o.remoteNew.length) return { ...o, note: 'Already up to date.' }; const local = [...o.local, ...o.remoteNew]; return { ...x, local, remote: [...o.remote, ...o.remoteNew], remoteNew: [], fetched: null, note: '`git pull` = fetch + merge (or rebase) → teammate commits are now in your local branch and working files.' } }
    if (k === 'restore') return { ...x, wd: [], note: '`git restore <file>` discards working-dir changes ⚠️.' }
    if (k === 'unstage') return { ...x, wd: [...o.wd, ...o.idx], idx: [], note: '`git restore --staged <file>` moves changes back from index to working dir.' }
    return o
  })
  const Col = ({ title, sub, items, color, extra }) => (
    <div style={{ flex: 1, minWidth: 150, padding: 12, borderRadius: 14, border: '1px solid ' + color, background: color + '12' }}>
      <b style={{ color }}>{title}</b><div style={{ fontSize: 11.5, color: '#8f98c2', marginBottom: 10 }}>{sub}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{items.map((f) => <div key={f} className="fade-in mono" style={{ padding: '6px 10px', borderRadius: 8, background: '#0b1026', border: '1px solid #2b3566', fontSize: 12 }}>{f.startsWith('c') || f.startsWith('t') ? '● ' : '📄 '}{f}</div>)}{extra}</div>
    </div>
  )
  return (
    <Viz title="The 4 areas of Git" desc="Working directory → staging area → local repository → remote repository. Every everyday command moves data between these.">
      <div className="controls" style={{ marginTop: 0 }}>
        {[['edit', '✏️ edit file'], ['add', 'git add'], ['commit', 'git commit'], ['push', 'git push'], ['team', '👥 teammate pushes'], ['fetch', 'git fetch'], ['pull', 'git pull'], ['unstage', 'git restore --staged'], ['restore', 'git restore']].map(([k, l]) => <button key={k} className={'btn small' + (k === 'commit' || k === 'push' ? ' primary' : '')} onClick={() => act(k)}>{l}</button>)}
      </div>
      <div className="stage" style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap' }}>
        <Col title="Working directory" sub="files on disk you edit" items={s.wd} color="#ffb547" />
        <Col title="Staging area (index)" sub="next commit draft" items={s.idx} color="#2ee59d" />
        <Col title="Local repository" sub=".git — your commits" items={[...s.local].reverse()} color="#7c5cff" extra={s.fetched && <div style={{ fontSize: 11.5, color: '#ffb547' }}>origin/main → {s.fetched.join(', ')} (fetched)</div>} />
        <Col title="Remote (GitHub)" sub="origin — shared" items={[...s.remote, ...s.remoteNew].reverse()} color="#00d4ff" />
      </div>
      <Narration>{rich(s.note)}</Narration>
    </Viz>
  )
}

/* ============ GitHub PR flow ============ */
export function GhFlow() {
  return <SequenceViz title="GitHub pull request workflow" desc="How a change gets from your laptop into main in a real team."
    actors={['You (local)', 'GitHub', 'GitHub Actions', 'Reviewer']}
    messages={[
      { from: 'You (local)', to: 'You (local)', label: 'git switch -c feature/TRACE-142-ess-sync', note: 'Create a short-lived branch, often named after the ticket. (Open source: first **fork** the repo, then clone your fork.)' },
      { from: 'You (local)', to: 'You (local)', label: 'commits (small, meaningful)', note: 'Commit in small logical steps with clear messages, e.g. `feat: add ESS ticket sync`.' },
      { from: 'You (local)', to: 'GitHub', label: 'git push -u origin feature/TRACE-142', note: '`-u` sets the upstream so later `git push`/`git pull` need no arguments.' },
      { from: 'You (local)', to: 'GitHub', label: 'Open Pull Request → main', note: 'PR description: what & why, how to test, screenshots, linked Jira ticket. **CODEOWNERS** auto-requests the right reviewers.' },
      { from: 'GitHub', to: 'GitHub Actions', label: 'pull_request event', note: 'The PR triggers the CI workflow.' },
      { from: 'GitHub Actions', to: 'GitHub', label: '✅ build ✅ tests ✅ Sonar', reply: 1, color: '#2ee59d', note: 'Status checks appear on the PR. **Branch protection** requires them to pass.' },
      { from: 'Reviewer', to: 'GitHub', label: 'review: "Request changes"', color: '#ffb547', note: 'Reviewer comments on lines (naming, missing test for timeout, N+1 risk…).' },
      { from: 'You (local)', to: 'GitHub', label: 'push fix commits', note: 'Push more commits to the same branch — the PR updates and CI re-runs automatically.' },
      { from: 'Reviewer', to: 'GitHub', label: 'Approve ✅', color: '#2ee59d', note: 'Required approvals reached (e.g. 1–2).' },
      { from: 'GitHub', to: 'GitHub', label: 'Squash & merge → main', note: '**Squash and merge** = one clean commit on main (most popular). Alternatives: merge commit, rebase and merge. Branch is deleted.' },
      { from: 'GitHub', to: 'GitHub Actions', label: 'push to main event', note: 'Merge to main triggers the deploy workflow (build image → staging → production).' },
    ]} />
}

/* ============ GitHub Actions runner ============ */
export function GhActions() {
  const [event, setEvent] = useState('pull_request')
  const [failTest, setFailTest] = useState(false)
  const [approve, setApprove] = useState(false)
  const [t, setT] = useState(-1)
  const jobs = useMemo(() => {
    const onMain = event === 'push' || event === 'workflow_dispatch'
    const j = [
      { id: 'build17', name: 'build (java 17)', needs: [], steps: ['actions/checkout@v4', 'actions/setup-java@v4 (cache: maven)', 'mvn -B verify'], dur: 4, fail: failTest },
      { id: 'build21', name: 'build (java 21)', needs: [], steps: ['actions/checkout@v4', 'actions/setup-java@v4 (cache: maven)', 'mvn -B verify'], dur: 5 },
      { id: 'docker', name: 'docker', needs: ['build17', 'build21'], steps: ['docker/login-action@v3 (secrets.DOCKER_TOKEN)', 'docker/build-push-action@v6 tags: app:${{ github.sha }}'], dur: 3, skip: !onMain, why: "if: github.ref == 'refs/heads/main'" },
      { id: 'deploy', name: 'deploy → production', needs: ['docker'], steps: ['environment: production (required reviewers)', 'kubectl set image deployment/trace-api …'], dur: 3, skip: !onMain, gate: true },
    ]
    if (event === 'schedule') return [{ id: 'nightly', name: 'nightly-dependency-scan', needs: [], steps: ['actions/checkout@v4', 'OWASP dependency-check', 'upload-artifact report'], dur: 4 }]
    return j
  }, [event, failTest])
  useInterval(() => setT((x) => (x >= 0 && x < 40 ? x + 1 : x)), 600, t >= 0)
  const status = useMemo(() => {
    const st = {}; const fin = {}
    const order = [...jobs]
    for (let pass = 0; pass < 4; pass++) order.forEach((j) => {
      if (st[j.id]) return
      if (j.needs.some((n) => !st[n])) return
      const deps = j.needs.map((n) => st[n])
      if (deps.some((d) => d.s === 'failure' || d.s === 'skipped' || d.s === 'cancelled')) { st[j.id] = { s: 'skipped', why: 'a needed job did not succeed' }; fin[j.id] = Math.max(0, ...j.needs.map((n) => fin[n])); return }
      if (j.skip) { st[j.id] = { s: 'skipped', why: j.why || 'condition false' }; fin[j.id] = Math.max(0, ...j.needs.map((n) => fin[n] || 0)); return }
      const start = Math.max(0, ...j.needs.map((n) => fin[n] || 0))
      if (j.gate && !approve) { st[j.id] = t >= start ? { s: 'waiting', why: 'waiting for approval (environment protection rule)', start } : { s: 'queued' }; fin[j.id] = 999; return }
      const end = start + j.dur
      fin[j.id] = end
      st[j.id] = t < 0 ? { s: 'idle' } : t < start ? { s: 'queued' } : t < end ? { s: 'in_progress', p: (t - start) / j.dur, start } : { s: j.fail ? 'failure' : 'success', start }
    })
    return st
  }, [jobs, t, approve])
  const C = { idle: '#2b3566', queued: '#8f98c2', in_progress: '#ffb547', success: '#2ee59d', failure: '#ff5c7a', skipped: '#4d5785', waiting: '#00d4ff' }
  const ico = { idle: '○', queued: '◌', in_progress: '◐', success: '✔', failure: '✖', skipped: '⊘', waiting: '⏸' }
  const yaml = event === 'schedule' ? `on:\n  schedule:\n    - cron: '30 21 * * *'   # 03:00 IST nightly (cron is UTC)\njobs:\n  nightly-dependency-scan:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: mvn org.owasp:dependency-check-maven:check` : `name: ci\non:\n  push: { branches: [main] }\n  pull_request:\n  workflow_dispatch:          # manual "Run workflow" button\npermissions: { contents: read }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix: { java: [17, 21] }   # 2 parallel jobs\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-java@v4\n        with: { distribution: temurin, java-version: \${{ matrix.java }}, cache: maven }\n      - run: mvn -B verify\n  docker:\n    needs: build\n    if: github.ref == 'refs/heads/main'\n    runs-on: ubuntu-latest\n    steps:\n      - uses: docker/login-action@v3\n        with: { username: \${{ secrets.DOCKER_USER }}, password: \${{ secrets.DOCKER_TOKEN }} }\n      - uses: docker/build-push-action@v6\n        with: { push: true, tags: "org/trace-api:\${{ github.sha }}" }\n  deploy:\n    needs: docker\n    environment: production      # manual approval gate\n    runs-on: ubuntu-latest\n    steps:\n      - run: kubectl set image deployment/trace-api app=org/trace-api:\${{ github.sha }}`
  return (
    <Viz title="GitHub Actions — workflow runner simulator" desc="Choose the triggering event, then run the workflow. See which jobs run in parallel (matrix), which wait (needs), which are skipped (if:), and the manual approval gate (environment).">
      <div className="controls" style={{ marginTop: 0 }}>
        {[['pull_request', 'pull_request'], ['push', 'push → main'], ['workflow_dispatch', 'workflow_dispatch (manual)'], ['schedule', 'schedule (cron)']].map(([k, l]) => <button key={k} className={'btn small' + (event === k ? ' on' : '')} onClick={() => { setEvent(k); setT(-1); setApprove(false) }}>on: {l}</button>)}
      </div>
      <div className="controls">
        <button className="btn small primary" onClick={() => { setT(0); setApprove(false) }}>▶ Run workflow</button>
        <button className={'btn small' + (failTest ? ' on' : '')} onClick={() => { setFailTest((f) => !f); setT(-1) }}>💥 make a test fail (java 17)</button>
        {status.deploy?.s === 'waiting' && <button className="btn small" style={{ background: '#00d4ff', color: '#000' }} onClick={() => setApprove(true)}>✅ Approve production deploy</button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 12, marginTop: 10 }}>
        <div className="stage">
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {[...new Set(jobs.map((j) => j.needs.length === 0 ? 0 : j.id === 'docker' ? 1 : 2))].map((col) => (
              <div key={col} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 180, flex: 1 }}>
                {jobs.filter((j) => (j.needs.length === 0 ? 0 : j.id === 'docker' ? 1 : 2) === col).map((j) => { const s = status[j.id] || { s: 'idle' }; return (
                  <div key={j.id} style={{ padding: 10, borderRadius: 12, border: '2px solid ' + C[s.s], background: C[s.s] + '14' }}>
                    <b style={{ fontSize: 13 }}>{ico[s.s]} {j.name}</b>
                    <div style={{ fontSize: 11, color: '#8f98c2' }}>{s.s}{s.why ? ' — ' + s.why : ''}</div>
                    {s.s === 'in_progress' && <div className="progress"><div style={{ width: s.p * 100 + '%' }} /></div>}
                    <div className="mono" style={{ fontSize: 10.5, marginTop: 6, lineHeight: 1.6 }}>{j.steps.map((st, k) => { const done = s.s === 'success' || s.s === 'failure' || (s.s === 'in_progress' && k < s.p * j.steps.length); return <div key={k} style={{ color: done ? (s.s === 'failure' && k === j.steps.length - 1 ? '#ff5c7a' : '#2ee59d') : '#6a74a8' }}>{done ? '✓' : '·'} {st}</div> })}</div>
                    {j.needs.length > 0 && <div style={{ fontSize: 10.5, color: '#8f98c2', marginTop: 4 }}>needs: {j.needs.join(', ')}</div>}
                  </div>) })}
              </div>
            ))}
          </div>
        </div>
        <div className="code" style={{ fontSize: 11.5, maxHeight: 440 }}>{`# .github/workflows/ci.yml\n` + yaml}</div>
      </div>
      <Narration>{rich(t < 0 ? `**Event → Workflow → Jobs → Steps.** Each job runs on a fresh **runner** VM (ubuntu-latest). Jobs run in **parallel** unless linked by \`needs\`. The \`matrix\` fans one job out per Java version. Secrets are injected via \`\${{ secrets.X }}\` and masked in logs.` : status.build17?.s === 'failure' ? '❌ A matrix job failed → `docker` and `deploy` are **skipped** (their `needs` didn’t succeed) and the PR shows a red ✗. Fix the test and push again.' : status.deploy?.s === 'waiting' ? '⏸ The `production` **environment** has required reviewers → the job pauses until someone approves. Great for controlled releases.' : status.deploy?.s === 'success' ? '🚀 Deployed! Image tagged with the commit SHA = full traceability from production back to the exact commit.' : event === 'pull_request' ? 'On a **pull_request**, `docker` and `deploy` are skipped by the `if:` condition — PRs are only built & tested.' : 'Running…')}</Narration>
    </Viz>
  )
}

/* ============ Command reference ============ */
const CMDS = [
  ['Setup', 'git config --global user.name "Ankit"', 'Set your name/email for commits (also user.email).'],
  ['Setup', 'git init', 'Create a new repository (.git folder) in the current directory.'],
  ['Setup', 'git clone <url> [dir]', 'Copy a remote repository (all history) to your machine; sets origin.'],
  ['Setup', 'git remote -v / git remote add origin <url>', 'List remotes / connect a local repo to GitHub.'],
  ['Basics', 'git status [-s]', 'Show modified, staged and untracked files (-s = short).'],
  ['Basics', 'git add <file> | git add . | git add -p', 'Stage changes; -p lets you pick individual hunks interactively.'],
  ['Basics', 'git commit -m "msg"', 'Record staged changes as a new commit.'],
  ['Basics', 'git commit -am "msg"', 'Stage all TRACKED modified files and commit in one step.'],
  ['Basics', 'git commit --amend', 'Replace the last commit (message or content). Only if not pushed.'],
  ['Basics', 'git diff | git diff --staged', 'Changes not yet staged | changes staged for commit.'],
  ['Basics', 'git rm --cached <file>', 'Stop tracking a file but keep it on disk (then add to .gitignore).'],
  ['Basics', 'git mv old new', 'Rename/move a file and stage it.'],
  ['Branching', 'git branch', 'List local branches (-a includes remote-tracking, -vv shows upstream).'],
  ['Branching', 'git branch <name> | git branch -d <name>', 'Create a branch | delete a merged branch (-D force).'],
  ['Branching', 'git switch <branch> | git switch -c <new>', 'Move HEAD to a branch | create and switch (modern checkout).'],
  ['Branching', 'git checkout <branch|commit> | git checkout -b <new>', 'Older all-in-one command; checking out a commit gives detached HEAD.'],
  ['Branching', 'git merge <branch> [--no-ff] [--squash]', 'Integrate another branch: fast-forward or merge commit; --squash stages all as one change.'],
  ['Branching', 'git merge --abort', 'Cancel a merge with conflicts and go back.'],
  ['Branching', 'git rebase <branch>', 'Replay your commits on top of another branch → linear history.'],
  ['Branching', 'git rebase -i HEAD~5', 'Interactive: reorder, squash, fixup, reword, drop commits.'],
  ['Branching', 'git rebase --continue | --abort', 'After fixing a conflict during rebase | cancel it.'],
  ['Branching', 'git cherry-pick <hash>', 'Apply one specific commit onto the current branch.'],
  ['Remote', 'git fetch [--prune]', 'Download new commits/branches from remote; --prune removes deleted remote branches.'],
  ['Remote', 'git pull [--rebase]', 'fetch + merge (or rebase) into the current branch.'],
  ['Remote', 'git push -u origin <branch>', 'Upload and set upstream tracking.'],
  ['Remote', 'git push --force-with-lease', 'Force push ONLY if the remote is where you expect — safe after rebasing your own branch.'],
  ['Remote', 'git push origin --delete <branch>', 'Delete a remote branch.'],
  ['Remote', 'git push origin <tag> | --tags', 'Publish tags.'],
  ['Undo', 'git restore <file>', 'Discard unstaged changes in a file (old: git checkout -- file).'],
  ['Undo', 'git restore --staged <file>', 'Unstage (keep changes in working dir).'],
  ['Undo', 'git reset --soft HEAD~1', 'Undo last commit, keep changes staged.'],
  ['Undo', 'git reset --mixed HEAD~1', 'Undo last commit, keep changes unstaged (default).'],
  ['Undo', 'git reset --hard <ref>', 'Move branch and DISCARD all changes. Dangerous.'],
  ['Undo', 'git revert <hash>', 'Create a new commit that undoes a previous one — safe on shared branches.'],
  ['Undo', 'git reflog', 'History of where HEAD has been — recover lost commits.'],
  ['Undo', 'git clean -fd', 'Delete untracked files and folders (-n for dry run first!).'],
  ['Stash', 'git stash [push -m "msg"] [-u]', 'Shelve uncommitted changes (-u includes untracked).'],
  ['Stash', 'git stash list | pop | apply | drop', 'List, re-apply & remove, re-apply & keep, delete a stash.'],
  ['Inspect', 'git log --oneline --graph --all', 'Compact visual history of all branches.'],
  ['Inspect', 'git log -p <file> | git log --author=Ankit', 'History with diffs for a file | filter by author.'],
  ['Inspect', 'git log -S "text"', '"Pickaxe": find commits that added/removed a string.'],
  ['Inspect', 'git show <hash>', 'Show one commit’s metadata and diff.'],
  ['Inspect', 'git blame <file>', 'Who last changed each line, and in which commit.'],
  ['Inspect', 'git bisect start / good / bad / reset', 'Binary-search history to find the commit that introduced a bug.'],
  ['Inspect', 'git shortlog -sn', 'Commit counts per author.'],
  ['Tags', 'git tag v1.2.0 | git tag -a v1.2.0 -m "msg"', 'Lightweight | annotated tag (for releases).'],
  ['Advanced', 'git worktree add ../hotfix main', 'Check out another branch in a second folder simultaneously.'],
  ['Advanced', 'git submodule update --init', 'Work with repositories nested inside a repository.'],
  ['Advanced', 'git cat-file -p <hash>', 'Peek inside Git objects (commit, tree, blob).'],
  ['Advanced', 'git gc | git count-objects -vH', 'Garbage-collect & pack objects | repository size.'],
  ['GitHub', 'Fork → clone → branch → PR', 'Open-source contribution flow; keep fork synced with an "upstream" remote.'],
  ['GitHub', 'gh pr create | gh pr checkout 42 | gh pr merge --squash', 'GitHub CLI for pull requests from the terminal.'],
  ['GitHub', 'Branch protection / rulesets', 'Require PR reviews, passing status checks, no force-push on main.'],
  ['GitHub', 'CODEOWNERS', 'File mapping paths → owners who are auto-requested for review.'],
  ['GitHub', 'Issues, Projects, Discussions, Wiki', 'Planning and documentation features around the repo.'],
  ['GitHub', 'Dependabot / secret scanning / code scanning', 'Automated dependency PRs and security alerts.'],
  ['GitHub', 'GitHub Packages / GHCR', 'Host Maven artifacts and Docker images next to the code.'],
  ['Actions', 'on: push | pull_request | schedule | workflow_dispatch | release', 'Events that trigger a workflow.'],
  ['Actions', 'jobs.<id>.runs-on', 'Runner OS: ubuntu-latest, windows-latest, macos-latest or self-hosted.'],
  ['Actions', 'jobs.<id>.needs', 'Order jobs (otherwise they run in parallel).'],
  ['Actions', 'strategy.matrix', 'Run the same job across versions/OSes in parallel.'],
  ['Actions', 'uses: actions/checkout@v4', 'Reuse an action from the marketplace (pin versions/SHAs).'],
  ['Actions', 'with: { cache: maven } / actions/cache', 'Cache dependencies between runs → faster builds.'],
  ['Actions', 'secrets.* / vars.* / env', 'Encrypted secrets, plain configuration variables, environment variables.'],
  ['Actions', 'environment: production', 'Deployment environments with protection rules & required reviewers.'],
  ['Actions', 'actions/upload-artifact / download-artifact', 'Share build outputs (jar, reports) between jobs.'],
  ['Actions', 'if: github.ref == \'refs/heads/main\'', 'Conditional jobs/steps using expressions & contexts.'],
  ['Actions', 'concurrency: group / cancel-in-progress', 'Avoid overlapping deploys; cancel outdated runs.'],
  ['Actions', 'permissions: + OIDC (id-token: write)', 'Least-privilege GITHUB_TOKEN; keyless cloud auth.'],
  ['Actions', 'workflow_call (reusable workflows)', 'Share a pipeline across many repositories.'],
]
export function GitCommands() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('All')
  const cats = ['All', ...new Set(CMDS.map((c) => c[0]))]
  const rows = CMDS.filter((c) => (cat === 'All' || c[0] === cat) && (c[1] + c[2]).toLowerCase().includes(q.toLowerCase()))
  return (
    <Viz title="Git, GitHub & Actions command reference" desc={`${CMDS.length} commands and features with what they do. Filter by category or search.`}>
      <div className="controls" style={{ marginTop: 0 }}>
        <input className="input" placeholder="search… (e.g. undo, stash, matrix)" value={q} onChange={(e) => setQ(e.target.value)} />
        {cats.map((c) => <button key={c} className={'btn small' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <table className="ref"><thead><tr><th>Category</th><th>Command / feature</th><th>What it does</th></tr></thead>
          <tbody>{rows.map((c) => <tr key={c[1]}><td><span className="pill">{c[0]}</span></td><td><code>{c[1]}</code></td><td>{c[2]}</td></tr>)}</tbody></table>
      </div>
    </Viz>
  )
}
