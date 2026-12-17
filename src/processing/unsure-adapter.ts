import * as math from 'mathjs';
import type { ResultFormatOverrides, ResultFormatter, FormattedResult } from '../formatting';
import type { NumeralsScope, NumeralsSettings } from '../numerals.types';
import { registerExpressionEvaluatorExtension } from './evaluator';
import { parseNumeralsExpression } from './parserExtensions';
import {
	calculateMonteCarlo,
	CalculationOptions,
	type CalculationResult,
	type CalculationContext,
	type UnsureExpressionNode,
} from '../unsure';

const DISPLAY_ERROR_NAMES = new Set(['SyntaxError', 'TypeError', 'RangeError']);

function getUnsureDisplayErrorName(error: unknown): string {
	if (error instanceof Error && DISPLAY_ERROR_NAMES.has(error.name)) {
		return error.name;
	}
	return 'Error';
}

export class UnsureCalculationError extends Error {
	constructor(message: string, displayName = 'Error') {
		super(message);
		this.name = displayName;
		Object.setPrototypeOf(this, UnsureCalculationError.prototype);
	}
}

export interface UnsureIntervalResult {
	readonly kind: 'unsure-interval';
	readonly lower: number;
	readonly upper: number;
}

function isUnsureIntervalResult(value: unknown): value is UnsureIntervalResult {
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	const candidate = value as Partial<UnsureIntervalResult>;
	return candidate.kind === 'unsure-interval' &&
		typeof candidate.lower === 'number' &&
		typeof candidate.upper === 'number';
}

export function formatNumeralsResult(
	value: unknown,
	formatter: ResultFormatter,
	overrides?: ResultFormatOverrides
): FormattedResult {
	if (!isUnsureIntervalResult(value)) {
		return formatter.format(value, overrides);
	}

	const lower = formatter.format(value.lower, overrides);
	const upper = formatter.format(value.upper, overrides);
	return {
		text: `${lower.text}~${upper.text}`,
		tex: `${lower.tex} \\sim ${upper.tex}`,
		canonical: `${lower.canonical}~${upper.canonical}`,
	};
}

/** Decorate Numerals' formatter without changing its implementation or renderer contracts. */
export function createUnsureAwareFormatter(formatter: ResultFormatter): ResultFormatter {
	return {
		format(value, overrides) {
			return formatNumeralsResult(value, formatter, overrides);
		},
	};
}

/** Let the host evaluator continue only for errors produced by the Unsure adapter. */
export function shouldContinueAfterUnsureError(error: Error): boolean {
	return error instanceof UnsureCalculationError;
}

/** Register Unsure as an optional expression evaluator extension. */
export function registerUnsureEvaluator(
	getSettings: () => NumeralsSettings
): () => void {
	return registerExpressionEvaluatorExtension({
		id: 'unsure',
		evaluate(source, scope) {
			if (!source.includes('~')) {
				return { handled: false };
			}

			try {
				const parsed = parseNumeralsExpression(source);
				if (parsed.extensionId !== 'unsure') {
					return { handled: false };
				}

				const options = new CalculationOptions({
					distribution: getSettings().unsureDefaultDistribution,
					confidenceLevel: getSettings().unsureConfidenceLevel,
				});
				const tree = parsed.metadata as UnsureExpressionNode;
				const result = calculateUnsureExpression(tree, scope, options);
				const formattedResult = formatUnsureCalculationResult(result);
				return {
					handled: true,
					value: containsRange(tree) ? formattedResult : formattedResult.lower,
				};
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				throw new UnsureCalculationError(message, getUnsureDisplayErrorName(error));
			}
		},
		shouldContinueOnError: shouldContinueAfterUnsureError,
	});
}

function containsRange(node: UnsureExpressionNode): boolean {
	switch (node.kind) {
		case 'range':
			return true;
		case 'parameterized':
			return containsRange(node.expression);
		case 'operator':
		case 'function':
			return node.args.some(containsRange);
		case 'parenthesis':
			return containsRange(node.expression);
		case 'accessor':
			return containsRange(node.object) || containsRange(node.index);
		case 'assignment':
			return containsRange(node.expression);
		case 'constant':
		case 'symbol':
			return false;
	}
}

function evaluateNumber(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new TypeError('Unsure calculations require numeric values.');
	}
	return value;
}

function evaluateSampledNumber(value: unknown): number {
	if (math.isComplex(value)) {
		return Number.NaN;
	}
	if (typeof value !== 'number') {
		throw new TypeError('Unsure calculations require numeric values.');
	}
	return value;
}

export function createUnsureCalculationContext(scope: NumeralsScope): CalculationContext {
	return {
		evaluate(node) {
			return evaluateNumber(node.evaluate(scope));
		},
		evaluateFunction(name, args) {
			const scopeFunction = scope.get(name);
			const mathFunction = (math as unknown as Record<string, unknown>)[name];
			const candidate = scopeFunction ?? mathFunction;
			if (typeof candidate !== 'function') {
				throw new TypeError(`Unknown mathematical function: ${name}`);
			}
			return evaluateSampledNumber(Reflect.apply(candidate, undefined, args));
		},
	};
}

export function calculateUnsureExpression(
	tree: UnsureExpressionNode,
	scope: NumeralsScope,
	options: CalculationOptions
): CalculationResult {
	return calculateMonteCarlo(tree, createUnsureCalculationContext(scope), options);
}

export function formatUnsureCalculationResult(result: CalculationResult): UnsureIntervalResult {
	if (result.isInvalid || result.lower === null || result.upper === null) {
		throw new RangeError('The Unsure expression produced too many invalid samples.');
	}
	return {
		kind: 'unsure-interval',
		lower: result.lower,
		upper: result.upper,
	};
}

export function evaluateNumeralsExpression(
	source: string,
	scope: NumeralsScope,
	settings: NumeralsSettings
): unknown {
	if (!source.includes('~')) {
		return math.evaluate(source, scope);
	}
	try {
		const parsed = parseNumeralsExpression(source);
		if (parsed.extensionId !== 'unsure') {
			return math.evaluate(source, scope);
		}
		const options = new CalculationOptions({
			distribution: settings.unsureDefaultDistribution,
			confidenceLevel: settings.unsureConfidenceLevel,
		});
		const tree = parsed.metadata as UnsureExpressionNode;
		const result = calculateUnsureExpression(tree, scope, options);
		const formattedResult = formatUnsureCalculationResult(result);
		return containsRange(tree) ? formattedResult : formattedResult.lower;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new UnsureCalculationError(message, getUnsureDisplayErrorName(error));
	}
}
