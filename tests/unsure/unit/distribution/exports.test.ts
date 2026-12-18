import {
	CalculationOptions,
	MathRandomSource,
	NormalDistribution,
	SeededRandom,
	UniformDistribution,
} from '../../../../src/unsure';

describe('public distribution API', () => {
	test('exports both distribution samplers', () => {
		expect(new UniformDistribution(0, 1, { next: () => 0.5 }).sample()).toBe(0.5);
		expect(NormalDistribution.fromBounds(0, 2, 95, { next: () => 0.5 }).mean).toBe(1);
	});

	test('exports random sources and calculation options', () => {
		expect(new SeededRandom(1).next()).toBeGreaterThanOrEqual(0);
		expect(new MathRandomSource().next()).toBeGreaterThanOrEqual(0);
		expect(new CalculationOptions()).toMatchObject({
			distribution: 'normal',
			confidenceLevel: 95,
		});
	});
});
