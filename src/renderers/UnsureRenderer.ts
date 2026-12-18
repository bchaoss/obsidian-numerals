import * as math from 'mathjs';
import { LineRenderData, NumeralsRenderStyle, RenderContext } from '../numerals.types';
import { htmlToElements, mathjaxLoop } from '../rendering/displayUtils';
import { parseUnsureExpression, UnsureExpressionNode, UnsureRangeNode } from '../unsure/parser';
import { BaseLineRenderer } from './BaseLineRenderer';
import { ILineRenderer } from './ILineRenderer';
import { TeXRenderer } from './TeXRenderer';
import { SyntaxHighlightRenderer } from './SyntaxHighlightRenderer';

/**
 * Adds Unsure-aware input rendering without changing Numerals' built-in renderers.
 * Ordinary expressions are delegated to the renderer selected by Numerals.
 */
export class UnsureRenderer extends BaseLineRenderer {
	private readonly fallback: ILineRenderer;

	constructor(private readonly style: NumeralsRenderStyle) {
		super();
		this.fallback = style === NumeralsRenderStyle.TeX
			? new TeXRenderer()
			: new SyntaxHighlightRenderer();
	}

	renderLine(container: HTMLElement, lineData: LineRenderData, context: RenderContext): void {
		if (lineData.isEmpty || !lineData.processedInput.includes('~')) {
			this.fallback.renderLine(container, lineData, context);
			return;
		}

		const parsed = parseUnsureExpression(lineData.processedInput);
		const { inputElement, resultElement } = this.createElements(container);

		if (this.style === NumeralsRenderStyle.TeX) {
			const tex = renderUnsureTeX(parsed.tree, parsed.mathNode.toTex());
			const inputTexElement = inputElement.createEl('span', { cls: 'numerals-tex' });
			void mathjaxLoop(inputTexElement, tex);
		} else {
			const html = renderUnsureHtml(parsed.tree, parsed.mathNode.toHTML({
				handler: (node: math.MathNode): string | undefined => {
					if (node.type === 'ConstantNode' && typeof (node as math.ConstantNode).value === 'number') {
						const formatted = math.format((node as math.ConstantNode).value, { notation: 'fixed' });
						return `<span class="math-number">${formatted}</span>`;
					}
					return undefined;
				},
			}));
			inputElement.appendChild(htmlToElements(html));
		}

		this.renderFormattedResult(resultElement, lineData, context);
		if (lineData.comment) this.renderInlineComment(inputElement, lineData.comment);
	}
}

function collectRanges(node: UnsureExpressionNode, ranges: UnsureRangeNode[] = []): UnsureRangeNode[] {
	if (node.kind === 'range') {
		ranges.push(node);
	} else if (node.kind === 'parameterized') {
		collectRanges(node.expression, ranges);
	} else if (node.kind === 'operator' || node.kind === 'function') {
		node.args.forEach(arg => collectRanges(arg, ranges));
	} else if (node.kind === 'parenthesis') {
		collectRanges(node.expression, ranges);
	} else if (node.kind === 'accessor') {
		collectRanges(node.object, ranges);
		collectRanges(node.index, ranges);
	} else if (node.kind === 'assignment') {
		collectRanges(node.expression, ranges);
	}
	return ranges;
}

function replaceRangePlaceholders(
	serialized: string,
	ranges: UnsureRangeNode[],
	format: (range: UnsureRangeNode) => string
): string {
	let output = serialized;
	ranges.forEach((range, index) => {
		const name = `__unsure_range_${index}__`;
		const pattern = name.split('').map(char => char === '_' ? '(?:\\\\)?_' : char.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\const escaped = name.replace(/_/g, '\\\\_');
		const replacement = format(range);
		output = output.replace(name, replacement).replace(escaped, replacement);')).join('');
		const replacement = format(range);
		output = output.replace(new RegExp(pattern, 'g'), replacement);
	});
	return output;
}

function renderUnsureTeX(tree: UnsureExpressionNode, serialized: string): string {
	const rendered = replaceRangePlaceholders(serialized, collectRanges(tree), range => {
		const modifier = range.parameters
			? range.parameters.distribution === 'uniform' ? ' @U'
				: range.parameters.normalConfidenceShorthand ? ` ${range.parameters.confidenceLevel}N`
				: ` @N${range.parameters.confidenceLevel}`
			: '';
		return `\\left(${range.lower} \\sim ${range.upper}${modifier}\\right)`;
	});
	return rendered + (tree.kind === 'parameterized' ? `\\;\\text{${formatModifier(tree.parameters)}}` : '');
}

function renderUnsureHtml(tree: UnsureExpressionNode, serialized: string): string {
	const rendered = replaceRangePlaceholders(serialized, collectRanges(tree), range => {
		const modifier = range.parameters
			? range.parameters.distribution === 'uniform' ? ' @U'
				: range.parameters.normalConfidenceShorthand ? ` ${range.parameters.confidenceLevel}N`
				: ` @N${range.parameters.confidenceLevel}`
			: '';
		return `<span class="unsure-range"><span class="math-number">${range.lower}</span><span class="math-operator"> ~ </span><span class="math-number">${range.upper}</span><span class="math-symbol">${modifier}</span></span>`;
	});
	return rendered + (tree.kind === 'parameterized' ? `<span class="math-symbol"> ${formatModifier(tree.parameters)}</span>` : '');
}

function formatModifier(parameters: import('../unsure/parser').UnsureParameters): string {
	if (parameters.distribution === 'uniform') return '@U';
	if (parameters.normalConfidenceShorthand) return `${parameters.confidenceLevel}N`;
	return `@N${parameters.confidenceLevel}`;
}
