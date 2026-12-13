import * as math from 'mathjs';

export type NumeralsMathNode = ReturnType<typeof math.parse>;

export interface ParsedNumeralsExpression {
	source: string;
	node: NumeralsMathNode;
	extensionId?: string;
	metadata?: unknown;
}

export interface ParserExtensionResult {
	node: NumeralsMathNode;
	metadata?: unknown;
}

export interface ParserExtension {
	id: string;
	parse(source: string): ParserExtensionResult | null;
}

const parserExtensions = new Map<string, ParserExtension>();

/**
 * Register a parser extension. Extensions are tried in registration order
 * before the standard mathjs parser.
 *
 * Registering an existing id replaces its implementation without changing
 * its position in the registry.
 */
export function registerParserExtension(extension: ParserExtension): () => void {
	if (!extension.id.trim()) {
		throw new Error('Parser extension id must not be empty.');
	}
	parserExtensions.set(extension.id, extension);

	return () => {
		if (parserExtensions.get(extension.id) === extension) {
			parserExtensions.delete(extension.id);
		}
	};
}

/** Parse an expression through registered extensions, then mathjs. */
export function parseNumeralsExpression(source: string): ParsedNumeralsExpression {
	for (const extension of parserExtensions.values()) {
		const result = extension.parse(source);
		if (result !== null) {
			return {
				source,
				node: result.node,
				extensionId: extension.id,
				metadata: result.metadata,
			};
		}
	}

	return { source, node: math.parse(source) };
}

/** Clear registered extensions. Intended for isolated tests. */
export function clearParserExtensions(): void {
	parserExtensions.clear();
}
