import { NumeralsScope, DEFAULT_SETTINGS } from '../../../src/numerals.types';
import {
	clearParserExtensions,
} from '../../../src/processing/parserExtensions';
import { registerUnsureParser } from '../../../src/unsure/parser';
import {
	evaluateNumeralsExpression,
} from '../../../src/processing/unsure-adapter';
import { evaluateMathFromSourceStrings } from '../../../src/processing/evaluator';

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
		expect(evaluateNumeralsExpression('2 + 3', scope, DEFAULT_SETTINGS)).toBe(5);
	});

	test('routes range expressions through the Unsure core', () => {
		const scope = new NumeralsScope();
		const result = evaluateNumeralsExpression('3~6', scope, DEFAULT_SETTINGS);
		expect(result).toEqual(expect.stringMatching(/^-?\d+(?:\.\d+)?~-?\d+(?:\.\d+)?$/));
	});

	test('evaluates nested functions with sampled arguments', () => {
		const scope = new NumeralsScope();
		const result = evaluateNumeralsExpression('sqrt(3~6)', scope, DEFAULT_SETTINGS);
		expect(result).toEqual(expect.stringMatching(/^\\d+(?:\\.\\d+)?~\\d+(?:\\.\\d+)?$/));
	});

	test('does not route expressions based only on an at modifier', () => {
		const scope = new NumeralsScope();
		const result = evaluateNumeralsExpression('2 + 3', scope, {
			...DEFAULT_SETTINGS,
			unsureDefaultDistribution: 'uniform',
		});
		expect(result).toBe(5);
	});

	test('continues evaluating later lines after an invalid Unsure expression', () => {
		const scope = new NumeralsScope();
		const result = evaluateMathFromSourceStrings(
			'6~3\n2 + 2',
			scope,
			[],
			(source, currentScope) => evaluateNumeralsExpression(source, currentScope, DEFAULT_SETTINGS)
		);
		expect(result.results).toEqual([undefined, 4]);
		expect(result.inputs).toEqual(['6~3', '2 + 2']);
		expect(result.errorInput).toBe('6~3');
		expect(result.errorMsg?.name).toBe('UnsureCalculationError');
	});
});
