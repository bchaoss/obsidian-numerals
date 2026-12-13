import { LineRenderData, RenderContext } from '../numerals.types';
import { BaseLineRenderer } from './BaseLineRenderer';
import { mathjaxLoop } from '../rendering/displayUtils';
import { expressionToTeX } from '../rendering/texRendering';
import { formatNumeralsResult } from '../processing/unsure-adapter';

export class TeXRenderer extends BaseLineRenderer {
	renderLine(
		container: HTMLElement,
		lineData: LineRenderData,
		context: RenderContext
	): void {
		const { inputElement, resultElement } = this.createElements(container);

		if (lineData.isEmpty) {
			const displayText = lineData.rawInput + (lineData.comment || '');
			inputElement.setText(displayText);
			resultElement.setText('\xa0');
			this.handleEmptyLine(inputElement, resultElement);
		} else {
			this.renderInputTeX(inputElement, lineData);
			this.renderResultTeX(resultElement, lineData, context);

			if (lineData.comment) {
				this.renderInlineComment(inputElement, lineData.comment);
			}
		}
	}

	private renderInputTeX(inputElement: HTMLElement, lineData: LineRenderData): void {
		const inputTex = expressionToTeX(
			lineData.processedInput,
			lineData.rawInput + (lineData.comment || '')
		);
		const inputTexElement = inputElement.createEl('span', { cls: 'numerals-tex' });
		void mathjaxLoop(inputTexElement, inputTex);
	}

	private renderResultTeX(
		resultElement: HTMLElement,
		lineData: LineRenderData,
		context: RenderContext
	): void {
		const texResult = formatNumeralsResult(
			lineData.result,
			context.formatter,
			context.formatOverrides
		).tex;
		const resultTexElement = resultElement.createEl('span', { cls: 'numerals-tex' });
		void mathjaxLoop(resultTexElement, texResult);
	}
}
