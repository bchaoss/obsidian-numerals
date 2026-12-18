# Unsure Development Plan

## 1. Overview

The goal of this feature branch is to integrate Unsure calculation into the Numerals Obsidian plugin as a new independent module, allowing users to work with uncertain numbers in familiar mathematical expressions and obtain probability-interval results.

This document defines the feature scope and development priorities for it.

The implementation will use the [Unsure](https://github.com/bchaoss/unsure-calculator) as the behavioral reference, rewriting its core functionality in TypeScript while leveraging existing Numerals capabilities where appropriate.

Priorities are organized into three phases: P0 establishes the core functionality, P1 expands compatibility and completes the baseline feature set, and P2 focuses on enhancements and optimization.

## 2. Feature Map

### P0 — Core End-to-End

#### Input and Numerals Integration

- Reuse Numerals' existing code-block identifier and processing entry point. P0 uses Unsure inside the existing `math` code block.
- When an expression contains Unsure-specific syntax, Unsure handles uncertain-number syntax and its parameter modifiers. Ordinary expressions continue to be processed by Numerals according to its existing rules.
- `~` is the only Unsure-specific uncertainty syntax marker. `@` is already part of Numerals' syntax and must not be used by itself to identify an Unsure expression.
- Reuse Numerals' existing code-block processing, editor refresh, inline rendering, and result-layout mechanisms. Ensure that all three layouts—Two panes, Answer to the right, and Answer below—continue to work. Do not add a separate panel.
- Preserve support for multiple expressions in one code block. An invalid Unsure expression must not prevent other valid expressions in the same block from being processed.
- Inline-math support is not required in P0; adapting inline expressions is deferred to P1.

#### Uncertain-Number Syntax and Expressions

- Support interval notation, such as `3~6`. The `+-` notation is not part of Unsure syntax.
- Support the four basic arithmetic operators: `+`, `-`, `*`, and `/`, as well as parentheses.
- Support nested function calls. A representative case is `sqrt(3~6)`.
- Support negative intervals (e.g. `-3~-1`), decimal intervals (e.g. `0.5~1.25`), and degenerate intervals (e.g. `3~3`).
- Follow Numerals' number-format rules; scientific notation for interval endpoints is included in P0.
- Interval-bound validity, endpoint semantics, and error behavior must follow the original Unsure implementation. Do not introduce new semantics.
- Variable assignment and references (e.g. `x = 3~6`, `x+2`) are not supported in P0 and are deferred to P1.
- Mathematical constants or expressions as interval endpoints (e.g. `pi~2*pi`) are deferred to P1 as part of broader Numerals expression compatibility.
- Exponentiation, modulo, and other operators beyond the four basic arithmetic operators are deferred to P1.

#### Distributions and Parameters

- P0 supports the two distributions available in the original Unsure: Uniform and Normal.
- The global default distribution and Normal confidence level must be configurable in Numerals' existing plugin settings page and persisted through Numerals' existing settings mechanism.
- Global default distribution and confidence values must match the defaults of the original Unsure.
- Support local parameter modifiers on uncertain numbers. Distribution type and confidence level are handled independently.
- Parameter modifiers are case-insensitive and order-insensitive. For example, `@n95`, `@N95`, `@95n`, and `@95N` represent the same Normal confidence setting.
- Allow different uncertain numbers in one expression to specify parameters independently, e.g. `3~6 @N95 + 2~4 @U`.
- Support expression-level parameter propagation. For example, `(3~6 + 2~4) @N95` is equivalent to `3~6 @N95 + 2~4 @N95`.
- Explicit local parameters take precedence over outer parameters. Outer parameters only fill in parameters that have not already been specified inside.
- Uniform does not use a confidence parameter, so `@U` does not inherit or apply the global Normal confidence level. Normal uses the global default confidence level when none is specified explicitly.
- Distribution semantics, parameter interpretation, and defaults must remain consistent with the original Unsure.

#### Calculation and Results

- P0 uses Monte Carlo calculation and initially rewrites the original Unsure calculation semantics faithfully. Analytical solutions are not a prerequisite for P0.
- The initial Monte Carlo sample count is tentatively set to one tenth of the original default. Reassess it after measuring performance and stability.
- Production runs use random sampling. Tests must support a fixed random seed or an injectable random-number generator to make results reproducible.
- For identical inputs and parameters, results should be consistent with the original Unsure within the statistical error introduced by Monte Carlo sampling.
- By default, display only the final probability interval. Unsure returns the interval as structured raw numeric lower and upper endpoints. The integration layer formats each endpoint independently through Numerals' existing ResultFormatter, then joins the formatted endpoints with `~` for text and canonical output or `\\sim` for TeX, before passing the combined result to Numerals' Renderer. Numerals' formatting settings, locale, precision, and applicable overrides control both endpoints; display formatting must not alter the raw calculation result.
- Expressions of normal size should not noticeably block the Obsidian editor.
- Reuse Numerals' existing error-display mechanism. Invalid Unsure syntax should produce an error at the corresponding expression.

### P1 — Compatibility and Full Baseline

P1 completes the original Unsure capabilities and expands compatibility with Numerals expression rules. The current planned scope includes:

- Variable assignment and references.
- Inline-math support, using Numerals' existing inline input and rendering mechanisms.
- Exponentiation, modulo, and operators beyond those included in P0.
- Mathematical constants and expressions as uncertain-number interval endpoints.
- Broader coverage of Numerals' expression capabilities while preserving the original Unsure semantics and behavior.

The detailed P1 scope will be refined based on the P0 implementation and technical validation.

### P2 — Enhancements and Optimization

P2 covers new capabilities and further optimization. Current plans include:

- In addition to the final probability interval, provide statistics such as P5, P25, P50, P75, and P95. The interaction design—such as expansion or hover—will be decided later.
- Evaluate and prioritize feasible analytical solutions to reduce reliance on Monte Carlo or improve calculation efficiency.
- Apply more rigorous performance optimization.

## 3. Testing and Acceptance

### P0 Testing

The following are representative core acceptance cases, not the complete test scope:

```
(3~6 + 2~4) @N95
(3~6 - 2~4) @N95
(3~6 * 2~4) @N95
(3~6 / 2~4) @N95
sqrt(3~6)
```

These cases cover the four basic arithmetic operators, interval notation, expression-level parameter propagation, and nested function calls. Every feature implemented in P0 must have corresponding tests; passing only the representative cases above is not sufficient for acceptance.

The complete test scope must also cover Uniform and Normal distributions, global defaults, local parameter overrides, independent parameters for multiple uncertain numbers, parameter-inheritance precedence, negative/decimal/degenerate intervals, scientific notation, invalid input, division by zero, and interval-bound behavior.

Run Numerals' existing tests as regression tests. They must cover ordinary mathematical expressions, native Numerals `@` syntax, multiple expressions in code blocks, all three result layouts, and settings persistence. Final acceptance must include end-to-end testing in a real Obsidian Desktop environment; unit tests and simulated environments alone are insufficient.

P0 is accepted when all representative core cases pass, every implemented P0 feature has corresponding tests, results match the original Unsure reference within the permitted Monte Carlo statistical error, no existing Numerals functionality regresses, and end-to-end acceptance in Obsidian Desktop is complete.

Formatting tests must verify that raw numeric interval endpoints are independently formatted by Numerals' ResultFormatter, that the adapter joins the resulting text/canonical/TeX parts with the correct interval separator, and that the combined result is passed to Numerals' Renderer. Tests must also verify that formatting does not mutate or replace the raw interval calculation result.

## 4. Development Rules

- **Behavioral Reference:** Use the [Unsure Calculator fork](https://github.com/bchaoss/unsure-calculator) as the source of truth for existing Unsure behavior and semantics. Do not introduce deviations unless explicitly agreed upon.
- **Architectural Guidance:** Follow the principles and responsibilities defined in the [Unsure Architecture Design](./unsure-architecture-design.md). Any necessary architectural changes must be discussed and agreed upon before implementation.
- **Commit Messages:** Commit messages must follow the repository's existing conventions. For changes within the `feat/unsure` branch series (e.g. `feat/unsure-gpt`), omit the "(unsure)" scope and avoid mentioning "Unsure" redundantly in the description, unless the commit affects the project as a whole.
- **No Code Comments:** Do not add comments to the source code. Keep the implementation self-explanatory through clear naming and code structure.

## Development Change Log

- Dropped `+-` as an Unsure uncertainty syntax in favor of `~` exclusively. The `+-` notation can conflict with existing mathematical syntax, as `-3+--1` may be interpreted as either an uncertainty expression or ordinary arithmetic equivalent to `-3 + (-1)`.
- Defined the interval formatting flow: Unsure returns raw numeric lower/upper endpoints; the adapter formats each endpoint independently through Numerals' ResultFormatter, joins the formatted parts with `~` for text/canonical output or `\\sim` for TeX, and passes the combined result to Numerals' Renderer.
