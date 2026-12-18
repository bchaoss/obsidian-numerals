import { MathRandomSource, nextRandom, SeededRandom } from '../../../../src/unsure/random';

describe('random sources', () => {
	test('seeded random sources produce reproducible sequences', () => {
		const first = new SeededRandom(12345);
		const second = new SeededRandom(12345);
		expect(Array.from({ length: 8 }, () => first.next())).toEqual(
			Array.from({ length: 8 }, () => second.next())
		);
	});

	test('different seeds produce different sequences', () => {
		const first = new SeededRandom(1);
		const second = new SeededRandom(2);
		expect(first.next()).not.toBe(second.next());
	});

	test('seeded values remain in [0, 1)', () => {
		const random = new SeededRandom(42);
		for (let index = 0; index < 1000; index++) {
			const value = random.next();
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThan(1);
		}
	});

	test('rejects unsafe integer seeds', () => {
		expect(() => new SeededRandom(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
	});

	test('validates injected random values', () => {
		expect(nextRandom({ next: () => 0 })).toBe(0);
		expect(nextRandom({ next: () => 0.999999 })).toBe(0.999999);
		for (const value of [-0.1, 1, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() => nextRandom({ next: () => value })).toThrow(RangeError);
		}
	});

	test('MathRandomSource delegates to Math.random', () => {
		const original = Math.random;
		Math.random = () => 0.25;
		try {
			expect(new MathRandomSource().next()).toBe(0.25);
		} finally {
			Math.random = original;
		}
	});
});
