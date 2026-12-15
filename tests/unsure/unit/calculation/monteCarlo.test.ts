import { evaluate, type MathNode } from 'mathjs';
import { calculateMonteCarlo } from '../../../../src/unsure/calculation/monteCarlo';
import { SeededRandom } from '../../../../src/unsure/random';
import { CalculationOptions } from '../../../../src/unsure/types';
import { parseUnsureExpression } from '../../../../src/unsure/parser';
import type { CalculationContext, RandomSource } from '../../../../src/unsure/types';

function repeatingRandom(values: number[]): RandomSource {
	let index = 0;
	return { next: () => values[index++ % values.length] };
}

function createContext(): CalculationContext {
	return {
		evaluate(node) {
			return Number(node.compile().evaluate());
		},
		evaluateFunction(name, args) {
			const expression = name + '(' + args.join(',') + ')';
			return Number(evaluate(expression));
		},
	};
}

describe('Unsure Monte Carlo calculation', () => {
	const context = createContext();

	test('calculates arithmetic expressions with uniform ranges', () => {
		const result = calculateMonteCarlo(
			parseUnsureExpression('(3~6 + 2~4) * 2').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 20_000, random: new SeededRandom(42) }
		);

		expect(result.isInvalid).toBe(false);
		expect(result.lower).toBeCloseTo(11.044, 1);
		expect(result.upper).toBeCloseTo(18.955, 1);
	});

	test('precomputes deterministic subexpressions once before sampling', () => {
		const evaluateNode = jest.fn((node: MathNode) => Number(node.compile().evaluate()));
		const result = calculateMonteCarlo(
			parseUnsureExpression('(3~6 + 2~4) * sqrt(5)').tree,
			{ ...context, evaluate: evaluateNode },
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 100, random: new SeededRandom(7) }
		);

		expect(result.isInvalid).toBe(false);
		expect(evaluateNode).toHaveBeenCalledTimes(1);
		expect(evaluateNode.mock.calls[0][0].toString()).toBe('sqrt(5)');
	});

	test('evaluates nested functions with sampled arguments', () => {
		const result = calculateMonteCarlo(
			parseUnsureExpression('sqrt(3~6)').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 100, random: new SeededRandom(12) }
		);

		expect(result.isInvalid).toBe(false);
		expect(result.lower).toBeGreaterThanOrEqual(Math.sqrt(3));
		expect(result.upper).toBeLessThanOrEqual(Math.sqrt(6));
	});

	test('treats degenerate ranges as constants', () => {
		const result = calculateMonteCarlo(
			parseUnsureExpression('3~3 + 2').tree,
			context,
			undefined,
			{ iterations: 10, random: new SeededRandom(1) }
		);

		expect(result.lower).toBe(5);
		expect(result.upper).toBe(5);
	});

	test('evaluates degenerate-only expressions once without sampling', () => {
		const evaluateNode = jest.fn((node: MathNode) => Number(node.compile().evaluate()));
		const random = { next: jest.fn(() => 0.5) };
		const result = calculateMonteCarlo(
			parseUnsureExpression('3~3 + sqrt(4)').tree,
			{ ...context, evaluate: evaluateNode },
			undefined,
			{ iterations: 100, random }
		);

		expect(result.isInvalid).toBe(false);
		expect(result.lower).toBe(5);
		expect(result.upper).toBe(5);
		expect(result.sampleCount).toBe(1);
		expect(evaluateNode).toHaveBeenCalledTimes(1);
		expect(random.next).not.toHaveBeenCalled();
	});

	test('samples only non-degenerate ranges in mixed expressions', () => {
		const random = { next: jest.fn(() => 0.5) };
		const result = calculateMonteCarlo(
			parseUnsureExpression('3~3 + 2~4').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 20, random }
		);

		expect(result.isInvalid).toBe(false);
		expect(result.lower).toBe(6);
		expect(result.upper).toBe(6);
		expect(random.next).toHaveBeenCalledTimes(20);
	});

	test('uses the configured normal distribution and confidence level', () => {
		const result = calculateMonteCarlo(
			parseUnsureExpression('3~6').tree,
			context,
			new CalculationOptions({ distribution: 'normal', confidenceLevel: 90 }),
			{ iterations: 20_000, random: new SeededRandom(19) }
		);

		expect(result.isInvalid).toBe(false);
		expect(result.lower).toBeCloseTo(2.676, 1);
		expect(result.upper).toBeCloseTo(6.324, 1);
		expect(result.confidenceLevel).toBe(95.45);
	});

	test('local distribution and confidence modifiers override global defaults', () => {
		const uniformWithNormalDefault = calculateMonteCarlo(
			parseUnsureExpression('3~6 @U').tree,
			context,
			new CalculationOptions({ distribution: 'normal', confidenceLevel: 90 }),
			{ iterations: 500, random: new SeededRandom(31) }
		);
		const uniformWithUniformDefault = calculateMonteCarlo(
			parseUnsureExpression('3~6 @U').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 500, random: new SeededRandom(31) }
		);
		expect(uniformWithNormalDefault.lower).toBe(uniformWithUniformDefault.lower);
		expect(uniformWithNormalDefault.upper).toBe(uniformWithUniformDefault.upper);

		const normalWithUniformDefault = calculateMonteCarlo(
			parseUnsureExpression('3~6 @N90').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 500, random: new SeededRandom(31) }
		);
		const normalWithNormalDefault = calculateMonteCarlo(
			parseUnsureExpression('3~6 @N90').tree,
			context,
			new CalculationOptions({ distribution: 'normal', confidenceLevel: 90 }),
			{ iterations: 500, random: new SeededRandom(31) }
		);
		expect(normalWithUniformDefault.lower).toBe(normalWithNormalDefault.lower);
		expect(normalWithUniformDefault.upper).toBe(normalWithNormalDefault.upper);
	});

	test('propagates expression-level parameters to every uncertain number', () => {
		const propagated = calculateMonteCarlo(
			parseUnsureExpression('(3~6 + 2~4) @N95').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 500, random: new SeededRandom(37) }
		);
		const explicit = calculateMonteCarlo(
			parseUnsureExpression('3~6 @N95 + 2~4 @N95').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 500, random: new SeededRandom(37) }
		);
		expect(propagated.lower).toBe(explicit.lower);
		expect(propagated.upper).toBe(explicit.upper);
	});

	test('local parameters take precedence over inherited expression parameters', () => {
		const inherited = calculateMonteCarlo(
			parseUnsureExpression('(3~6 @U + 2~4) @N95').tree,
			context,
			new CalculationOptions({ distribution: 'normal', confidenceLevel: 90 }),
			{ iterations: 500, random: new SeededRandom(41) }
		);
		const explicit = calculateMonteCarlo(
			parseUnsureExpression('3~6 @U + 2~4 @N95').tree,
			context,
			new CalculationOptions({ distribution: 'normal', confidenceLevel: 90 }),
			{ iterations: 500, random: new SeededRandom(41) }
		);
		expect(inherited.lower).toBe(explicit.lower);
		expect(inherited.upper).toBe(explicit.upper);
	});

	test('returns an invalid result when more than half of samples are invalid', () => {
		const result = calculateMonteCarlo(
			parseUnsureExpression('1~2 / 0').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 20, random: new SeededRandom(4) }
		);

		expect(result).toMatchObject({
			isInvalid: true,
			lower: null,
			upper: null,
			invalidSampleCount: 20,
			hadInvalidValues: true,
		});
	});

	test('discards invalid samples when they do not exceed the threshold', () => {
		const result = calculateMonteCarlo(
			parseUnsureExpression('1~2 / (3~6 - 4.5)').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 90, random: repeatingRandom([0.1, 0.5, 0.1, 0.25, 0.1, 0.25]) }
		);

		expect(result.isInvalid).toBe(false);
		expect(result.hadInvalidValues).toBe(true);
		expect(result.invalidSampleCount).toBeGreaterThan(0);
	});

	test('rejects reversed ranges and invalid iteration counts', () => {
		expect(() => calculateMonteCarlo(
			parseUnsureExpression('6~3').tree,
			context,
			new CalculationOptions({ distribution: 'uniform' }),
			{ iterations: 10 }
		)).toThrow(RangeError);

		expect(() => calculateMonteCarlo(
			parseUnsureExpression('3~6').tree,
			context,
			new CalculationOptions(),
			{ iterations: 0 }
		)).toThrow(RangeError);
	});
});