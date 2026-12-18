import { NormalDistribution } from '../../../../src/unsure/distribution/normal';

describe('NormalDistribution', () => {
	test('uses the original 95% bounds semantics', () => {
		const distribution = NormalDistribution.fromBounds(2, 10, 95, { next: () => 0.5 });
		expect(distribution.minimum).toBe(2);
		expect(distribution.maximum).toBe(10);
		expect(distribution.mean).toBe(6);
		expect(distribution.standardDeviation).toBe(2);
		expect(distribution.variance).toBe(4);
	});

	test('derives standard deviation from other confidence levels', () => {
		const distribution = NormalDistribution.fromBounds(0, 4, 99, { next: () => 0.5 });
		expect(distribution.standardDeviation).toBeCloseTo(4 / (2 * 2.5758293), 5);
	});

	test('keeps high-confidence quantiles finite near 100%', () => {
		const distribution = NormalDistribution.fromBounds(0, 1, 99.99999999999999);
		expect(Number.isFinite(distribution.standardDeviation)).toBe(true);
		expect(distribution.standardDeviation).toBeGreaterThan(0);
	});

	test('creates bounds from a value and distance', () => {
		const distribution = NormalDistribution.fromValueAndDistance(5, 2);
		expect(distribution.minimum).toBe(3);
		expect(distribution.maximum).toBe(7);
		expect(distribution.mean).toBe(5);
	});

	test('generates paired Box-Muller samples from two random values', () => {
		const values = [Math.exp(-0.5), 0.25];
		const distribution = NormalDistribution.fromBounds(-2, 2, 95, {
			next: () => values.shift() ?? 0.5,
		});
		expect(distribution.sample()).toBeCloseTo(0, 10);
		expect(distribution.sample()).toBeCloseTo(1, 10);
	});

	test('retries a zero first random value', () => {
		const values = [0, Math.exp(-0.5), 0.25];
		const distribution = NormalDistribution.fromBounds(-2, 2, 95, {
			next: () => values.shift() ?? 0.5,
		});
		expect(distribution.sample()).toBeCloseTo(0, 10);
	});

	test.each([
		[Number.NaN, 1, 95],
		[0, Number.POSITIVE_INFINITY, 95],
		[2, 2, 95],
		[-Number.MAX_VALUE, Number.MAX_VALUE, 95],
		[0, 1, 0],
		[0, 1, 100],
	] as const)('rejects invalid bounds or confidence', (minimum, maximum, confidence) => {
		expect(() => NormalDistribution.fromBounds(minimum, maximum, confidence)).toThrow(RangeError);
	});

	test('rejects invalid value and distance', () => {
		expect(() => NormalDistribution.fromValueAndDistance(1, 0)).toThrow(RangeError);
		expect(() => NormalDistribution.fromValueAndDistance(Number.NaN, 1)).toThrow(RangeError);
	});

	test('rejects invalid random source values', () => {
		const distribution = NormalDistribution.fromBounds(0, 1, 95, { next: () => 1 });
		expect(() => distribution.sample()).toThrow(RangeError);
	});
});
