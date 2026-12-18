import { UniformDistribution } from '../../../../src/unsure/distribution/uniform';

describe('UniformDistribution', () => {
	test('maps random values into the configured interval', () => {
		const values = [0, 0.25, 0.5, 0.999];
		const random = { next: () => values.shift() ?? 0 };
		const distribution = new UniformDistribution(2, 6, random);

		expect(distribution.sample()).toBe(2);
		expect(distribution.sample()).toBe(3);
		expect(distribution.sample()).toBe(4);
		expect(distribution.sample()).toBeCloseTo(5.996);
	});

	test('supports negative and decimal bounds', () => {
		const distribution = new UniformDistribution(-2.5, 1.5, { next: () => 0.5 });
		expect(distribution.sample()).toBe(-0.5);
	});

	test.each([
		[Number.NaN, 1],
		[0, Number.POSITIVE_INFINITY],
		[2, 2],
		[3, 2],
		[-Number.MAX_VALUE, Number.MAX_VALUE],
	] as const)('rejects invalid bounds %s and %s', (minimum, maximum) => {
		expect(() => new UniformDistribution(minimum, maximum)).toThrow(RangeError);
	});

	test('rejects random values outside [0, 1)', () => {
		const distribution = new UniformDistribution(0, 1, { next: () => 1 });
		expect(() => distribution.sample()).toThrow(RangeError);
	});
});
