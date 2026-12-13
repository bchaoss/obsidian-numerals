import { LineRenderData, RenderContext } from '../numerals.types';
import { renderComment } from '../rendering/linePreparation';
import { formatNumeralsResult } from '../processing/unsure-adapter';
import { ILineRenderer } from './ILineRenderer';

export abstract class BaseLineRenderer implements ILineRenderer {
	abstract renderLine(container: HTMLElement, lineData: LineRenderData, context: RenderContext): void;

	protected renderInlineComment(inputElement: HTMLElement, comment: string): void {
		renderComment(inputElement, comment);
	}

	protected handleEmptyLine(inputElement: HTMLElement, resultElement: HTMLElement): void {
		inputElement.toggleClass('numerals-empty', true);
		resultElement.toggleClass('numerals-empty', true);
		resultElement.setText('\xa0');
	}

	protected createElements(container: HTMLElement): {
		inputElement: HTMLElement;
		resultElement: HTMLElement;
	} {
		const inputElement = container.createEl('span', { cls: 'numerals-input' });
		const resultElement = container.createEl('span', { cls: 'numerals-result' });
		return { inputElement, resultElement };
	}

	protected renderFormattedResult(
		resultElement: HTMLElement,
		lineData: LineRenderData,
		context: RenderContext
	): void {
		const formattedResult =
			context.settings.resultSeparator +
			formatNumeralsResult(
				lineData.result,
				context.formatter,
				context.formatOverrides
			).text;
		resultElement.setText(formattedResult);
	}
}
