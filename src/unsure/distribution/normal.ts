import type { DistributionSampler, RandomSource } from '../types';
import { MathRandomSource, nextRandom } from '../random';

export class NormalDistribution implements DistributionSampler {
	readonly minimum: number;
	readonly maximum: number;
	readonly mean: number;
	readonly standardDeviation: number;
	readonly variance: number;
	private readonly random: RandomSource;
	private cachedStandardSample: number | undefined;

	private constructor(
		minimum: number,
		maximum: number,
		confidenceLevel: number,
		random: RandomSource
	) {
		if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum >= maximum) {
			throw new RangeError('Minimum and maximum must be finite, and minimum must be lower than maximum.');
		}
		if (!Number.isFinite(confidenceLevel) || confidenceLevel <= 0 || confidenceLevel >= 100) {
			throw new RangeError('Confidence level must be greater than 0 and less than 100.');
		}
		const distance = maximum - minimum;
		if (!Number.isFinite(distance)) {
			throw new RangeError('The interval width must be finite.');
		}
		const tailProbability = (1 - confidenceLevel / 100) / 2;
		const standardDeviation = confidenceLevel === 95
			? distance / 4
			: distance / (2 * -inverseNormalCdf(tailProbability));
		if (!Number.isFinite(standardDeviation) || standardDeviation <= 0 || !Number.isFinite(standardDeviation * standardDeviation)) {
			throw new RangeError('The interval and confidence level must produce a finite positive standard deviation.');
		}
		this.minimum = minimum;
		this.maximum = maximum;
		this.mean = minimum + distance / 2;
		this.standardDeviation = standardDeviation;
		this.variance = standardDeviation * standardDeviation;
		this.random = random;
	}

	static fromBounds(
		minimum: number,
		maximum: number,
		confidenceLevel = 95,
		random: RandomSource = new MathRandomSource()
	): NormalDistribution {
		return new NormalDistribution(minimum, maximum, confidenceLevel, random);
	}

	static fromValueAndDistance(
		value: number,
		distance: number,
		confidenceLevel = 95,
		random: RandomSource = new MathRandomSource()
	): NormalDistribution {
		if (!Number.isFinite(value) || !Number.isFinite(distance) || distance <= 0) {
			throw new RangeError('Value must be finite and distance must be a positive finite number.');
		}
		return new NormalDistribution(value - distance, value + distance, confidenceLevel, random);
	}

	sample(): number {
		if (this.cachedStandardSample !== undefined) {
			const standardSample = this.cachedStandardSample;
			this.cachedStandardSample = undefined;
			return standardSample * this.standardDeviation + this.mean;
		}

		let first = nextRandom(this.random);
		while (first === 0) {
			first = nextRandom(this.random);
		}
		const second = nextRandom(this.random);
		const radius = Math.sqrt(-2 * Math.log(first));
		const angle = 2 * Math.PI * second;
		const firstSample = radius * Math.cos(angle);
		this.cachedStandardSample = radius * Math.sin(angle);
		return firstSample * this.standardDeviation + this.mean;
	}
}

function inverseNormalCdf(probability: number): number {
	const a1 = -39.6968302866538;
	const a2 = 220.946098424521;
	const a3 = -275.928510446969;
	const a4 = 138.357751867269;
	const a5 = -30.6647980661472;
	const a6 = 2.50662827745924;
	const b1 = -54.4760987982241;
	const b2 = 161.585836858041;
	const b3 = -155.698979859887;
	const b4 = 66.8013118877197;
	const b5 = -13.2806815528857;
	const c1 = -0.00778489400243029;
	const c2 = -0.322396458041136;
	const c3 = -2.40075827716184;
	const c4 = -2.54973253934373;
	const c5 = 4.37466414146497;
	const c6 = 2.93816398269878;
	const d1 = 0.00778469570904146;
	const d2 = 0.32246712907004;
	const d3 = 2.445134137143;
	const d4 = 3.75440866190742;
	const lowerBound = 0.02425;
	const upperBound = 1 - lowerBound;

	if (probability < lowerBound) {
		const q = Math.sqrt(-2 * Math.log(probability));
		return (((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
			((((d1 * q + d2) * q + d3) * q + d4) * q + 1);
	}
	if (probability > upperBound) {
		const q = Math.sqrt(-2 * Math.log(1 - probability));
		return -(((((c1 * q + c2) * q + c3) * q + c4) * q + c5) * q + c6) /
			((((d1 * q + d2) * q + d3) * q + d4) * q + 1);
	}
	const q = probability - 0.5;
	const r = q * q;
	return (((((a1 * r + a2) * r + a3) * r + a4) * r + a5) * r + a6) * q /
		(((((b1 * r + b2) * r + b3) * r + b4) * r + b5) * r + 1);
}
