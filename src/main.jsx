import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowDownToLine, ArrowUp, BrainCircuit, Check, ChevronDown, ChevronRight, Circle, CircleDot, Code2, Copy, File, FileCode2, Folder, FolderOpen, GitBranch, GitCommitHorizontal, GitPullRequest, Globe, History, LoaderCircle, MessageSquare, MoreHorizontal, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Plus, Search, Settings, Shield, Sparkles, Terminal, Trash2, X, Save, Eye, EyeOff, Sun, Moon, Monitor, RefreshCw, Upload, Download, Files, AlertCircle } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import './style.css';

const api = async (url, opts = {}) => {
  const base = window.orionDesktop ? 'http://127.0.0.1:4177/api' : '/api';
  const response = await fetch(base + url, { headers: { 'content-type': 'application/json' }, ...opts });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Request failed');
  return data;
};
const providers = {
  OpenAI: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1' },
  Anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-20250514' },
  DeepSeek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  Ollama: { baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5-coder:7b' },
  OpenRouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-4' }
};
const estimate = messages => Math.ceil(messages.reduce((n, m) => n + String(m.content || '').length + 12, 0) / 4);
const contextFor = (settings) => Number(settings?.contextWindow) || (settings?.provider === 'Anthropic' ? 200000 : settings?.provider === 'DeepSeek' ? 65536 : settings?.provider === 'Ollama' ? 32768 : settings?.model?.includes('4.1') ? 1048576 : 128000);

function textFromNodes(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textFromNodes).join('');
  return textFromNodes(node?.props?.children);
}

function MarkdownCode({ children }) {
  const [copied, setCopied] = useState(false);
  const language = children?.props?.className?.match(/language-([\w-]+)/)?.[1] || 'code';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textFromNodes(children).replace(/\n$/, ''));
      setCopied(true); window.setTimeout(() => setCopied(false), 1400);
    } catch { setCopied(false); }
  };
  return <div className="md-code-block"><div className="md-code-head"><span>{language}</span><button type="button" onClick={copy} aria-label="Copy code">{copied ? <Check size={12}/> : <Copy size={12}/>} {copied ? 'Copied' : 'Copy'}</button></div><pre>{children}</pre></div>;
}
function MarkdownContent({ children }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]} components={{
    pre: MarkdownCode,
    a: ({node, ...props}) => <a {...props} target="_blank" rel="noreferrer noopener"/> ,
    table: ({node, ...props}) => <div className="md-table-wrap"><table {...props}/></div>
  }}>{children || ''}</ReactMarkdown>;
}

function App() {
  const [settings, setSettings] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);
  const [draftConversation, setDraftConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [mode, setMode] = useState('assistant');
  const [webSearch, setWebSearch] = useState(false);
  const [collapsedProjects, setCollapsedProjects] = useState({});
  const [configurations, setConfigurations] = useState([]);
  const [selectedConfiguration, setSelectedConfiguration] = useState('');
  const [configurationName, setConfigurationName] = useState('');
  const [tree, setTree] = useState([]);
  const [treePath, setTreePath] = useState('');
  const [file, setFile] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState('Models');
  const [rightOpen, setRightOpen] = useState(true);
  const [leftOpen, setLeftOpen] = useState(() => window.innerWidth > 820);
  const [sidebarTab, setSidebarTab] = useState('Chats');
  const [soul, setSoul] = useState('');
  const [soulExists, setSoulExists] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [git, setGit] = useState(null);
  const [gitBusy, setGitBusy] = useState(false);
  const [context, setContext] = useState(null);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [command, setCommand] = useState('');
  const [terminalOutput, setTerminalOutput] = useState('');
  const endRef = useRef(null);
  const inputRef = useRef(null);

  const currentConversation = conversations.find(c => c.id === conversationId) || draftConversation;
  const workspaceId = currentConversation?.workspaceId || null;
  const workspace = workspaces.find(w => w.id === workspaceId) || null;
  const activeWorkspace = workspaces.find(w => w.id === activeWorkspaceId) || workspaces[0] || null;
  const visibleMessages = messages.filter(m => m.role !== 'system');
  const contextLimit = contextFor(settings);
  const estimatedContext = context?.used || estimate(messages);
  const contextPercent = Math.min(100, Math.round(estimatedContext / contextLimit * 100));
  const filteredTree = useMemo(() => tree.filter(item => item.name.toLowerCase().includes(search.toLowerCase())), [tree, search]);
  const notify = text => { setToast(text); setTimeout(() => setToast(''), 2600); };
  const toggleProjectGroup = id => setCollapsedProjects(groups => ({ ...groups, [id]: !groups[id] }));
  const closeNavOnMobile = () => { if (window.innerWidth <= 820) setLeftOpen(false); };

  const refreshWorkspaces = async () => {
    const result = await api('/workspaces');
    setWorkspaces(result.workspaces); setActiveWorkspaceId(result.activeWorkspaceId);
  };
  const refreshConfigurations = async () => setConfigurations(await api('/configurations'));
  const refreshTree = async (pathValue = treePath, id = workspaceId) => {
    if (!id) { setTree([]); return; }
    try { setTree(await api(`/tree?workspaceId=${encodeURIComponent(id)}&path=${encodeURIComponent(pathValue || '.')}`)); }
    catch (error) { notify(error.message); }
  };
  const refreshGit = async (id = workspaceId) => {
    if (!id) { setGit(null); return; }
    try { setGit(await api(`/git?workspaceId=${encodeURIComponent(id)}`)); }
    catch { setGit({ isRepo: false }); }
  };

  useEffect(() => {
    (async () => {
      try {
        const [savedSettings, workspaceData, savedChats, soulData, savedConfigurations] = await Promise.all([api('/settings'), api('/workspaces'), api('/conversations'), api('/soul'), api('/configurations')]);
        setSettings(savedSettings); setWorkspaces(workspaceData.workspaces); setActiveWorkspaceId(workspaceData.activeWorkspaceId);
        setConversations(savedChats);
        setConfigurations(savedConfigurations);
        const chat = { id: crypto.randomUUID(), title: 'New chat', workspaceId: null, messages: [], mode: 'assistant', createdAt: Date.now(), updatedAt: Date.now() };
        setDraftConversation(chat); setConversationId(chat.id); setMessages([]); setMode('assistant');
        setSoul(soulData.content); setSoulExists(soulData.exists);
      } catch (error) { notify(error.message); }
    })();
  }, []);
  useEffect(() => { if (settings) document.documentElement.dataset.theme = settings.theme || 'system'; }, [settings?.theme]);
  useEffect(() => { if (workspaceId) { setTreePath(''); refreshTree('', workspaceId); refreshGit(workspaceId); } else { setTree([]); setGit(null); setFile(null); } }, [workspaceId]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [visibleMessages.length, busy]);

  async function newConversation(id = null) {
    const chat = { id: crypto.randomUUID(), title: 'New chat', workspaceId: id, messages: [], mode: id ? 'agentic' : 'assistant', createdAt: Date.now(), updatedAt: Date.now() };
    setDraftConversation(chat); setConversationId(chat.id); setMessages([]); setMode(chat.mode); setWebSearch(false); setContext(null); setFile(null); setDirty(false); setTreePath(''); setTerminalOutput('');
    closeNavOnMobile();
    if (id) { refreshTree('', id); refreshGit(id); } else { setTree([]); setGit(null); }
    return chat;
  }
  async function chooseConversation(chat) {
    if (dirty && !window.confirm('Discard unsaved file changes?')) return;
    setDraftConversation(null); setConversationId(chat.id); setMessages(chat.messages || []); setMode(chat.mode || (chat.workspaceId ? 'agentic' : 'assistant')); setWebSearch(false); setContext(null); setFile(null); setDirty(false); setTreePath('');
    closeNavOnMobile();
    if (chat.workspaceId) { refreshTree('', chat.workspaceId); refreshGit(chat.workspaceId); } else { setTree([]); setGit(null); }
  }
  async function saveConversation(conversation, updatedMessages, title, chatMode = mode) {
    if (!conversation) return;
    const updated = await api('/conversations', { method: 'POST', body: JSON.stringify({ ...conversation, mode: chatMode, title: title || conversation.title, messages: updatedMessages }) });
    setDraftConversation(null);
    setConversations(list => [updated, ...list.filter(c => c.id !== updated.id)].sort((a, b) => b.updatedAt - a.updatedAt));
  }
  async function deleteConversation(id, event) {
    event.stopPropagation(); await api(`/conversations/${id}`, { method: 'DELETE' });
    const remaining = conversations.filter(c => c.id !== id); setConversations(remaining);
    if (conversationId === id) {
      if (remaining.length) chooseConversation(remaining[0]); else await newConversation(null);
    }
  }
  async function addWorkspace() {
    const folder = window.orionDesktop ? await window.orionDesktop.selectWorkspace(activeWorkspace?.path) : window.prompt('Enter an existing project folder path:');
    if (!folder) return;
    try {
      const result = await api('/workspaces', { method: 'POST', body: JSON.stringify({ path: folder }) });
      setWorkspaces(result.workspaces); setActiveWorkspaceId(result.activeWorkspaceId);
      setSidebarTab('Chats'); await newConversation(result.workspace.id); notify(`Added ${result.workspace.name}`);
    } catch (error) { notify(error.message); }
  }
  async function selectWorkspace(id) {
    try {
      await api('/workspaces/active', { method: 'PATCH', body: JSON.stringify({ id }) });
      setActiveWorkspaceId(id); await newConversation(id);
    } catch (error) { notify(error.message); }
  }
  async function removeWorkspace(id) {
    try { const result = await api(`/workspaces/${id}`, { method: 'DELETE' }); setWorkspaces(result.workspaces); setActiveWorkspaceId(result.activeWorkspaceId); notify('Project removed from Orion'); }
    catch (error) { notify(error.message); }
  }
  async function changeWorkspace() { await addWorkspace(); }

  async function openFile(filePath) {
    try { const data = await api(`/file?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(filePath)}`); setFile(data); setDirty(false); }
    catch (error) { notify(error.message); }
  }
  async function saveFile() {
    if (!file || !workspaceId) return;
    await api('/file', { method: 'PUT', body: JSON.stringify({ workspaceId, path: file.path, content: file.content }) });
    setDirty(false); notify(`Saved ${file.path}`); refreshTree(); refreshGit();
  }
  async function saveSettings() {
    try { await api('/settings', { method: 'PATCH', body: JSON.stringify(settings) }); setShowSettings(false); notify('Settings saved'); }
    catch (error) { notify(error.message); }
  }
  async function saveConfiguration() {
    const name = configurationName.trim();
    if (!name) { notify('Enter a name for this configuration'); return; }
    try {
      const saved = await api('/configurations', { method: 'POST', body: JSON.stringify({ name, settings }) });
      const [nextSettings, nextConfigurations] = await Promise.all([api('/settings'), api('/configurations')]);
      setSettings(nextSettings); setConfigurations(nextConfigurations); setSelectedConfiguration(saved.id); setConfigurationName('');
      notify('Configuration saved and applied');
    } catch (error) { notify(error.message); }
  }
  async function applyConfiguration() {
    if (!selectedConfiguration) return;
    try {
      await api(`/configurations/${encodeURIComponent(selectedConfiguration)}/apply`, { method: 'POST' });
      const [nextSettings, nextConfigurations] = await Promise.all([api('/settings'), api('/configurations')]);
      setSettings(nextSettings); setConfigurations(nextConfigurations); notify('Configuration applied');
    } catch (error) { notify(error.message); }
  }
  async function deleteConfiguration() {
    if (!selectedConfiguration || !window.confirm('Delete this saved configuration?')) return;
    try {
      await api(`/configurations/${encodeURIComponent(selectedConfiguration)}`, { method: 'DELETE' });
      setSelectedConfiguration(''); await refreshConfigurations(); notify('Configuration deleted');
    } catch (error) { notify(error.message); }
  }
  async function chooseProvider(name) { setSettings({ ...settings, provider: name, baseUrl: providers[name].baseUrl, model: providers[name].model, contextWindow: 0 }); }
  async function saveSoul() { await api('/soul', { method: 'PUT', body: JSON.stringify({ content: soul }) }); setSoulExists(true); notify('SOUL.md saved'); }
  async function deleteSoul() { await api('/soul', { method: 'DELETE' }); setSoul(''); setSoulExists(false); notify('SOUL.md deleted'); }

  async function send() {
    if (!input.trim() || busy || !currentConversation) return;
    const userMessage = { role: 'user', content: input.trim() };
    const submitted = [...messages, userMessage];
    const title = currentConversation.title === 'New chat' ? userMessage.content.slice(0, 54) : currentConversation.title;
    setMessages(submitted); setInput(''); setBusy(true);
    let savedChat = currentConversation;
    try {
      savedChat = await api('/conversations', { method: 'POST', body: JSON.stringify({ ...currentConversation, title, mode, messages: submitted }) });
      setDraftConversation(null); setConversations(list => [savedChat, ...list.filter(c => c.id !== savedChat.id)]);
      const response = await api('/chat', { method: 'POST', body: JSON.stringify({ messages: submitted, workspaceId: mode === 'agentic' ? workspaceId : null, mode, webSearch: mode === 'assistant' && webSearch, toolsEnabled: mode === 'agentic' }) });
      const baseMessages = response.compactedMessages || submitted;
      const complete = [...baseMessages, { role: 'assistant', content: response.text, actions: response.actions || [] }];
      setMessages(complete); setContext(response.context); await saveConversation(savedChat, complete, title, mode);
      if (response.context?.compacted) notify('Conversation context compacted automatically');
    } catch (error) {
      const complete = [...submitted, { role: 'assistant', error: true, content: error.message }];
      setMessages(complete); await saveConversation(savedChat, complete, title, mode);
    } finally { setBusy(false); }
  }
  async function executeGit(action) {
    if (!workspaceId || gitBusy) return; setGitBusy(true);
    try {
      const body = { action, workspaceId };
      if (action === 'commit') { body.message = window.prompt('Commit message:'); if (!body.message) return; }
      if (action === 'checkout' || action === 'create-branch') { body.branch = window.prompt(action === 'checkout' ? 'Switch to branch:' : 'New branch name:'); if (!body.branch) return; }
      const result = await api('/git/action', { method: 'POST', body: JSON.stringify(body) });
      if (result.output) setTerminalOutput(value => `${value}\n${result.output}\n`);
      setGit(result.git); notify(`Git ${action} complete`);
    } catch (error) { notify(error.message); }
    finally { setGitBusy(false); }
  }
  async function runCommand(event) {
    event?.preventDefault(); if (!command.trim() || !workspaceId) return;
    const current = command; setCommand(''); setTerminalOutput(value => `${value}\n$ ${current}\n`);
    try { const result = await api('/command', { method: 'POST', body: JSON.stringify({ command: current, workspaceId }) }); setTerminalOutput(value => `${value}${result.output}\n[exit ${result.code}]\n`); }
    catch (error) { setTerminalOutput(value => `${value}${error.message}\n`); }
  }

  if (!settings) return <div className="loading"><div className="logo-mark">✳</div>Orion</div>;
  const isReady = settings.provider === 'Ollama' || Boolean(settings.apiKey);

  return <div className="app">
    <header className="topbar">
      <div className="brand"><div className="logo-mark">✳</div><span>Orion</span></div>
      <div className="mode-switch" role="tablist" aria-label="Chat mode"><button role="tab" aria-selected={mode==='assistant'} className={mode==='assistant'?'active':''} onClick={()=>setMode('assistant')}><Sparkles size={14}/>Assistant</button><button role="tab" aria-selected={mode==='agentic'} className={mode==='agentic'?'active':''} onClick={()=>setMode('agentic')}><Code2 size={14}/>Agentic</button></div>
      <div className="top-actions"><span className={'connection '+(isReady?'':'needs-setup')}><i/>{isReady ? settings.provider : `Set up ${settings.provider}`}</span><button className="icon-button" title="Settings" onClick={()=>setShowSettings(true)}><Settings size={16}/></button></div>
    </header>

    <div className="shell">
      {leftOpen && <aside className="left">
        <div className="sidebar-actions"><button className="new-chat" onClick={()=>newConversation(null)}><Plus size={15}/>New chat</button><button className="icon-button" title="Add project" onClick={addWorkspace}><Folder size={15}/></button><button className="icon-button" title="Collapse sidebar" onClick={()=>setLeftOpen(false)}><PanelLeftClose size={15}/></button></div>
        <section className="side-section chat-section history-section"><div className="section-head"><span>CHAT HISTORY</span><button className="icon-button small" title="Add project" onClick={addWorkspace}><Plus size={14}/></button></div>
          <div className="chat-list">
            {workspaces.map(project=>{const projectChats=conversations.filter(chat=>chat.workspaceId===project.id);const collapsed=Boolean(collapsedProjects[project.id]);return <div key={project.id} className="history-group">
              <div className={'history-head '+(workspaceId===project.id?'active':'')}><button className="history-collapse" aria-label={collapsed?'Expand project chats':'Collapse project chats'} onClick={()=>toggleProjectGroup(project.id)}>{collapsed?<ChevronRight size={14}/>:<ChevronDown size={14}/>}</button><button className="history-project" onClick={()=>selectWorkspace(project.id)} title="Start a new project chat"><Folder size={14}/><span>{project.name}</span></button><button className="history-new" title={`New chat in ${project.name}`} onClick={()=>selectWorkspace(project.id)}><Plus size={14}/></button><button className="history-remove" title="Remove project" onClick={()=>removeWorkspace(project.id)}><MoreHorizontal size={14}/></button></div>
              {!collapsed&&projectChats.map(chat=><div key={chat.id} className={'chat-row history-chat '+(chat.id===conversationId?'active':'')}><button onClick={()=>chooseConversation(chat)}><MessageSquare size={13}/><span>{chat.title||'New chat'}</span></button><button className="row-more" title="Delete chat" onClick={e=>deleteConversation(chat.id,e)}><Trash2 size={13}/></button></div>)}
            </div>})}
            <div className="history-general"><div className="history-label">GENERAL</div>{conversations.filter(chat=>!chat.workspaceId).map(chat=><div key={chat.id} className={'chat-row history-chat '+(chat.id===conversationId?'active':'')}><button onClick={()=>chooseConversation(chat)}><MessageSquare size={13}/><span>{chat.title||'New chat'}</span></button><button className="row-more" title="Delete chat" onClick={e=>deleteConversation(chat.id,e)}><Trash2 size={13}/></button></div>)}{!conversations.some(chat=>!chat.workspaceId)&&<div className="empty-note">General chats will appear here.</div>}</div>
          </div>
        </section>
        {workspace&&mode==='agentic'&&<div className="project-tools">
          <div className="side-tabs"><button className={sidebarTab==='Chats'?'selected':''} onClick={()=>setSidebarTab('Chats')}><History size={13}/>Chats</button><button className={sidebarTab==='Files'?'selected':''} onClick={()=>setSidebarTab('Files')}><Files size={13}/>Files</button><button className={sidebarTab==='Git'?'selected':''} onClick={()=>{setSidebarTab('Git');refreshGit()}}><GitBranch size={13}/>Git</button></div>
          {sidebarTab==='Files'&&<><div className="file-toolbar"><button onClick={()=>{setTreePath('');refreshTree('',workspaceId)}} title="Workspace root"><FolderOpen size={13}/><span>{treePath.split('/').filter(Boolean).at(-1)||workspace.name}</span></button><button className="icon-button small" onClick={()=>refreshTree()}><RefreshCw size={13}/></button></div><div className="searchbox"><Search size={13}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a file"/></div><div className="file-list">{treePath&&<button className="file-row" onClick={()=>{const p=treePath.split('/').slice(0,-1).join('/');setTreePath(p);refreshTree(p)}}><FolderOpen size={14}/><span>..</span></button>}{filteredTree.map(item=><button key={item.path} className={'file-row '+(file?.path===item.path?'selected':'')} onClick={()=>{if(item.directory){setTreePath(item.path);refreshTree(item.path)}else openFile(item.path)}}>{item.directory?<Folder size={14}/>:<FileCode2 size={14}/>}<span>{item.name}</span></button>)}</div></>}
          {sidebarTab==='Git'&&<GitPanel git={git} busy={gitBusy} refresh={()=>refreshGit()} action={executeGit} openTerminal={()=>setTerminalOpen(true)}/>}
        </div>}
        <div className="sidebar-footer"><span><Shield size={13}/> Local workspace</span><button onClick={()=>setShowSettings(true)}>Settings</button></div>
      </aside>}
      {leftOpen&&<button className="mobile-scrim" aria-label="Close navigation" onClick={()=>setLeftOpen(false)}/>}

      <main className="main">
        <div className="viewbar">{!leftOpen&&<button className="icon-button" onClick={()=>setLeftOpen(true)}><PanelLeftOpen size={15}/></button>}<div className="view-title">{file?<><Code2 size={14}/>{file.path}{dirty&&<i className="unsaved"/>}</>:<><Sparkles size={14}/>{currentConversation?.title||'New chat'}</>}</div><span className="view-context">{workspace?.name||'General'}</span>{workspace&&<span className="git-indicator"><GitBranch size={12}/>{git?.isRepo?git.branch:'No Git repo'}</span>}<span className="grow"/>{dirty&&<button className="text-button" onClick={saveFile}><Save size={13}/>Save</button>}<span className="model-label">{settings.model}</span><button className="icon-button" onClick={()=>setTerminalOpen(x=>!x)} title="Toggle terminal"><Terminal size={15}/></button><button className="icon-button" onClick={()=>setRightOpen(x=>!x)} title="Toggle details">{rightOpen?<PanelRightClose size={15}/>:<PanelRightOpen size={15}/>}</button></div>
        <section className="editor-area">{file?<textarea className="editor" spellCheck="false" value={file.content} onChange={e=>{setFile({...file,content:e.target.value});setDirty(true)}}/>:<div className="chat-view">
          {visibleMessages.length===0?<div className="empty-chat"><div className="empty-orb"><Sparkles size={18}/></div><b>{mode==='agentic'&&workspace?`Ready to work in ${workspace.name}`:'What can I help with?'}</b><span>{mode==='agentic'?workspace?'Orion can inspect files, run tools and help with this project.':'Start a project chat to give Orion access to local files and tools.':'Ask anything. Turn on web search when you need current sources.'}</span><div className="prompt-chips">{(mode==='agentic'&&workspace?['Create project docs','Draft a technical spec','Find a bug']:['Design a feature','Draft a technical spec','Review an approach']).map(text=><button key={text} onClick={()=>setInput(text)}>{text}<ArrowUp size={12}/></button>)}</div></div>:visibleMessages.map((message,index)=><article key={index} className={'message '+message.role+(message.error?' error':'')}><div className="message-mark">{message.role==='user'?'You':<Sparkles size={14}/>}</div><div className="message-content"><div className="message-author">{message.role==='user'?'You':'Orion'}{message.role==='assistant'&&message.actions?.length>0&&<span>{message.actions.map(a=>a.name.replace('_',' ')).join(', ')}</span>}</div><div className="message-text"><MarkdownContent>{message.content}</MarkdownContent></div></div></article>)}
          {busy&&<article className="message assistant"><div className="message-mark">✳</div><div className="thinking"><i/><i/><i/></div></article>}<div ref={endRef}/>
        </div>}</section>
        {!file&&<form className="composer" onSubmit={e=>{e.preventDefault();send()}}><textarea ref={inputRef} rows="2" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}}} placeholder={mode==='agentic'&&workspace?`Message Orion about ${workspace.name}...`:'Message Orion...'} disabled={busy}/><div className="composer-foot"><div className="composer-options">{mode==='assistant'?<button type="button" className={'web-toggle '+(webSearch?'selected':'')} onClick={()=>setWebSearch(value=>!value)} title="Search the web for current sources"><Globe size={13}/>Web search</button>:<span className="mode-caption"><Code2 size={12}/>Agentic tools {workspace?'enabled':'need a project'}</span>}<span className="keyhint">Shift + Enter</span></div><div className="composer-send"><span>{mode==='agentic'&&workspace?<><Shield size={12}/>{workspace.name}</>:mode==='assistant'?'No local file access':''}</span><button className="send-button" disabled={!input.trim()||busy}>{busy?<LoaderCircle size={15} className="spin"/>:<ArrowUp size={16}/>}</button></div></div></form>}
        {terminalOpen&&workspace&&mode==='agentic'&&<section className="terminal"><div className="terminal-head"><span><Terminal size={13}/>Terminal</span><button className="icon-button small" onClick={()=>setTerminalOpen(false)}><X size={14}/></button></div><pre>{terminalOutput||'Project terminal'}</pre><form onSubmit={runCommand}><span>$</span><input value={command} onChange={e=>setCommand(e.target.value)} placeholder="Run a command in this project..."/><button><ArrowUp size={14}/></button></form></section>}
      </main>

      {rightOpen&&<aside className="right"><div className="right-head"><span>DETAILS</span><button className="icon-button small" onClick={()=>setRightOpen(false)}><PanelRightClose size={14}/></button></div>
        <section className="detail-section"><div className="section-head"><span>MODEL CONTEXT</span><span>{context?.compacted?'COMPACTED':''}</span></div><div className="context-meter"><div className="meter-track"><i style={{width:`${contextPercent}%`}}/></div><b>{contextPercent}%</b></div><div className="context-caption"><span>{estimatedContext.toLocaleString()} tokens</span><span>of {contextLimit.toLocaleString()}</span></div><p className="detail-note">Auto compacting starts near 82% of the context window.</p></section>
        <section className="detail-section"><div className="section-head"><span>PROJECT</span></div>{workspace?<><div className="detail-row"><Folder size={14}/><span>{workspace.name}</span></div><div className="detail-path" title={workspace.path}>{workspace.path}</div><div className="git-summary">{git?.isRepo?<><div className="detail-row"><GitBranch size={14}/><b>{git.branch}</b></div><span>{git.changes.length?`${git.changes.length} changed file${git.changes.length===1?'':'s'}`:'Working tree clean'}</span></>:<div className="detail-row muted"><GitBranch size={14}/>No Git repository</div>}</div><button className="detail-link" onClick={()=>{setSidebarTab('Git');setLeftOpen(true)}}>Open Git tools <ChevronRight size={13}/></button></>:<div className="general-project"><MessageSquare size={15}/><span>General chat has no project attached.</span><button onClick={addWorkspace}>Add a project</button></div>}</section>
        <section className="detail-section"><div className="section-head"><span>SESSION</span></div><div className="detail-row"><Sparkles size={14}/><span>{settings.provider}</span><b>{isReady?'Ready':'Setup needed'}</b></div><button className="detail-link" onClick={()=>{setSettingsTab('Models');setShowSettings(true)}}>Model settings <ChevronRight size={13}/></button></section>
      </aside>}
    </div>
    <footer className="statusbar"><span><CircleDot size={12}/>{workspace?workspace.name:'General chat'}</span><span className="grow"/>{workspace&&<span>{git?.isRepo?<><GitBranch size={12}/>{git.branch}{git.changes.length>0&&<i className="status-change"/>}</>:'No Git repo'}</span>}<span>{mode==='assistant'?'Assistant':'Agentic'}</span><span>{settings.provider}</span><span>{dirty?'Unsaved changes':'Ready'}</span></footer>
    {toast&&<div className="toast"><Check size={14}/>{toast}</div>}

    {showSettings&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setShowSettings(false)}><div className="settings-modal"><header className="modal-head"><div><div className="modal-icon"><Settings size={16}/></div><div><h2>Settings</h2><p>Orion preferences</p></div></div><button className="icon-button" onClick={()=>setShowSettings(false)}><X size={16}/></button></header><div className="settings-body"><nav className="settings-nav">{[['Models',Sparkles],['Workspace',Folder],['SOUL.md',BrainCircuit],['Appearance',Monitor],['Privacy',Shield]].map(([name,Icon])=><button key={name} className={settingsTab===name?'selected':''} onClick={()=>setSettingsTab(name)}><Icon size={15}/>{name}</button>)}</nav><div className="settings-content">
      {settingsTab==='Models'&&<><div className="setting-section"><h3>Provider</h3><div className="provider-grid">{Object.keys(providers).map(name=><button key={name} onClick={()=>chooseProvider(name)} className={settings.provider===name?'chosen':''}><span>{name}</span><small className={name==='OpenRouter'?'provider-tested':'provider-beta'}>{name==='OpenRouter'?'Tested':'Beta'}</small>{settings.provider===name&&<Check size={13}/>}</button>)}</div><small>OpenRouter is the currently tested provider. Other endpoint integrations are in beta.</small></div><div className="setting-section"><h3>Saved configurations</h3><div className="configuration-row"><select aria-label="Saved configuration" value={selectedConfiguration} onChange={e=>setSelectedConfiguration(e.target.value)}><option value="">Choose a saved setup</option>{configurations.map(profile=><option key={profile.id} value={profile.id}>{profile.name}{profile.configured?'':' · key needed'}</option>)}</select><button className="secondary" disabled={!selectedConfiguration} onClick={applyConfiguration}>Load</button><button className="icon-button small" title="Delete configuration" disabled={!selectedConfiguration} onClick={deleteConfiguration}><Trash2 size={14}/></button></div><div className="configuration-save-row"><input value={configurationName} onChange={e=>setConfigurationName(e.target.value)} placeholder="Name this setup" aria-label="Configuration name"/><button className="primary" onClick={saveConfiguration}><Save size={13}/>Save and apply</button></div><small>Configurations, including API keys, stay in your local Orion settings folder.</small></div><div className="setting-section"><label>Endpoint</label><input value={settings.baseUrl} onChange={e=>setSettings({...settings,baseUrl:e.target.value})}/></div><div className="setting-section"><label>Model ID</label><input value={settings.model} onChange={e=>setSettings({...settings,model:e.target.value})}/></div><div className="setting-section"><label>Context window (tokens)</label><input type="number" min="1024" value={settings.contextWindow||''} placeholder={`Automatic · ${contextFor(settings).toLocaleString()}`} onChange={e=>setSettings({...settings,contextWindow:Number(e.target.value)||0})}/><small>Leave blank to use Orion's estimate for this model.</small></div><div className="setting-section"><label>API key</label><div className="key-input"><input type={showKey?'text':'password'} value={settings.apiKey} onChange={e=>setSettings({...settings,apiKey:e.target.value})} placeholder={settings.provider==='Ollama'?'No key required':'Paste provider API key'}/><button onClick={()=>setShowKey(x=>!x)}>{showKey?<EyeOff size={14}/>:<Eye size={14}/>}</button></div><small>Stored locally in {settings.configDir}.</small></div></>}
      {settingsTab==='Workspace'&&<><div className="setting-section"><h3>Project workspaces</h3><p>Keep multiple projects available, each with its own chats and files.</p><button className="primary" onClick={addWorkspace}><Plus size={14}/> Add project folder</button></div><div className="workspace-settings-list">{workspaces.map(w=><div key={w.id} className="workspace-setting-row"><Folder size={15}/><div><b>{w.name}</b><small>{w.path}</small></div>{activeWorkspaceId===w.id&&<span className="active-tag">Active</span>}<button className="icon-button small" title="Remove project" onClick={()=>removeWorkspace(w.id)}><X size={14}/></button></div>)}</div><p className="setting-footnote">Project chats remain linked to their project. General chats have no local file access.</p></>}
      {settingsTab==='SOUL.md'&&<><div className="setting-section"><h3>Personal context</h3><p>Durable preferences Orion can use in conversations.</p><label className="check-row"><input type="checkbox" checked={settings.soulEnabled} onChange={e=>setSettings({...settings,soulEnabled:e.target.checked})}/> Use SOUL.md</label></div>{soulExists?<><textarea className="soul-editor" value={soul} onChange={e=>setSoul(e.target.value)}/><div className="soul-actions"><span>{settings.configDir}/SOUL.md</span><button className="text-danger" onClick={deleteSoul}><Trash2 size={13}/>Delete</button><button className="small-save" onClick={saveSoul}><Save size={13}/>Save file</button></div></>:<div className="soul-empty"><BrainCircuit size={22}/><b>No SOUL.md file</b><button className="secondary" onClick={()=>{setSoulExists(true);setSoul('# About me\n\n- Preferred language and tools:\n- Coding style:\n- How I like explanations:\n')}}><Plus size={14}/>Create file</button></div>}</>}
      {settingsTab==='Appearance'&&<><div className="setting-section"><h3>Theme</h3><p>Choose how Orion appears on this device.</p><div className="theme-options">{[['light',Sun,'Light'],['dark',Moon,'Dark'],['system',Monitor,'System']].map(([id,Icon,label])=><button key={id} className={settings.theme===id?'chosen':''} onClick={()=>setSettings({...settings,theme:id})}><Icon size={16}/>{label}{settings.theme===id&&<Check size={13}/>}</button>)}</div></div><div className="setting-section"><label>Accent color</label><div className="blue-swatch"><i/>Orion blue</div></div></>}
      {settingsTab==='Privacy'&&<><div className="setting-section"><h3>Agent permissions</h3><p>Choose how Orion handles shell commands.</p><label>Command execution</label><select value={settings.approval||'ask'} onChange={e=>setSettings({...settings,approval:e.target.value})}><option value="ask">Ask first - run commands manually</option><option value="auto">Automatic - agent can execute commands</option></select></div><div className="setting-section"><h3>Local data</h3><p>Orion stores chats, API settings, workspaces, and SOUL.md under <code>{settings.configDir}</code>.</p><p>Workspace file tools are restricted to registered project folders.</p></div></>}
    </div></div><footer className="modal-foot"><span><Shield size={13}/>Saved on this device</span><div><button className="secondary" onClick={()=>setShowSettings(false)}>Cancel</button><button className="primary" onClick={saveSettings}><Check size={14}/>Save settings</button></div></footer></div></div>}
  </div>;
}

function GitPanel({ git, busy, refresh, action, openTerminal }) {
  return <div className="git-panel">
    <button className="git-refresh" onClick={refresh}><RefreshCw size={13}/>Refresh</button>
    {!git?.isRepo?<><div className="git-empty"><GitBranch size={20}/><b>No Git repository</b><span>Initialize Git in this project to track changes.</span><button className="secondary" disabled={busy} onClick={()=>action('init')}>Initialize repository</button></div></>:<>
      <div className="git-branch"><GitBranch size={14}/><b>{git.branch}</b>{git.remote&&<span>origin</span>}</div>
      <div className="git-change-head">Changes <span>{git.changes.length}</span></div>
      <div className="git-upstream">{git.ahead>0&&<span>↑ {git.ahead}</span>}{git.behind>0&&<span>↓ {git.behind}</span>}{git.ahead===0&&git.behind===0&&<span>Up to date</span>}</div>
      {git.changes.length?git.changes.map(change=><div className="git-file" key={change.path}><FileCode2 size={13}/><span>{change.path}</span><code>{change.code||'M'}</code></div>):<div className="git-clean">Working tree clean</div>}
      <div className="git-actions"><button disabled={busy||!git.changes.length} onClick={()=>action('stage')}><Check size={13}/>Stage all</button><button disabled={busy||!git.changes.length} onClick={()=>action('commit')}><GitCommitHorizontal size={13}/>Commit</button><button disabled={busy||!git.remote} onClick={()=>action('pull')}><Download size={13}/>Pull</button><button disabled={busy||!git.remote} onClick={()=>action('push')}><Upload size={13}/>Push</button><button disabled={busy} onClick={()=>action('checkout')}><GitBranch size={13}/>Switch branch</button><button disabled={busy} onClick={()=>action('create-branch')}><Plus size={13}/>New branch</button><button disabled={busy||!git.changes.length} onClick={()=>action('diff')}><Code2 size={13}/>Diff</button></div>
      <button className="git-terminal" onClick={openTerminal}><Terminal size={13}/>Open terminal</button>
    </>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
