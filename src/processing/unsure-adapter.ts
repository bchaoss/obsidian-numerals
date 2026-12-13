import * as math from 'mathjs';
import type { NumeralsScope } from '../numerals.types';
import {
	calculateMonteCarlo,
	CalculationOptions,
	type CalculationResult,
	type CalculationContext,
	type UnsureExpressionNode,
} from '../unsure';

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
			const expression = `${name}(${args.join(',')})`;
			return evaluateNumber(math.evaluate(expression, scope));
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
