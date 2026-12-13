import * as math from 'mathjs';
import type { NumeralsScope, NumeralsSettings } from '../numerals.types';
import { parseNumeralsExpression } from './parserExtensions';
import {
	calculateMonteCarlo,
	CalculationOptions,
	type CalculationResult,
	type CalculationContext,
	type UnsureExpressionNode,
} from '../unsure';

export class UnsureCalculationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'UnsureCalculationError';
		Object.setPrototypeOf(this, UnsureCalculationError.prototype);
	}
}

function evaluateNumber(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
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
			return evaluateNumber(Reflect.apply(candidate, undefined, args));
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

export function formatUnsureCalculationResult(result: CalculationResult): string {
	if (result.isInvalid || result.lower === null || result.upper === null) {
		throw new RangeError('The Unsure expression produced too many invalid samples.');
	}
	return `${result.lower}~${result.upper}`;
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
		const result = calculateUnsureExpression(
			parsed.metadata as UnsureExpressionNode,
			scope,
			options
		);
		return formatUnsureCalculationResult(result);
	} catch (error) {
		throw new UnsureCalculationError(error instanceof Error ? error.message : String(error));
	}
}
