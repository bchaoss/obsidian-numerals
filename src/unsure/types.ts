export type ProbabilityDistribution = 'normal' | 'uniform';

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

export interface RandomSource {
	next(): number;
}

export interface DistributionSampler {
	sample(): number;
}

export interface CalculationContext {
	evaluate(node: import('mathjs').MathNode): number;
	evaluateFunction(name: string, args: number[]): number;
}

export interface MonteCarloOptions {
	iterations?: number;
	random?: RandomSource;
}
