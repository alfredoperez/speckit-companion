import { parseInline } from 'speckit-viewer/core/markdown/inline';
import { listItems, toBlocks } from 'speckit-viewer/core/markdown/blocks';
import { diffLines, isDiff } from 'speckit-viewer/core/markdown/diff';

export function Inline({ md }: { md: string }) {
    return <span dangerouslySetInnerHTML={{ __html: parseInline(md, false) }} />;
}

export function CodeBlock({ language, code }: { language?: string; code: string }) {
    if (isDiff(language)) {
        return <pre class="code-block" data-language="diff"><code class="rp-diff" dangerouslySetInnerHTML={{ __html: diffLines(code) }} /></pre>;
    }
    return (
        <pre class="code-block" data-language={language || undefined}>
            <code class={language ? `language-${language}` : undefined}>{code}</code>
        </pre>
    );
}

export function Prose({ md }: { md?: string }) {
    if (!md || !md.trim()) return null;

    return (
        <>
            {toBlocks(md).map((block, index) => {
                if (block.kind === 'code') {
                    return <CodeBlock key={index} language={block.language} code={block.text} />;
                }
                if (block.kind === 'list') {
                    const List = block.ordered ? 'ol' : 'ul';
                    return <List key={index} dangerouslySetInnerHTML={{ __html: listItems(block, (text) => parseInline(text, false)) }} />;
                }
                if (block.strong) {
                    return (
                        <p key={index}>
                            <strong dangerouslySetInnerHTML={{ __html: parseInline(block.text, false) }} />
                        </p>
                    );
                }
                return <p key={index} dangerouslySetInnerHTML={{ __html: parseInline(block.text, false) }} />;
            })}
        </>
    );
}
