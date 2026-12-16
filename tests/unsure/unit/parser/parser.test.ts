import { parseUnsureExpression, registerUnsureParser } from '../../../../src/unsure/parser';
import {
	clearParserExtensions,
	parseNumeralsExpression,
	registerParserExtension,
} from '../../../../src/processing/parserExtensions';
import * as math from 'mathjs';

describe('Unsure expression parser', () => {
	test.each([
		['3~6', 3, 6],
		['-3~-1', -3, -1],
		['0.25~1.75', 0.25, 1.75],
		['1.2e-3~4.5E+2', 0.0012, 450],
	] as const)('parses range %s', (source, lower, upper) => {
		const result = parseUnsureExpression(source);
		expect(result.tree).toMatchObject({ kind: 'range', lower, upper, operator: '~' });
	});

	test('parses a degenerate range as a constant', () => {
		const result = parseUnsureExpression('3~3');
		expect(result.tree).toMatchObject({
			kind: 'constant',
			value: { value: 3 },
		});
		expect(result.tree.kind).toBe('constant');
		expect(result.mathNode).toBeInstanceOf(math.ConstantNode);
	});

	test.each([
		['+', '3~6 + 2~4'],
		['-', '3~6 - 2~4'],
		['*', '3~6 * 2~4'],
		['/', '3~6 / 2~4'],
	] as const)('parses the %s arithmetic operator between ranges', (operator, source) => {
		const result = parseUnsureExpression(source);
		expect(result.tree).toMatchObject({
			kind: 'operator',
			operator,
			args: [{ kind: 'range' }, { kind: 'range' }],
		});
	});

	test.each([
		['3~6 @N95', { distribution: 'normal', confidenceLevel: 95 }],
		['3~6 @95N', { distribution: 'normal', confidenceLevel: 95 }],
		['3~6 @n90', { distribution: 'normal', confidenceLevel: 90 }],
		['3~6 @U', { distribution: 'uniform' }],
	] as const)('parses local parameters in %s', (source, parameters) => {
		const result = parseUnsureExpression(source);
		expect(result.tree).toMatchObject({ kind: 'range', parameters });
	});

	test('parses expression-level parameters', () => {
		const result = parseUnsureExpression('(3~6 + 2~4) @N95');
		expect(result.tree).toMatchObject({
			kind: 'parameterized',
			parameters: { distribution: 'normal', confidenceLevel: 95 },
			expression: { kind: 'parenthesis', expression: { kind: 'operator', operator: '+' } },
		});
	});


	test('parses the Normal confidence shorthand', () => {
		const result = parseUnsureExpression('3~6 @90');
		expect(result.tree).toMatchObject({
			kind: 'range',
			parameters: {
				distribution: 'normal',
				confidenceLevel: 90,
				normalConfidenceShorthand: true,
			},
		});
	});

	test('rejects invalid local confidence levels', () => {
		expect(() => parseUnsureExpression('3~6 @N100')).toThrow(RangeError);
		expect(() => parseUnsureExpression('(3~6 + 2~4) @0N')).toThrow(RangeError);
	});

	test('does not interpret +- as Unsure range syntax', () => {
		const result = parseUnsureExpression('3+-6');
		expect(result.tree).toMatchObject({
			kind: 'operator',
			operator: '+',
			args: [{ kind: 'constant' }, { kind: 'operator', operator: '-' }],
		});
	});

	test('preserves parentheses, arithmetic operators, and nested function calls', () => {
		const result = parseUnsureExpression('sqrt((3~6 + 2~4) * (5~8 - 1~2))');
		expect(result.tree).toMatchObject({
			kind: 'function',
			name: 'sqrt',
			args: [{
				kind: 'operator',
				operator: '*',
				args: [
					{ kind: 'parenthesis', expression: { kind: 'operator', operator: '+', args: [{ kind: 'range' }, { kind: 'range' }] } },
					{ kind: 'parenthesis', expression: { kind: 'operator', operator: '-', args: [{ kind: 'range' }, { kind: 'range' }] } },
				],
			}],
		});
	});

	test('retains the original mathjs AST', () => {
		const result = parseUnsureExpression('sqrt(3~6)');
		expect(result.mathNode).toBeInstanceOf(math.FunctionNode);
	});

	test.each(['3~', '~3', '3~x'])('rejects incomplete range %s', source => {
		expect(() => parseUnsureExpression(source)).toThrow('Incomplete range near ~.');
	});

	test('rejects malformed surrounding math syntax', () => {
		expect(() => parseUnsureExpression('sqrt(3~6')).toThrow();
	});

	test('parser extension registry dispatches Unsure expressions and falls back to mathjs', () => {
		clearParserExtensions();
		const unregister = registerParserExtension({
			id: 'test-unsure',
			parse(source) {
				if (!source.includes('~')) return null;
				return { node: math.parse('1'), metadata: { source } };
			},
		});
		try {
			const extended = parseNumeralsExpression('3~6');
			expect(extended.extensionId).toBe('test-unsure');
			expect(extended.metadata).toEqual({ source: '3~6' });
			const standard = parseNumeralsExpression('3 + 6');
			expect(standard.extensionId).toBeUndefined();
			expect(standard.node).toBeInstanceOf(math.OperatorNode);
		} finally {
			unregister();
			clearParserExtensions();
		}
	});
	test('registers the actual Unsure parser with the Numerals parser extension', () => {
		clearParserExtensions();
		const unregister = registerUnsureParser();
		try {
			const extended = parseNumeralsExpression('(3~6 + 2~4)');
			expect(extended.extensionId).toBe('unsure');
			expect(extended.node).toBeInstanceOf(math.ParenthesisNode);
			expect(extended.metadata).toMatchObject({
				kind: 'parenthesis',
				expression: {
					kind: 'operator',
					operator: '+',
					args: [{ kind: 'range', lower: 3, upper: 6 }, { kind: 'range', lower: 2, upper: 4 }],
				},
			});

			const parameterized = parseNumeralsExpression('(3~6 + 2~4) @N95');
			expect(parameterized.extensionId).toBe('unsure');
			expect(parameterized.metadata).toMatchObject({
				kind: 'parameterized',
				parameters: { distribution: 'normal', confidenceLevel: 95 },
			});

			const standard = parseNumeralsExpression('3 + 6');
			expect(standard.extensionId).toBeUndefined();
			expect(standard.node).toBeInstanceOf(math.OperatorNode);
		} finally {
			unregister();
			clearParserExtensions();
		}
	});

});
