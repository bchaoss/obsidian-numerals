import type { DistributionSampler, RandomSource } from '../types';
import { MathRandomSource, nextRandom } from '../random';

export class UniformDistribution implements DistributionSampler {
	readonly minimum: number;
	readonly maximum: number;
	readonly distance: number;
	private readonly random: RandomSource;

	constructor(minimum: number, maximum: number, random: RandomSource = new MathRandomSource()) {
		if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum >= maximum) {
			throw new RangeError('Minimum and maximum must be finite, and minimum must be lower than maximum.');
		}
		const distance = maximum - minimum;
		if (!Number.isFinite(distance)) {
			throw new RangeError('The interval width must be finite.');
		}
		this.minimum = minimum;
		this.maximum = maximum;
		this.distance = distance;
		this.random = random;
	}

	sample(): number {
		return this.minimum + this.distance * nextRandom(this.random);
	}
}
