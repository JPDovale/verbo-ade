# Verbo ADE

> _In the beginning was the Word_ — and it is through words that the agents work.

**Verbo ADE is an Agentic Development Environment**: a desktop app for everyday software engineering where AI agents are at the center of the work, not a sidebar in an editor. You describe what you want; your agents plan it, write the code in isolated copies of your repository, run the app, check it in a real browser and open the pull request, while you follow along, steer and review.

> **Alpha.** Verbo ADE is young and changes fast. Expect rough edges, and expect updates often: the app updates itself.

## Why Verbo

- **Your agents, your rules.** Each agent is a folder of plain files: a prompt, a model, the tools it may use, its memories and its evals. Keep personal agents for yourself, or version a team's agents inside the project, next to the code they work on.
- **Agents that delegate.** Talk to one agent and let it call others: subagents open side by side, and the conversation tree shows who called whom. Rooms describe how a group of agents works together.
- **Work that never collides.** Every task runs in its own git worktree, on its own branch. Sandboxes start the app from any of them, with their own ports and containers, so many agents can build and test in parallel without stepping on each other or on you.
- **A real browser for agents.** A built-in browser lets you browse your app inside Verbo, and lets agents drive it to verify their own work: click, type, read the console and the network, take screenshots.
- **Always on.** A local server starts with your computer and keeps agents working with the window closed. Turns interrupted by a reboot or a crash pick up where they stopped.
- **Automations.** Schedule an agent with cron, or put one on the pull request queue to review every PR that opens. Triggers live in the repository, and each person decides which ones run on their machine.
- **Bring your own subscription.** Agents run on Claude Code and Codex, with the accounts you already have. Token usage is tracked per account, agent, model and project.
- **Talk instead of typing.** Dictate messages with a speech model that runs entirely on your machine: no audio leaves it.
- **Plain files, no lock-in.** Agents, rooms, chats and settings are YAML, Markdown and JSON on your disk. Read them, edit them, put them under git. Secrets stay in a separate, private folder.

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
