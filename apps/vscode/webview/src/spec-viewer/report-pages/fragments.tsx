import { parseInline } from 'speckit-viewer/core/markdown/inline';
import { toBlocks } from 'speckit-viewer/core/markdown/blocks';

export function Inline({ md }: { md: string }) {
    return <span dangerouslySetInnerHTML={{ __html: parseInline(md, false) }} />;
}

export function Prose({ md }: { md?: string }) {
    if (!md || !md.trim()) return null;

    return (
        <>
            {toBlocks(md).map((block, index) => {
                if (block.kind === 'code') {
                    const language = block.language || undefined;
                    return (
                        <pre key={index} class="code-block" data-language={language}>
                            <code class={language ? `language-${language}` : undefined}>{block.text}</code>
                        </pre>
                    );
                }
                if (block.kind === 'list') {
                    const List = block.ordered ? 'ol' : 'ul';
                    return (
                        <List key={index}>
                            {block.items.map((item, itemIndex) => (
                                <li key={itemIndex} dangerouslySetInnerHTML={{ __html: parseInline(item, false) }} />
                            ))}
                        </List>
                    );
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
