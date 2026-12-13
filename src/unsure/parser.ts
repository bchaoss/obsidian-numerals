import {
	AccessorNode,
	AssignmentNode,
	FunctionNode,
	OperatorNode,
	ParenthesisNode,
	SymbolNode,
} from 'mathjs';
import * as math from 'mathjs';
import {
	ParserExtensionResult,
	registerParserExtension,
} from '../processing/parserExtensions';

const NUMBER = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?';
const RANGE_PATTERN = new RegExp(
	'(^|[^\\w.])([+-]?' + NUMBER + ')\\s*(~|\\+-)\\s*([+-]?' + NUMBER + ')(?![\\w.])',
	'g'
);

export interface UnsureRangeNode {
	kind: 'range';
	operator: '~' | '+-';
	lower: number;
	upper: number;
	raw: string;
}

export interface UnsureConstantNode {
	kind: 'constant';
	value: math.MathNode;
}

export interface UnsureOperatorNode {
	kind: 'operator';
	operator: string;
	args: UnsureExpressionNode[];
}

export interface UnsureFunctionNode {
	kind: 'function';
	name: string;
	args: UnsureExpressionNode[];
}

export interface UnsureParenthesisNode {
	kind: 'parenthesis';
	expression: UnsureExpressionNode;
}

export interface UnsureAccessorNode {
	kind: 'accessor';
	object: UnsureExpressionNode;
	index: UnsureExpressionNode;
}

export interface UnsureAssignmentNode {
	kind: 'assignment';
	name: string;
	expression: UnsureExpressionNode;
}

export interface UnsureSymbolNode {
	kind: 'symbol';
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
	mathNode: math.MathNode;
}

function extractRanges(source: string): {
	source: string;
	ranges: Map<string, UnsureRangeNode>;
} {
	const ranges = new Map<string, UnsureRangeNode>();
	let index = 0;
	const transformed = source.replace(
		RANGE_PATTERN,
		(raw, prefix: string, lowerText: string, operator: '~' | '+-', upperText: string) => {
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
	node: math.MathNode,
	ranges: Map<string, UnsureRangeNode>
): UnsureExpressionNode {
	if (node instanceof SymbolNode) {
		const range = ranges.get(node.name);
		return range ?? { kind: 'symbol', name: node.name };
	}

	if (node instanceof OperatorNode) {
		const operatorNode = node as unknown as {
			op: string;
			args: math.MathNode[];
		};
		return {
			kind: 'operator',
			operator: operatorNode.op,
			args: operatorNode.args.map(arg => toUnsureTree(arg, ranges)),
		};
	}

	if (node instanceof FunctionNode) {
		const functionNode = node as unknown as {
			fn: math.MathNode;
			args: math.MathNode[];
		};
		return {
			kind: 'function',
			name: functionNode.fn.toString(),
			args: functionNode.args.map(arg => toUnsureTree(arg, ranges)),
		};
	}

	if (node instanceof ParenthesisNode) {
		const parenthesisNode = node as unknown as {
			content: math.MathNode;
		};
		return {
			kind: 'parenthesis',
			expression: toUnsureTree(parenthesisNode.content, ranges),
		};
	}

	if (node instanceof AccessorNode) {
		const accessorNode = node as unknown as {
			object: math.MathNode;
			index: math.MathNode;
		};
		return {
			kind: 'accessor',
			object: toUnsureTree(accessorNode.object, ranges),
			index: toUnsureTree(accessorNode.index, ranges),
		};
	}

	if (node instanceof AssignmentNode) {
		const assignmentNode = node as unknown as {
			object: math.MathNode;
			value: math.MathNode;
		};
		return {
			kind: 'assignment',
			name: assignmentNode.object.toString(),
			expression: toUnsureTree(assignmentNode.value, ranges),
		};
	}

	return { kind: 'constant', value: node };
}

/** Parse Unsure range syntax while preserving the surrounding mathjs AST. */
export function parseUnsureExpression(source: string): ParsedUnsureExpression {
	const extracted = extractRanges(source);
	const mathNode = math.parse(extracted.source);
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
