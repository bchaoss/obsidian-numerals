import type { MathNode } from 'mathjs';
import { NormalDistribution, UniformDistribution } from '../distribution';
import { MathRandomSource } from '../random';
import { CalculationOptions, type CalculationContext,
	type DistributionSampler,
	type MonteCarloOptions,
	type RandomSource,
} from '../types';
import type {
	UnsureExpressionNode,
	UnsureParameters,
	UnsureRangeNode,
} from '../parser';

const DEFAULT_ITERATIONS = 100_000;
const INVALID_THRESHOLD = 0.5;
const DISPLAYED_CONFIDENCE_LEVEL = 95.45;

type Formula = () => number;

function getMathNode(node: Exclude<UnsureExpressionNode, UnsureRangeNode | { kind: 'parameterized' }>): MathNode {
	return node.kind === 'constant' ? node.value : node.mathNode;
}

function containsRange(node: UnsureExpressionNode): boolean {
	switch (node.kind) {
		case 'range':
			return true;
		case 'operator':
		case 'function':
			return node.args.some(containsRange);
		case 'parenthesis':
			return containsRange(node.expression);
		case 'parameterized':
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

function containsUncertainRange(node: UnsureExpressionNode): boolean {
	switch (node.kind) {
		case 'range':
			return node.lower !== node.upper;
		case 'operator':
		case 'function':
			return node.args.some(containsUncertainRange);
		case 'parenthesis':
		case 'parameterized':
			return containsUncertainRange(node.kind === 'parenthesis' ? node.expression : node.expression);
		case 'accessor':
			return containsUncertainRange(node.object) || containsUncertainRange(node.index);
		case 'assignment':
			return containsUncertainRange(node.expression);
		case 'constant':
		case 'symbol':
			return false;
	}
}

function createRangeSampler(
	node: UnsureRangeNode,
	options: CalculationOptions,
	inherited: UnsureParameters,
	random: RandomSource
): DistributionSampler | null {
	if (node.lower > node.upper) {
		throw new RangeError('The lower bound must not exceed the upper bound.');
	}
	if (node.lower === node.upper) return null;

	const parameters = { ...inherited, ...node.parameters };
	const distribution = parameters.distribution ?? options.distribution;
	const confidenceLevel = parameters.confidenceLevel ?? options.confidenceLevel;
	return distribution === 'uniform'
		? new UniformDistribution(node.lower, node.upper, random)
		: NormalDistribution.fromBounds(
			node.lower,
			node.upper,
			confidenceLevel,
			random
		);
}

function compileNode(
	node: UnsureExpressionNode,
	context: CalculationContext,
	options: CalculationOptions,
	random: RandomSource,
	inherited: UnsureParameters = {}
): Formula {
	if (node.kind === 'parameterized') {
		return compileNode(node.expression, context, options, random, { ...inherited, ...node.parameters });
	}

	if (node.kind === 'range') {
		const sampler = createRangeSampler(node, options, inherited, random);
		return sampler ? () => sampler.sample() : () => node.lower;
	}

	if (!containsRange(node)) {
		const value = context.evaluate(getMathNode(node));
		return () => value;
	}

	switch (node.kind) {
		case 'operator': {
			const args = node.args.map(arg => compileNode(arg, context, options, random, inherited));
			if (args.length === 1 && node.operator === '+') {
				return () => args[0]();
			}
			if (args.length === 1 && node.operator === '-') {
				return () => -args[0]();
			}
			if (args.length !== 2) {
				throw new SyntaxError('Only unary signs and binary arithmetic operators are supported.');
			}
			const [left, right] = args;
			switch (node.operator) {
				case '+':
					return () => left() + right();
				case '-':
					return () => left() - right();
				case '*':
					return () => left() * right();
				case '/':
					return () => left() / right();
				default:
					throw new SyntaxError('Unsupported operator: ' + node.operator);
			}
		}
		case 'function': {
			const args = node.args.map(arg => compileNode(arg, context, options, random, inherited));
			return () => context.evaluateFunction(node.name, args.map(argument => argument()));
		}
		case 'parenthesis':
			return compileNode(node.expression, context, options, random, inherited);
		case 'accessor':
		case 'assignment':
			throw new SyntaxError('Uncertain values in accessors and assignments are not supported.');
		default:
			throw new Error('Unexpected node in Monte Carlo compilation.');
	}
}

export function calculateMonteCarlo(
	tree: UnsureExpressionNode,
	context: CalculationContext,
	options: CalculationOptions = new CalculationOptions(),
	runOptions: MonteCarloOptions = {}
): CalculationResult {
	options.validate();
	const hasUncertainRange = containsUncertainRange(tree);
	const random = runOptions.random ?? new MathRandomSource();
	const formula = compileNode(tree, context, options, random);

	// A tree containing only degenerate ranges is deterministic. Evaluate it once
	// instead of running a Monte Carlo loop over the same value.
	if (!hasUncertainRange) {
		const value = formula();
		if (!Number.isFinite(value)) {
			return {
				isInvalid: true,
				invalidValue: value,
				lower: null,
				upper: null,
				confidenceLevel: DISPLAYED_CONFIDENCE_LEVEL,
				sampleCount: 1,
				invalidSampleCount: 1,
				hadInvalidValues: true,
			};
		}
		return {
			isInvalid: false,
			invalidValue: null,
			lower: value,
			upper: value,
			confidenceLevel: DISPLAYED_CONFIDENCE_LEVEL,
			sampleCount: 1,
			invalidSampleCount: 0,
			hadInvalidValues: false,
		};
	}

	const iterations = runOptions.iterations ?? DEFAULT_ITERATIONS;
	if (!Number.isSafeInteger(iterations) || iterations <= 0) {
		throw new RangeError('Iterations must be a positive safe integer.');
	}

	const values = new Array<number>(iterations);
	let invalidCount = 0;
	let invalidValue: number | null = null;

	for (let index = 0; index < iterations; index++) {
		const value = formula();
		if (!Number.isFinite(value)) {
			invalidCount++;
			if (invalidValue === null) invalidValue = value;
		} else {
			values[index - invalidCount] = value;
		}
	}

	if (invalidCount / iterations > INVALID_THRESHOLD) {
		return {
			isInvalid: true,
			invalidValue,
			lower: null,
			upper: null,
			confidenceLevel: DISPLAYED_CONFIDENCE_LEVEL,
			sampleCount: iterations,
			invalidSampleCount: invalidCount,
			hadInvalidValues: true,
		};
	}

	const validValues = values.slice(0, iterations - invalidCount);
	validValues.sort((left, right) => left - right);
	const padding = (100 - DISPLAYED_CONFIDENCE_LEVEL) / 2;
	const lowerIndex = Math.floor(validValues.length * padding / 100);
	const upperIndex = Math.floor(validValues.length * (100 - padding) / 100);

	return {
		isInvalid: false,
		invalidValue: null,
		lower: validValues[lowerIndex],
		upper: validValues[upperIndex],
		confidenceLevel: DISPLAYED_CONFIDENCE_LEVEL,
		sampleCount: iterations,
		invalidSampleCount: invalidCount,
		hadInvalidValues: invalidCount > 0,
	};
}

export interface CalculationResult {
	isInvalid: boolean;
	invalidValue: number | null;
	lower: number | null;
	upper: number | null;
	confidenceLevel: number;
	sampleCount: number;
	invalidSampleCount: number;
	hadInvalidValues: boolean;
}
