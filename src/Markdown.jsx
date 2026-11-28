import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';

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

export default function Markdown({ children }) {
  return <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]} components={{
    pre: MarkdownCode,
    a: ({node, ...props}) => <a {...props} target="_blank" rel="noreferrer noopener"/>,
    table: ({node, ...props}) => <div className="md-table-wrap"><table {...props}/></div>
  }}>{children || ''}</ReactMarkdown>;
}
