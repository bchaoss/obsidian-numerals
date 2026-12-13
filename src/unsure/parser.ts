import {
	isAccessorNode,
	isAssignmentNode,
	isFunctionNode,
	isOperatorNode,
	isParenthesisNode,
	isSymbolNode,
	parse as mathParse,
	type MathNode,
} from 'mathjs';
import {
	ParserExtensionResult,
	registerParserExtension,
} from '../processing/parserExtensions';

const NUMBER = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
const RANGE_PATTERN = new RegExp(
	'(^|[^\\w.])([+-]?' + NUMBER + ')\\s*(~)\\s*([+-]?' + NUMBER + ')(?![\\w.])',
	'g'
);

export interface UnsureRangeNode {
	kind: 'range';
	operator: '~';
	lower: number;
	upper: number;
	raw: string;
}

export interface UnsureConstantNode {
	kind: 'constant';
	value: MathNode;
}

export interface UnsureOperatorNode {
	kind: 'operator';
	mathNode: MathNode;
	operator: string;
	args: UnsureExpressionNode[];
}

export interface UnsureFunctionNode {
	kind: 'function';
	mathNode: MathNode;
	name: string;
	args: UnsureExpressionNode[];
}

export interface UnsureParenthesisNode {
	kind: 'parenthesis';
	mathNode: MathNode;
	expression: UnsureExpressionNode;
}

export interface UnsureAccessorNode {
	kind: 'accessor';
	mathNode: MathNode;
	object: UnsureExpressionNode;
	index: UnsureExpressionNode;
}

export interface UnsureAssignmentNode {
	kind: 'assignment';
	mathNode: MathNode;
	name: string;
	expression: UnsureExpressionNode;
}

export interface UnsureSymbolNode {
	kind: 'symbol';
	mathNode: MathNode;
	name: string;
}

export type UnsureExpressionNode =
	| UnsureRangeNode
	| UnsureConstantNode
	| UnsureOperatorNode
	| UnsureFunctionNode
	| UnsureParenthesisNode
	| UnsureAccessorNode
	| UnsureAssignmentNode
	| UnsureSymbolNode;

export interface ParsedUnsureExpression {
	source: string;
	tree: UnsureExpressionNode;
	mathNode: MathNode;
}

function extractRanges(source: string): {
	source: string;
	ranges: Map<string, UnsureRangeNode>;
} {
	const ranges = new Map<string, UnsureRangeNode>();
	let index = 0;
	const transformed = source.replace(
		RANGE_PATTERN,
		(raw, prefix: string, lowerText: string, operator: '~', upperText: string) => {
			const placeholder = '__unsure_range_' + index++ + '__';
			const lower = Number(lowerText);
			const upper = Number(upperText);
			if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
				throw new SyntaxError('Invalid unsure range: ' + raw);
			}
			ranges.set(placeholder, { kind: 'range', operator, lower, upper, raw });
			return prefix + placeholder;
		}
	);
	return { source: transformed, ranges };
}

function toUnsureTree(
	node: MathNode,
	ranges: Map<string, UnsureRangeNode>
): UnsureExpressionNode {
	if (isSymbolNode(node)) {
		const range = ranges.get(node.name);
		return range ?? { kind: 'symbol', name: node.name, mathNode: node };
	}

	if (isOperatorNode(node)) {
		return {
			kind: 'operator',
			mathNode: node,
			operator: node.op,
			args: node.args.map(arg => toUnsureTree(arg, ranges)),
		};
	}

	if (isFunctionNode(node)) {
		return {
			kind: 'function',
			mathNode: node,
			name: node.fn.toString(),
			args: node.args.map(arg => toUnsureTree(arg, ranges)),
		};
	}

	if (isParenthesisNode(node)) {
		return {
			kind: 'parenthesis',
			mathNode: node,
			expression: toUnsureTree(node.content, ranges),
		};
	}

	if (isAccessorNode(node)) {
		return {
			kind: 'accessor',
			mathNode: node,
			object: toUnsureTree(node.object, ranges),
			index: toUnsureTree(node.index, ranges),
		};
	}

	if (isAssignmentNode(node)) {
		return {
			kind: 'assignment',
			mathNode: node,
			name: node.object.toString(),
			expression: toUnsureTree(node.value, ranges),
		};
	}

	return { kind: 'constant', value: node };
}

/** Parse Unsure range syntax while preserving the surrounding mathjs AST. */
export function parseUnsureExpression(source: string): ParsedUnsureExpression {
	const extracted = extractRanges(source);
	const mathNode = mathParse(extracted.source);
	return { source, tree: toUnsureTree(mathNode, extracted.ranges), mathNode };
}

/** Register the Unsure syntax parser with Numerals. */
export function registerUnsureParser(): () => void {
	return registerParserExtension({
		id: 'unsure',
		parse(source): ParserExtensionResult | null {
			RANGE_PATTERN.lastIndex = 0;
			const hasRange = RANGE_PATTERN.test(source);
			RANGE_PATTERN.lastIndex = 0;
			if (!hasRange) return null;
			const parsed = parseUnsureExpression(source);
			return { node: parsed.mathNode, metadata: parsed.tree };
		},
	});
}
