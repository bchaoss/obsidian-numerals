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
const MODIFIER_PATTERN = /@(?:n(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)n|(\d+(?:\.\d+)?)|u)/i;
const RANGE_PATTERN = new RegExp(
	'(^|[^\\w.])([+-]?' + NUMBER + ')\\s*(~)\\s*([+-]?' + NUMBER + ')(?![\\w.])(?:\\s*(@(?:n\\d+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?n|\\d+(?:\\.\\d+)?|u)))?',
	'gi'
);

export interface UnsureParameters {
	distribution?: 'normal' | 'uniform';
	confidenceLevel?: number;
	normalConfidenceShorthand?: boolean;
}

export interface UnsureRangeNode {
	kind: 'range';
	operator: '~';
	lower: number;
	upper: number;
	raw: string;
	parameters?: UnsureParameters;
}

export interface UnsureParameterNode {
	kind: 'parameterized';
	parameters: UnsureParameters;
	expression: UnsureExpressionNode;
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
	| UnsureParameterNode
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

function parseModifier(modifier: string): UnsureParameters {
	const match = MODIFIER_PATTERN.exec(modifier);
	if (!match) throw new SyntaxError('Invalid unsure parameter modifier: ' + modifier);
	if (modifier.toLowerCase() === '@u') return { distribution: 'uniform' };
	const isNormalConfidenceShorthand = match[3] !== undefined;
	const confidenceLevel = Number(match[1] ?? match[2] ?? match[3]);
	if (!Number.isFinite(confidenceLevel) || confidenceLevel <= 0 || confidenceLevel >= 100) {
		throw new RangeError('Confidence level must be greater than 0 and less than 100.');
	}
	return {
		...(!isNormalConfidenceShorthand ? { distribution: 'normal' as const } : {}),
		confidenceLevel,
		...(isNormalConfidenceShorthand ? { normalConfidenceShorthand: true } : {}),
	};
}

function extractRanges(source: string): {
	source: string;
	ranges: Map<string, UnsureRangeNode>;
} {
	const ranges = new Map<string, UnsureRangeNode>();
	let index = 0;
	const transformed = source.replace(
		RANGE_PATTERN,
		(raw, prefix: string, lowerText: string, operator: '~', upperText: string, modifier?: string) => {
			const lower = Number(lowerText);
			const upper = Number(upperText);
			if (!Number.isFinite(lower) || !Number.isFinite(upper)) {
				throw new SyntaxError('Invalid unsure range: ' + raw);
			}
			const parameters = modifier ? parseModifier(modifier) : undefined;
			if (lower === upper) return prefix + lowerText;

			const placeholder = '__unsure_range_' + index++ + '__';
			ranges.set(placeholder, {
				kind: 'range', operator, lower, upper, raw, parameters,
			});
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
	const trimmed = source.trimEnd();
	const outerModifier = trimmed.match(/^(.*\))\s+(@(?:n\d+(?:\.\d+)?|\d+(?:\.\d+)?n|\d+(?:\.\d+)?|u))$/i);
	const expressionSource = outerModifier ? outerModifier[1] : source;
	const extracted = extractRanges(expressionSource);
	if (extracted.source.includes('~')) {
		throw new SyntaxError('Incomplete range near ~.');
	}
	const mathNode = mathParse(extracted.source);
	const tree = toUnsureTree(mathNode, extracted.ranges);
	return {
		source,
		tree: outerModifier
			? { kind: 'parameterized', parameters: parseModifier(outerModifier[2]), expression: tree }
			: tree,
		mathNode,
	};
}

/** Register the Unsure syntax parser with Numerals. */
export function registerUnsureParser(): () => void {
	return registerParserExtension({
		id: 'unsure',
		parse(source): ParserExtensionResult | null {
			if (!source.includes('~')) return null;
			const parsed = parseUnsureExpression(source);
			return { node: parsed.mathNode, metadata: parsed.tree };
		},
	});
}
