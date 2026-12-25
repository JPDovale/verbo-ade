# What's new

What changed in each version of Verbo ADE, newest first. It is the same text as the **What's new** page, in the app's Settings, and as the notes of each release on GitHub.

## 0.0.11 — 2026-12-25

### New

- **New models show up on their own.** The model picker no longer has a fixed list: it shows the models Claude Code and Codex offer to your connected account, and their default. Codex now offers GPT-6.3 Astra, and Claude Code offers Opus 5.6 and Sonnet 5.6. The list is asked again every hour and when you connect an account; until the first answer (or with no account), the app shows the models it already knows.
- **Agents can run tests on chosen paths.** The `run_tests` tool takes an optional list of files, folders or globs, so an agent can run the tests, the lint and the formatting check over only what it changed. The other suites say they did not run. Braces (`{a,b}`) are not expanded: pass one path per alternative.

### Improvements

- **Claude Code and Codex updated.** The app now comes with Claude Code 2.1.358 and Codex 0.180.0.

### Fixes

- **Archiving or deleting a chat changes the sidebar at once.** **Archive**, **Unarchive** and **Delete** in a chat's menu now change the sidebar in the same frame the menu closes, instead of waiting for the server; deleting removes the whole task (the chat and its delegated chats). If the server refuses, only those chats come back as they were.

## 0.0.10 — 2026-12-19

### New

- **Choose the speech model, with Whisper.** **Settings → Transcription** now offers Whisper large-v3-turbo next to Parakeet. Each model has its own card with its size and state, and its own **Download** and remove buttons. The model you pick is used for live dictation and for transcribing again, and it stays picked after a restart; if you never picked one, dictation keeps using Parakeet. Whisper always listens in Portuguese, so if you dictate in another language, keep Parakeet. A recording already under way finishes with the model it started with.
- **Tune dictation.** A new **Dictation** section in **Settings → Transcription** sets how often the audio goes to the model (0.5 to 5 s), how many CPU threads the model uses, and whether the microphone removes noise. The changes apply from the next dictation, with no restart. The defaults are now 1 s chunks (before, 2 s), noise suppression on, and half the cores up to 8 threads (before, up to 4).
- **GPU usage in the status bar.** On a machine with an NVIDIA GPU, its frame in the status bar shows `GPU` and `VRAM`, refreshed with the CPU and RAM. Hover over it for each GPU's name and use, and its memory. Each remote machine shows its own GPU; a machine without one looks as before.
- **Plan usage on the left of the status bar.** The plan usage of each Claude and Codex account moves to the bottom-left corner of the status bar. Its details open above the button, from its left edge. The machine frames stay on the right.

### Improvements

- **Sign in to Codex on a remote machine by code.** On a remote machine running the full app, signing in to Codex now shows a link and a one-time code to enter in any browser, instead of opening a page that comes back to that machine's `localhost`. A remote whose server is still on an older version cannot sign in until it restarts on this one.
- **A Codex chat in auto reads as auto.** A Codex chat set to auto now shows as **auto** everywhere in the app, not as **edits**. A Claude Code subagent recruited from such a chat also runs in auto.

### Fixes

- **A remote whose version download failed stays in use.** When the new version cannot be downloaded or checked, the remote machine keeps getting work on the version it has. **Settings → Machines** still shows the failure, with **Try again**. A failed install still holds the machine.
- **Failing machine details are no longer asked for every 2 seconds.** After 3 failed reads in a row, the status bar stops asking a remote machine for that detail. It asks again when the connection comes back, when the detail changes, and once every 5 minutes.
- **Triggers turn on and off against an older remote server.** The switch and **Turn off for you** work again on a remote machine whose server is from the previous version. On that machine, turning a trigger off turns it off for you on every machine.
- **A model download that cannot write to disk ends with an error.** When the model folder refuses the write (no permission, a full disk), the download ends as failed with the system's message and **Try again**, instead of staying at "Downloading: 0 MB".

## 0.0.9 — 2026-12-18

### New

- **Agents run commands in the background.** An agent can start a long shell command (a dev server, a watcher, a long build), keep working, read the new output later and stop it. Each command shows up in the conversation in a block with the command, the machine, the chat and its state, with **Stop** while it runs. Archiving a task or deleting a chat stops its commands, the ones its subagents started included. A new **Background commands** limit in **Settings → Machine** (1 to 32) caps how many the agents leave running together on each machine.
- **A delegated agent can ask you for approval.** In a project agent's window, turn on **Ask for approval also as a delegated task** (under **Approval from the person**), and its delegated tasks can ask you to approve what a check says only a person can decide. The request reaches you in the agent's chat, and only you approve. It starts off; Polaris comes with it on.
- **The status bar has room, and each machine carries its own queues.** The items of the status bar share one height and spacing. The test queue, the command queue and the project's sandboxes leave the corner of the bar and go into the details of the machine in focus, and each machine's frame shows its command queue next to the tests and sandboxes.

### Improvements

- **Dictated text shows up early and in order.** While you speak, the text already heard appears in the message box sooner and always in the order you said it. Only the heard text is dimmed, not the whole box, and a message whose sending fails is no longer lost when you started dictating meanwhile.
- **Each delegated task gets its own working copy.** A task you delegate from your chat gets its own copy and branch, out of the project's base, even when your chat works in a copy of its own. The agents inside a task still share the task's copy.

### Fixes

- **Machine accounts and limits no longer vanish.** A slow login check no longer marks an account as signed out, and a read that fails or is late keeps the last accounts and limits until the next one that works. A limit that could not be read shows as unknown (`1/–`), apart from "no limit", and the version sync never shows an older step.
- **A steady status bar and machine labels.** A machine's label in the contexts strip keeps its width with or without a mark, the machine frames no longer freeze while a remote machine downloads its version, and switching machines in a narrow window keeps the bar as it was.

## 0.0.8 — 2026-12-17

### New

- **The remote server follows your app's version.** When a remote machine connects with a server of another version, newer or older, the app asks it to install yours. The server downloads that version's package from the release, checks its `.sha256`, installs it next to the current one (no root needed) and restarts once. That happens when no turn is running or waiting for you there; until then the machine stays in use. **Settings → Machines** shows how each machine's sync is going, with **Try again**. While a machine is checking, downloading or installing, or when its sync failed, its windows give way to a notice with the state.
  - A server from 0.0.7 cannot do this yet: the first jump is by hand, with the `install.sh` of the new package. The list of machines shows the commands.
  - Each app syncs a machine once per session. If another app of another version changes it afterwards, the machine shows the conflict and only **Try again** asks again.
- **A frame per machine in the status bar.** Each machine has its own frame: the connection dot and the name, gauges for CPU, RAM and the fullest disk, the tests and sandboxes in use against their limits, and the mark of each connected account. Hover over it for the details: each disk with used and total space, the limits with how many are waiting, and the state of each account. Disks are read every 5 minutes, and each account's login is checked again every 5 minutes. When space runs out, the frames shrink step by step: first the names, then the limit maximums, then the disk. Only after that do the machines out of focus fold into one item.
- **Marks on the tabs of every machine.** The tabs of a machine out of focus now show the same marks as the one in focus (an approval, a question, a finished chat you have not seen), and the machine's label shows the most urgent one. They arrive live, without switching machines.
- **See what you dictate as you speak.** While you record, the text already transcribed shows up in the message box where the cursor was, in a lighter tone, and is replaced by the final text when you stop. A new button cancels the dictation: it removes the partial text and keeps the recording as interrupted, so you can recover it in **Settings → Transcription**.
- **Sign in to Codex on a remote server.** On a machine running only the Verbo server, signing in to a Codex account shows a link and a one-time code to enter in any browser, instead of a page that would come back to `localhost`.

### Improvements

- **Triggers are turned on per person and per machine.** A trigger fires on a machine only when it is on for you and also on that machine. **Automations** now tells apart turning it off on this machine and turning it off for you on every machine, and turning it on here also turns it on for you. A machine that never decided starts off, so it does not suddenly fire schedules it missed.

### Fixes

- **Switching machines keeps the layout steady.** The tabs keep their width whether the machine is in focus or not, so switching only moves the highlight. While the other machine's data are on their way, the sidebar, the windows and the status bar show a sketch of the same size instead of the last machine's content, and the windows that come back no longer slide in.

## 0.0.7 — 2026-12-16

### New

- **Remote machines.** In **Settings → Machines**, add another Linux machine by its address: the app tests it, shows its host key for you to confirm and connects over `ssh` to the Verbo server running there, so nothing on that machine listens on the network. The contexts strip groups the workspaces of each machine, with a divider between them, and the status bar shows the CPU and RAM of every machine. The windows work on one machine at a time, the one of the chosen context; dictation and appearance always stay on this computer.
  - On a remote machine, a project folder is picked in the app's own folder picker, which lists the folders there.
  - With only this machine, the app looks as before.
  - Not on remote machines yet: the built-in browser and the `localhost` of their sandboxes, and the signals (approval, question, unread) of the machines out of focus.
- **A server without interface.** Each release now carries `verbo-ade-server-<version>-linux-x64.tar.gz`, with its `.sha256`: the Verbo server alone, without the interface or the speech model, and an `install.sh` that sets it up as a user systemd service. It is what a remote machine runs. It does not update itself yet: the list of machines says when its version differs from yours.
- **Tasks in GitHub issues, written by agents.** Agents can create, edit, comment on and close the issues of the project's repository, in the format of its issue forms and with its labels (type, priority, area and the agents' queue). The orchestrator files what is out of scope as a new issue, after checking it is not there already.
  - Only you mark an issue as ready for the agents, and these tools never touch a pull request.

### Improvements

- **Dictation is ready almost as soon as you stop.** Your speech is transcribed piece by piece while you record, so stopping only waits for the last piece: about 0.6 to 2.2 s, whether you spoke for 10 seconds or 5 minutes (5 minutes took up to 33 s before). The speech model loads as recording starts and stays in memory while you record. The text comes out the same as before.
- **Working agents have livelier eyes.** A working agent's avatar has the same oval eyes as an asking one: it reads in short steps, pauses with its head tilted, perks up when it finds something and squints as it focuses. Each agent has its own rhythm. With reduced motion, the eyes stay still.

### Fixes

- **Updating restarts the server only once.** After an update, the app opens on the first try: a project's sandbox no longer takes over the app's own server, the app waits for the old server to actually leave instead of a fixed delay, and calls in flight are no longer dropped. While the server restarts, the lists of the home screen keep loading and read again when it is back, instead of showing an error.
  - A server that refuses the connection, or does not come back within about 45 s, shows its error instead of loading forever.

## 0.0.6 — 2026-12-12

### New

- **Focus mode.** In **Settings → Appearance**, focus mode shows one window at a time: opening a chat, an agent, a subagent, a sandbox or the browser adds a tab to it instead of splitting the screen. Its tab strip lists the tabs of every window, so that is where you switch. Turning it off brings back your columns, widths and maximized window as they were. It is remembered on this device and starts off.
  - Drafts and scroll position of each chat are kept when you switch tabs.
  - Dividers, dragging and maximizing are off while it is on.
- **Livelier agent eyes.** The eyes of a working agent's avatar fix on a point, pause and come back with quick glances, squint a little as they focus and blink now and then; an agent asking you something looks around with curiosity. Each agent has its own rhythm, so several agents never move in sync. With reduced motion, the eyes stay still as before.

### Improvements

- **Opening and closing windows is lighter.** The windows already open no longer redraw their whole conversation when another one opens or closes. Opening a sixth window went from about 196 ms to about 105 ms in our measurements, and closing one from about 62 ms to about 45 ms.
- **Steady numbers in the status bar.** CPU, RAM, limits, queues and sandbox counts keep the same width whatever their value, so the status bar and the panels no longer shift every time a reading changes.

### Fixes

- **A chat opens at the end and stays there.** Opening, switching or reopening a chat lands on the latest message even while images and older messages are still loading. Only your own scrolling (wheel, touch, keys or the scrollbar) moves it away from the end.
- **Archived conversations stay archived.** An archived conversation no longer starts or resumes a turn by any path: the composer, an agent delegating or continuing it, a subagent, a trigger or the server restarting. Its composer is disabled and offers an **Unarchive** button; agents are told to start a new conversation instead.
  - After unarchiving, a turn that was left pending resumes the next time the server starts.

## 0.0.5 — 2026-12-11

### New

- **Machine limits in the status bar.** The status bar shows how many test runs, live sandboxes and queued commands are in use against the limits set in **Settings → Machine**, adding up every project. Hover over it for the details.
- **A live waveform while dictating.** Recording in the composer shows a waveform that follows your voice and a button to finish. With reduced motion, the waveform stays still.

### Improvements

- **Long conversations open much faster.** A long chat mounts its latest messages first and reveals older ones as you scroll up. Switching to a long chat went from about 1.7 s to under 0.2 s in our measurements.
  - Find in page (Ctrl+F), Home and dragging the scrollbar to the top only reach the messages already revealed.
  - Opening a chat no longer reloads the harnesses, and the agent and room lists are read once instead of once per window.
- **Sidebar trees start folded.** The trees of agents and subagents start collapsed and remember what you expanded while the app is open. With a tree folded and one of its agents open, the orchestrator's line stays highlighted.
- **Cards that fit.** Cards and lines in the bottom panel no longer scroll sideways: long names are cut, and sandbox ports wrap onto a line below the name.

### Fixes

- **The GitHub quota no longer runs out.** Pull request badges were read one branch at a time, every 30 seconds, and drained the GraphQL quota in minutes.
  - Badges are now read in one batched query per repository, and only when something may have changed. The trigger queue checks every 5 minutes, and waiting for checks spaces out its polls.
  - Every `gh` call goes through a budget per account: the app spends at most 40% of each hourly window, background reads stop with 30% left, and nothing runs below 10%. A refused call says when the quota comes back.
  - Changes made outside the app take a few minutes to show up on the badge.
- **Unread only from the orchestrator.** A tab is marked unread only when its orchestrator finishes. A delegated agent or a subagent finishing its turn no longer marks anything, even when you wrote to it directly.
- An answered question stays inside its card, and long questions and answers wrap instead of overflowing.
- A confirmation request no longer scrolls the chat back to the top.
- Dropdown menus (the composer pickers and every other one) open above everything, anchored to their button, instead of being clipped by the window around them.

## 0.0.4 — 2026-12-10

### New

- **Contexts as tabs.** The context picker became a strip of tabs in the title bar: **Personal** stays pinned first, and each open project gets its own tab. The **+** at the end of the strip opens a new context.
- **One desk of windows per context.** Each context keeps its own windows (chats, browser, automations) and their layout, which comes back when you reopen the app, even if a project fails to load for a moment. Text and images not yet sent are still there when you switch tabs.
- **Browser and automations split by context.** The tabs of the built-in browser and the automations page show only what belongs to the current context, including the folders that are part of it. Browser tabs of a deleted chat move to **Personal**, where you can close them.
- **Notices without interruptions.** When a chat in another context needs you, that context's tab gets a badge, and no window opens by itself.
- **Machine limits.** In **Settings → Machine**, you set how many test runs, how many live sandboxes and how many heavy commands can run at the same time, adding up every project. That way two open contexts do not fight over CPU and memory.
  - Each job runs when it fits both the project's limit and the machine's. Slots go first come, first served across all projects.
  - A waiting job shows why: the project's queue or the machine's.
  - The limits live in `machine.yaml` in the private folder, which is not versioned. A change made by hand in the file applies on the next queue decision, without restarting the server.
  - With no limit set, everything works as before.
- **Verbo ADE's own agent flow.** The repository now has its own `.verbo`: a room that takes a task from request to pull request, with Orchestrator, Triage, Specifier, Implementer, Reviewer and Design Reviewer, plus the project's evals and quality batteries.

### Improvements

- **Web mode of the interface** (`pnpm dev:web`), for those who develop Verbo. The app's interface runs in a regular browser, connected to an isolated server. It is how the Design Reviewer checks screens with Verbo's browser.
  - It only listens on `127.0.0.1` and requires a per-run token and the page's own origin and host.
  - It is not part of the installed app.
- **Development app isolated in a sandbox.** With `VERBO_USER_DATA`, `VERBO_CONFIG_DIR` and `RENDERER_PORT`, `pnpm dev` uses its own folders, socket and port. That way it does not talk to the installed Verbo that runs the agents.

### Fixes

- In development, an `APPIMAGE` inherited from the terminal no longer starts the installed version's server instead of the copy's server.

## 0.0.3 — 2026-12-09

### New

- **What's new** page in Settings: what changed in each version, with the installed one marked.

### Fixes

- An update that changes the system service arrives on its own: on startup, the server rewrites the service with the new version's definition, without reinstalling anything.
- Stopping the server no longer kills it halfway through shutdown: the system waits for it to exit before unmounting the AppImage.
- On startup, the server unmounts the AppImage mounts that earlier restarts left dead in `/tmp`.

## 0.0.2 — 2026-12-09

### Fixes

- Agents run in the installed app: Claude Code and Codex were called from inside the package and did not start.
- Opening the app no longer restarts the server needlessly: the server version is compared by the content of the code.
- After an update, the server comes back through the system service, without a second loose server competing with it.
- Integrated by Gear Lever, the app shows up only once in the menu.

## 0.0.1 — 2026-12-09

First alpha version.

### New

- Agent flows versioned in the project (`.verbo`) and shared with the team.
- Isolated execution: each task in its own worktree, with sandboxes that do not mix on the same machine.
- Deterministic evals that the agent cannot skip.
- Automations with scheduled triggers.
- A self-updating AppImage for Linux, with the server along with it.
