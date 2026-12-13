/** Probability distributions supported by the original Unsure implementation. */
export type ProbabilityDistribution = 'normal' | 'uniform';

/** Options shared by Unsure distribution samplers and later calculation stages. */
export class CalculationOptions {
	readonly distribution: ProbabilityDistribution;
	readonly confidenceLevel: number;

	constructor(options: {
		distribution?: ProbabilityDistribution;
		confidenceLevel?: number;
	} = {}) {
		this.distribution = options.distribution ?? 'normal';
		this.confidenceLevel = options.confidenceLevel ?? 95;
		this.validate();
	}

	validate(): void {
		if (this.distribution !== 'normal' && this.distribution !== 'uniform') {
			throw new RangeError('Distribution must be either normal or uniform.');
		}
		if (
			!Number.isFinite(this.confidenceLevel) ||
			this.confidenceLevel <= 0 ||
			this.confidenceLevel >= 100
		) {
			throw new RangeError('Confidence level must be greater than 0 and less than 100.');
		}
	}
}

/** A source of uniformly distributed pseudorandom values in [0, 1). */
export interface RandomSource {
	next(): number;
}

/** A sampler that emits one value per call. */
export interface DistributionSampler {
	sample(): number;
}
