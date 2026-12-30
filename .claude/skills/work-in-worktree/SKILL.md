---
name: work-in-worktree
description: Creates, sets up and cleans up the git worktree that every task in this repository needs. Use before the first file change of any task, when a port is taken by another worktree, and when a task's branch has merged.
---

# Work in a worktree

One task gets one worktree and one branch. The main checkout stays free for Bruno and for other
agents.

## Check where you are

```bash
git rev-parse --path-format=absolute --git-dir --git-common-dir
```

Two different paths mean you are in a linked worktree. If it was made for this task, go to Set up.
If it belongs to another task, or the two paths are equal, create a new one.

## Create

Name the branch `<type>/<short-name>`, with a Conventional Commits type or `content`:
`fix/tag-counts`, `content/new-post`.

**Claude Code:** call `EnterWorktree` with `name: <short-name>`. Then rename the branch with
`git branch -m <type>/<short-name>` and go to Set up.

**Codex and other harnesses:** run the script from anywhere in the repository.

```bash
.agents/skills/work-in-worktree/scripts/create.sh fix/tag-counts
```

It fetches `origin`, creates the branch from `origin/master`, and installs the dependencies. The last
line it prints is the path of the worktree. Run every later command, and edit every file, under that
path. If your harness keeps its own working directory, pass the path with each command.

The worktree goes to `../.worktrees/<repo>/`, beside the main checkout. Inside the repository,
Tailwind and the test tools could scan it.

If the sandbox blocks the script, ask for permission to run it. Do not fall back to the main checkout.

## Set up

The script does this step. After `EnterWorktree`, run it yourself:

```bash
mise install
pnpm install --frozen-lockfile
```

## Share the machine

Worktrees share ports and the git stash.

- **Dev server:** `pnpm dev --port <port>`. Pick a free port above 4321. Astro can keep the server
  running in the background, so stop it with `pnpm exec astro dev stop` in the same worktree.
- **Built site:** `PORT=<port> .claude/skills/verify-blog/scripts/launch.sh`. See `verify-blog`.
- **`pnpm test:e2e`:** port 4321 only. Check it with `lsof -nP -iTCP:4321 -sTCP:LISTEN`. If it is
  taken, wait.
- **Stash:** make a temporary commit instead. `git stash pop` can take another agent's work.

## Clean up

Stop the servers you started. Keep the worktree while its pull request is open, because review fixes
happen there. After the merge, or when Bruno asks, run this from the main checkout:

```bash
git worktree remove <path>
```

Git refuses when the worktree has uncommitted changes. Report them, and use `--force` only when Bruno
agrees. In Claude Code, use `ExitWorktree` for a worktree that `EnterWorktree` created.
