import { NumeralsScope, DEFAULT_SETTINGS } from '../../../src/numerals.types';
import {
	clearParserExtensions,
} from '../../../src/processing/parserExtensions';
import { registerUnsureParser } from '../../../src/unsure/parser';
import {
	registerUnsureEvaluator,
	formatNumeralsResult,
	shouldContinueAfterUnsureError,
	formatUnsureCalculationResult,
} from '../../../src/processing/unsure-adapter';
import { evaluateMathFromSourceStrings } from '../../../src/processing/evaluator';
import { createResultFormatter } from '../../../src/formatting';
import { createNumberFormatProfile } from '../../../src/formatting/numberFormat';

function evaluateUnsureExpression(
	source: string,
	scope: NumeralsScope,
	settings = DEFAULT_SETTINGS
) {
	const unregister = registerUnsureEvaluator(() => settings);
	try {
		const result = evaluateMathFromSourceStrings(
			source,
			scope,
			[],
			undefined,
			shouldContinueAfterUnsureError
		);
		if (result.errorMsg) {
			throw result.errorMsg;
		}
		return result.results[0];
	} finally {
		unregister();
	}
}

describe('Unsure integration adapter', () => {
	let unregister: (() => void) | undefined;

	beforeEach(() => {
		clearParserExtensions();
		unregister = registerUnsureParser();
	});

	afterEach(() => {
		unregister?.();
		clearParserExtensions();
	});

	test('keeps ordinary expressions on the Numerals mathjs path', () => {
		const scope = new NumeralsScope();
		expect(evaluateUnsureExpression('2 + 3', scope, DEFAULT_SETTINGS)).toBe(5);
	});

	test('returns numeric interval endpoints for Numerals formatting', () => {
		const result = formatUnsureCalculationResult({
			lower: 1.23456,
			upper: 6.78901,
			isInvalid: false,
		} as never);
		expect(result).toEqual({
			kind: 'unsure-interval',
			lower: 1.23456,
			upper: 6.78901,
		});
	});

	test('formats both interval endpoints with Numerals before joining them', () => {
		const formatter = createResultFormatter({
			profile: createNumberFormatProfile(DEFAULT_SETTINGS.numberFormat),
		});
		const result = formatNumeralsResult({
			kind: 'unsure-interval',
			lower: 1.23456,
			upper: 6.78901,
		}, formatter);
		const lower = formatter.format(1.23456);
		const upper = formatter.format(6.78901);

		expect(result.text).toBe(`${lower.text}~${upper.text}`);
		expect(result.tex).toBe(`${lower.tex} \\sim ${upper.tex}`);
		expect(result.canonical).toBe(`${lower.canonical}~${upper.canonical}`);
	});

	test('renders degenerate ranges as ordinary numeric results', () => {
		const scope = new NumeralsScope();
		expect(evaluateUnsureExpression('3~3 + 2~2', scope, DEFAULT_SETTINGS)).toBe(5);
	});

	test('routes range expressions through the Unsure core', () => {
		const scope = new NumeralsScope();
		const result = evaluateUnsureExpression('3~6', scope, DEFAULT_SETTINGS);
		expect(result).toMatchObject({ kind: 'unsure-interval' });
	});

	test('evaluates nested functions with sampled arguments', () => {
		const scope = new NumeralsScope();
		const result = evaluateUnsureExpression('sqrt(3~6)', scope, DEFAULT_SETTINGS);
		expect(result).toMatchObject({ kind: 'unsure-interval' });
	});

	test('continues Monte Carlo sampling when a nested function returns non-finite values', () => {
		const scope = new NumeralsScope();
		const settings = { ...DEFAULT_SETTINGS, unsureConfidenceLevel: 50 };
		const result = evaluateUnsureExpression('sqrt(3~6)', scope, settings);
		expect(result).toMatchObject({ kind: 'unsure-interval' });
	});


	test('rejects the Normal confidence shorthand with a Uniform default', () => {
		const scope = new NumeralsScope();
		const settings = { ...DEFAULT_SETTINGS, unsureDefaultDistribution: 'uniform' as const };
		expect(() => evaluateUnsureExpression('3~6 @90', scope, settings))
			.toThrow('@90 only works with Normal distribution.');
	});

	test('allows an explicit Normal modifier with a Uniform default', () => {
		const scope = new NumeralsScope();
		const settings = { ...DEFAULT_SETTINGS, unsureDefaultDistribution: 'uniform' as const };
		const result = evaluateUnsureExpression('3~6 @N90', scope, settings);
		expect(result).toMatchObject({ kind: 'unsure-interval' });
	});

	test('accepts the Normal confidence shorthand with a Normal default', () => {
		const scope = new NumeralsScope();
		const result = evaluateUnsureExpression('3~6 @90', scope, DEFAULT_SETTINGS);
		expect(result).toMatchObject({ kind: 'unsure-interval' });
	});

	test('does not treat an at modifier as an Unsure syntax marker', () => {
		const scope = new NumeralsScope();
		expect(() => evaluateUnsureExpression('2 @N95', scope, DEFAULT_SETTINGS))
			.toThrow(SyntaxError);
	});

	test('continues evaluating later lines after an invalid Unsure expression', () => {
		const scope = new NumeralsScope();
		const unregisterEvaluator = registerUnsureEvaluator(() => DEFAULT_SETTINGS);
		let result;
		try {
			result = evaluateMathFromSourceStrings(
				'6~3\n2 + 2',
				scope,
				[],
				undefined,
				shouldContinueAfterUnsureError
			);
		} finally {
			unregisterEvaluator();
		}
		expect(result.results).toEqual([undefined, 4]);
		expect(result.inputs).toEqual(['6~3', '2 + 2']);
		expect(result.errorInput).toBe('6~3');
		expect(result.errorMsg?.name).toBe('RangeError');
	});
});
