import { questionHtml } from 'speckit-viewer/core/markdown/clarifications';
import { escapeHtml, parseInline } from 'speckit-viewer/core/markdown/inline';
import { alsoAsked, type AskedElsewhere } from './asking';
import { replaceLists, replaceParagraphs } from './reportDoc';
import { inline } from './reportInline';
import { sentenceEnd } from './sentence';

const MARKER = /\[NEEDS CLARIFICATION:?\s*[^\]\s:][^\]]*\]/i;
const LEADING = /^\[NEEDS CLARIFICATION:?\s*([^\]\s:][^\]]*)\]\s*/i;

/** One question as a row: its first sentence with Answer at the end of the line, then what follows it and where else it is asked. */
function questionRowHtml(question: string, elsewhere: AskedElsewhere, trailing: string): string {
    const asked = question.replace(/\s+/g, ' ').trim();
    const end = sentenceEnd(asked);
    const more = [asked.slice(end).trim(), trailing.trim()].filter(Boolean).join(' ');
    const also = alsoAsked(asked, elsewhere);
    return `<li class="rp-ask">${questionHtml(parseInline(asked.slice(0, end), false), asked)}` +
        `${more ? `<div class="rp-ask__more">${inline(more)}</div>` : ''}${also ? `<div class="rp-ask__also">${escapeHtml(also)}</div>` : ''}</li>`;
}

/** A list's items as rows, one for each question asked. `asked` is how many of them wait for an answer; `alsoAsks` names an item that asks without a marker. */
export function questionListHtml(items: string[], elsewhere: AskedElsewhere, alsoAsks: (item: string) => boolean = () => false): { html: string; rows: number; asked: number } {
    let asked = 0;
    const rows = items.flatMap(item => {
        const questions: string[] = [];
        let rest = item;
        for (let marker = LEADING.exec(rest); marker; marker = LEADING.exec(rest)) {
            questions.push(marker[1]);
            rest = rest.slice(marker[0].length);
            const next = rest.replace(/^[;,]\s*/, '');
            if (LEADING.test(next)) rest = next;
        }
        if (!questions.length && alsoAsks(item)) {
            questions.push(item);
            rest = '';
        }
        asked += questions.length;
        if (!questions.length) return [`<li class="rp-ask"><div>${inline(item)}</div></li>`];
        return questions.map((question, index) => questionRowHtml(question, elsewhere, index === questions.length - 1 ? rest : ''));
    });
    return { html: `<ul class="rp-asks">${rows.join('')}</ul>`, rows: rows.length, asked };
}

/** A section's open questions drawn: a list of them as rows, any other where it stands. `rows` is how many became rows. */
export function drawQuestions(body: string, elsewhere: AskedElsewhere): { body: string; rows: number } {
    if (!MARKER.test(body)) return { body, rows: 0 };
    let count = 0;
    const listed = replaceLists(body, (items, first) => {
        // A checklist keeps its boxes.
        if (!items.some(item => MARKER.test(item)) || items.some(item => /^\[[ x]\]\s/i.test(item))) return undefined;
        if (first !== undefined || !items.some(item => LEADING.test(item))) {
            const list = items.map(item => `<li>${inline(item)}</li>`).join('');
            return first === undefined ? `<ul>${list}</ul>` : `<ol start="${first}">${list}</ol>`;
        }
        const { html, asked } = questionListHtml(items, elsewhere);
        count += asked;
        return html;
    });
    return { body: replaceParagraphs(listed ?? body, text => (MARKER.test(text) ? `<p>${inline(text)}</p>` : undefined)), rows: count };
}
