# Verbo ADE

> _In the beginning was the Word_ — and it is through words that the agents work.

**Verbo ADE is an Agentic Development Environment built to run agent task flows end to end, fully isolated, from a definition that lives in your repository.**

Every agentic tool today gives an agent a git worktree. Verbo starts there and goes all the way: the agent that writes the code also brings the application up from its own copy, with its own ports, its own containers and its own data, runs the tests, checks the result in a real browser, and has its work verified by checks it cannot skip. Many of these flows run side by side on the same machine without ever touching each other, or you.

> **Alpha.** Verbo ADE is young and changes fast. Expect rough edges, and expect frequent updates: the app updates itself.

## Isolated execution, end to end

An agent working on a task does not just edit files in a separate folder. It owns a complete, running environment:

- **Its own worktree and branch,** created from the project's base branch.
- **Its own sandbox, derived by the agent itself.** The agent starts the application from its worktree, the way the project's recipe says, and gets the app back only once every service answers its health check.
- **Nothing shared by accident.** Each sandbox gets its own ports, rewritten wherever they appear (`.env` files, environment, compose files), its own `docker compose` project, its own containers and its own database (`app_${SANDBOX_ID}`). Provider and git credentials are stripped from the application's environment.
- **Parallel by design, within limits.** A per-project limit and queue decide how many sandboxes run at once on a machine, a shared queue keeps heavy test runs from piling up, and sandboxes nobody uses are cleaned up on their own.
- **Verified in a real browser.** A built-in browser lets agents drive the running app: click, type, read the console and the network, take screenshots.

The recipe is a file in the project:

```yaml
# .verbo/sandbox.yaml
setup:
  - pnpm install
seed:
  - pnpm --filter api db:reset
run: pnpm dev
ports:
  - env: PORT
    open: true
    default: 3333
  - env: API_PORT
    health: /health
env:
  DATABASE_URL: postgres://localhost:5432/app_${SANDBOX_ID}
copy:
  - .env
compose:
  - apps/api/docker-compose.yml
```

## Flows versioned with the project, shared with the team

The way a project's work gets done lives in the project, under git, next to the code:

```
your-project/
  .verbo/
    verbo.yaml        the base branch
    sandbox.yaml      how the application runs in isolation
    agents/<name>/    each agent: its prompt, model, tools and evals
    rooms/<name>/     how a group of agents works together
    triggers/         when agents run on their own
```

Everyone on the team runs the same agents, with the same prompts and the same step-by-step flow, reviewed and improved through pull requests like any other code. Nobody has to hop between platforms or keep their own copy of "the prompt that works": open the project and the validated flow is already there. What is personal (accounts, which automations run on your machine) stays out of the repository.

## Deterministic evals the agent cannot skip

Each agent declares its evals: scripts, versioned with the agent, that decide when its work is done. They are run by the platform, not by the agent:

- When the agent finishes, **every eval runs**, in order, and the result goes into the conversation.
- If any of them fails, the agent gets the failing output back and **works again**, for a set number of rounds.
- A delegated task **only counts as successful when the evals pass.** The agent knows the evals exist, but cannot decide to skip them or declare victory without them.
- Items that only a person may decide (a change to the quality rules, for example) wait for that person's explicit approval on the branch.

## Automation

- **Agents that delegate.** Talk to one agent and let it hand tasks to others. Each delegated task gets its own worktree, brings up its own sandbox when it needs the app running, and goes through its own evals; the conversation tree shows who called whom.
- **Triggers.** Run an agent on a cron schedule, or put it on the pull request queue to review each PR as it opens. Every run starts in a fresh worktree from the base branch, with a clean context.
- **Always on.** A local server starts with your computer and keeps flows running with the window closed. Turns interrupted by a reboot or a crash resume where they stopped.

## Also in the box

- **Claude Code and Codex,** with the accounts you already have. Token usage per account, agent, model and project.
- **Voice dictation** with a speech model that runs entirely on your machine.
- **Plain files, no lock-in.** Agents, rooms, chats and settings are YAML, Markdown and JSON on disk. Secrets stay in a separate, private folder.

## Install

Download the latest version from [Releases](https://github.com/JPDovale/verbo-ade/releases/latest).

- **Linux:** `verbo-ade-x86_64.AppImage`. Make it executable and run it, or integrate it with a tool such as [Gear Lever](https://flathub.org/apps/it.mijorus.gearlever). It needs FUSE 2 (`libfuse2`, or `libfuse2t64` on Ubuntu 24.04 and later).
- **Windows:** the `-setup.exe` installer, when the release has one (experimental).

The app checks for new versions on its own, downloads them in the background and installs them when you restart it. The local server is updated with it.

To use the agents you need a Claude Code or Codex account, connected from the app's settings.

## Development

Verbo ADE is built with Electron, React and TypeScript. How the code is organized, the quality gates it holds itself to and how to run it from source are described in [docs/desenvolvimento.md](docs/desenvolvimento.md) (in Portuguese, like the rest of the docs).

## License

Verbo ADE is source-available under the [Verbo ADE License](LICENSE):

- **You may** use it for any purpose, including at work and inside a company, and modify it or keep a private fork for your own organization.
- **If you distribute a modified version,** it must be free of charge, with its full source code public, under this same license, clearly marked as a modification of Verbo ADE. Anything you distribute, and every contribution you send, may be merged back into the original project.
- **You may not** sell Verbo ADE or a modified version, charge for access to it (as a service included), or present it as your own work, even from a private fork.

The author keeps every right in the project, including selling it and licensing it under other terms. Because it forbids commercial use of modified versions, this is not an "open source" license in the OSI sense. The text in [LICENSE](LICENSE) is what applies.
