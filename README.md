# Orion

Orion is a local-first desktop coding harness with project chats, general chats, a file editor, terminal, Git tools, context tracking, and support for OpenAI, Anthropic, DeepSeek, Ollama, and OpenRouter endpoints.

## Run Orion as a desktop app

Requirements: Node.js 20 or newer.

```sh
npm install
npm run desktop:dev
```

This opens Orion in its own Electron application window. On first launch, choose a project folder in the native folder picker. To create the Windows installer, run `npm run desktop:build`; it is written to `release/Orion-Setup-0.1.0.exe`.

The browser development workbench remains available with `npm run dev` at `http://127.0.0.1:5173`.

## Chats and projects

Use **New chat** for a general conversation without local project access. Add folders under **Projects** to keep multiple workspaces available; selecting one starts a project chat with tools scoped to that folder. Saved chats appear in the sidebar and retain their project association.

Project work shows a live activity log as Orion checks context, inspects files, and uses tools. The log collapses after Orion finishes and can be expanded for review; changed files are summarized below the response. Shell commands pause for an **Allow once** or **Deny** decision by default. Choose **Settings > Privacy > Full access** only when you want commands to run without individual prompts; terminal commands follow the same setting. Removing a project deletes its saved chats from Orion while keeping the project files on disk. Orion can run with no registered projects.

You can drag files into Orion to add local **path references** to a prompt. Orion never uploads their contents. In agentic project chats, local workspace safety still applies, so only files inside the attached project can be read or changed by tools.

## Models and context

Open **Settings > Models** to select a provider and configure its endpoint, model ID, API key, and context window. OpenRouter is the currently tested provider. OpenAI, Anthropic, DeepSeek, and Ollama integrations are available as beta and may need provider-specific troubleshooting. Orion estimates the model context size when the context window is left blank. The Details panel shows estimated token use and automatically summarizes older conversation turns when a chat approaches 82 percent of its context window. Automatic compaction sends a summarization request to the configured model.

Assistant and agent replies render Markdown, including headings, links, lists, task lists, tables, block quotes, and inline formatting. Fenced code blocks include syntax highlighting and a copy button. Raw HTML embedded in model Markdown is not rendered.

## Markdown and coding workflow

Use fenced code blocks with a language identifier such as `typescript` for readable, highlighted source code. GFM tables, task lists, strikethrough, and autolinks are supported in chat. Code is displayed in a horizontally scrollable block with a one-click copy control. Assistant messages can also contain engineering documents with structured headings, checklists, references, and tables.

Provider settings, chats, and workspaces are stored under `~/.orion-coding-harness/`.

## Git

Project chats detect the repository and current branch. Git tools include repository initialization, changed-file status, stage all, commit, diff, branch switching/creation, pull, and push. Pull and push require a configured remote.

## Appearance and SOUL.md

Choose the light, dark, or system theme in **Settings > Appearance**. Orion creates `~/.orion-coding-harness/SOUL.md` on first launch. Edit it in **Settings > SOUL.md**, disable it to exclude it from prompts, or delete it. It is a plain Markdown file for durable preferences; do not put secrets in it.

## Workspace and safety

File tools are restricted to the project attached to the current chat. General chats have no local file or shell tools. Shell commands run in the selected project with your OS user's permissions. API keys remain in local settings and are sent to the provider endpoint you configure. The local service binds to loopback and is intended for a single user on the same device.
