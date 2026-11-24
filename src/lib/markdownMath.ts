import katex from 'katex';
import { marked } from 'marked';

marked.setOptions({
  gfm: true,
  breaks: false,
});

function renderKatex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    return `<code class="math-fallback">${escapeHtml(tex)}</code>`;
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Renders Markdown containing LaTeX math ($...$, $$...$$, \(...\), \[...\])
 * into clean HTML by protecting code spans/blocks and math regions before running Marked.
 */
export function renderMarkdownWithMath(markdown: string): string {
  if (!markdown || !markdown.trim()) return '';

  const placeholders: string[] = [];
  const stash = (html: string): string => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `@@MATHPLACEHOLDER${idx}@@`;
  };

  // 1. Protect fenced code blocks and inline code spans so $ inside code isn't treated as math
  const codePlaceholders: string[] = [];
  let text = markdown.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const idx = codePlaceholders.length;
    codePlaceholders.push(match);
    return `@@CODEPLACEHOLDER${idx}@@`;
  });

  // 2. Extract display math: $$...$$ and \[...\]
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) =>
    stash(`<div class="math-display">${renderKatex(tex, true)}</div>`)
  );
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex: string) =>
    stash(`<div class="math-display">${renderKatex(tex, true)}</div>`)
  );

  // 3. Extract inline math: \(...\) and $...$ (avoiding escaped \$ and currency like $100)
  text = text.replace(/\\\((.+?)\\\)/g, (_, tex: string) =>
    stash(renderKatex(tex, false))
  );
  text = text.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)(?<!\\)\$/g, (_match, tex: string) => {
    return stash(renderKatex(tex, false));
  });

  // 4. Restore code placeholders before Markdown rendering
  text = text.replace(/@@CODEPLACEHOLDER(\d+)@@/g, (_, idxStr: string) => {
    return codePlaceholders[Number(idxStr)] ?? '';
  });

  // 5. Render Markdown
  let html = marked.parse(text, { async: false }) as string;

  // 6. Restore rendered KaTeX HTML
  html = html.replace(/@@MATHPLACEHOLDER(\d+)@@/g, (_, idxStr: string) => {
    return placeholders[Number(idxStr)] ?? '';
  });

  return html;
}
