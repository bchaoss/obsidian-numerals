# Unsure Architecture Design

## 1. Design Goals

Integrate Unsure's uncertainty calculation capabilities into the Numerals Obsidian plugin while reusing Numerals' existing capabilities for expression processing, variable management, settings management, and result rendering wherever possible.

The architecture separates an independent core module from the host integration layer: Unsure focuses on calculating expressions involving uncertainty, while Numerals handles Obsidian integration and reuse of existing plugin functionality.

## 2. Core Architectural Principles

### 2.1 An Independent Unsure Core Module

Create an independent `src/unsure/` module within the Numerals repository.

This module is responsible for processing and calculating expressions involving uncertainty, including uncertainty-syntax extensions, ASTs, Monte Carlo calculations, probability-distribution sampling, and statistical result calculations.

The core module must not depend on the Obsidian API or directly depend on Numerals' internal modules, such as Renderer, Settings, or Scope.

The core module is implemented in TypeScript. Ordinary mathematical calculations reuse Numerals' existing mathjs dependency.

Unsure uses an internal Seed-capable pseudorandom number generator to ensure that Monte Carlo sampling results are reproducible.

### 2.2 Reusing Numerals' Basic Expression Processing

Numerals already has mature basic expression-parsing capabilities, including support for numbers, operators, parentheses, functions, and variables.

Therefore, a layered parsing approach is used:

- Numerals handles basic expression parsing.
- Unsure extends the parser to handle interval syntax using `~`.
- The two are connected to form an expression structure that Unsure can process.

There is no need to reimplement the basic expression-parsing capabilities that Numerals already provides, nor should Unsure depend on Numerals' internal Parser implementation.

### 2.3 A Unified Calculation Pipeline, with Unsure Responsible for AST Traversal and Calculation Scheduling

Unsure is responsible for calculating the entire expression. It traverses the expression AST itself, determines whether each node depends on uncertain numbers, and decides when each node should be evaluated.

For example: `(3~6 + 2~4) * sqrt(5)`

Here, `3~6` and `2~4` are uncertain numbers, while `sqrt(5)` is an ordinary mathematical expression. Unsure can evaluate subexpressions such as `sqrt(5)` that do not depend on uncertain numbers before sampling; operations involving uncertain numbers are performed during each sampling iteration.

The actual evaluation of ordinary mathematical nodes reuses mathjs. AST traversal, decisions about precomputation, and calculation scheduling during sampling are handled by Unsure. Numerals provides the context required for variable and function evaluation, and Unsure accesses it through an agreed context interface without directly depending on Numerals' internal modules.

Ordinary calculations and uncertainty calculations are not split into two separate pipelines that require conversions between them. AST traversal and selective-evaluation logic are also not added to Numerals' existing Evaluator.

### 2.4 Two-Stage Result Formatting

Result formatting is divided between Unsure and Numerals according to their respective responsibilities.

Unsure implements its own uncertainty-specific formatting, such as converting probability-interval results into the interval representation used by the original Unsure Formatter. It does not replace Numerals' general-purpose result formatting.

The formatted uncertainty result is then passed to Numerals' existing ResultFormatter, which handles general numerical formatting and TeX output using Numerals' existing formatting behavior, locale settings, and precision controls. The result is subsequently passed to Numerals' Renderer.

This separation preserves Unsure-specific interval presentation while reusing Numerals' general formatting and rendering capabilities, avoiding unnecessary duplication.

## 3. Module Responsibilities and Data Boundaries

### 3.1 Unsure Core

The Unsure core module is responsible for:

- Parsing extensions for uncertainty syntax.
- Internal expression structures and ASTs.
- Monte Carlo sampling and calculations.
- Probability distributions and sampling logic.
- Statistical result calculations.
- Uncertainty-specific formatting, such as probability-interval representation.
- Identifying calculation errors and returning error information.
- Random number generation and Seed management (internal parameters).

The core module receives expression structures, a calculation context, and calculation options through its public interface, and returns calculation results.

The specific Result type and its properties will be determined by actual feature requirements.

### 3.2 Numerals Processing

Numerals' existing Processing layer continues to handle the expression-processing entry point, variable resolution, and calculation-context management. Basic expression parsing is currently provided by mathjs.

A Parser extension registration mechanism is added to allow Unsure to register special syntax rules. Numerals provides the extension point and passes the necessary parsing context; it is not responsible for implementing Unsure's special syntax or calculation logic.

Numerals continues to manage variables and scopes, including frontmatter, user-defined variables, and existing context values such as `__prev` and `__total`. It provides the context required for calculations to Unsure through an agreed interface.

Unsure does not manage Obsidian variables or Numerals scopes itself, nor does it directly depend on Numerals' internal Scope implementation.

### 3.3 Numerals Settings

Numerals manages calculation options, including the settings UI and persistence.

Unsure defines the calculation-options interface and receives the configuration passed in by Numerals.

### 3.4 Numerals Rendering

Unsure returns calculation results after applying its uncertainty-specific formatting. Numerals then passes the result through its existing ResultFormatter and Renderer.

Both code-block and inline calculations continue to use Numerals' rendering system. Unsure does not implement Obsidian presentation logic.

### 3.5 Error Handling

Unsure identifies errors during calculation and returns error information.

Numerals converts these errors into messages or rendered output consistent with the plugin's existing style.

## 4. Testing Architecture

The Unsure core module has independent unit tests in `tests/unsure/unit/` to verify its calculation logic without depending on the Obsidian environment. Tests cover core functionality such as parsing, sampling, distributions, statistics, and uncertainty-specific formatting.

Numerals integration tests are located in `tests/unsure/integration/`. They verify the integration between Numerals and Unsure, including the connection between basic expression parsing and special syntax, context and variable passing, calculation-option passing, result return, the two-stage formatting flow, and final rendering.

## 5. Overall Data Flow

```text
Obsidian Input
      |
      v
Numerals Processing
      |
      v
Numerals Parsing Entry
      |
      +---- mathjs: Basic Expression Parsing
      |
      +---- Parser Extension: Unsure Syntax Rules
      |
      v
Combined Expression AST + Context + Options
      |
      v
Unsure Adapter
      |
      v
Unsure Core
      |
      +---- AST Traversal & Calculation Scheduling
      |
      +---- MathJS: Ordinary Math Evaluation
      |
      +---- Monte Carlo: Uncertainty Calculation
      |
      +---- Statistics
      |
      +---- Unsure Formatter: Uncertainty-Specific Formatting
      |
      v
Formatted Calculation Result
      |
      v
Numerals ResultFormatter
      |
      v
Numerals Renderer
      |
      v
Markdown / HTML Output
```

## 6. Proposed Directory Structure

```text
obsidian-numerals/
├── src/
│   ├── unsure/                         # Independent Unsure core module
│   │   ├── parser/                     # Uncertainty-syntax extensions
│   │   ├── ast/                        # Internal expression structures
│   │   ├── calculation/                # Monte Carlo calculations
│   │   ├── distribution/               # Probability distributions and sampling
│   │   ├── statistics/                 # Statistical result calculations
│   │   ├── formatting/                 # Uncertainty-specific result formatting
│   │   ├── types.ts                    # Core types and interfaces
│   │   └── index.ts                    # Public interface
│   │
│   ├── processing/
│   │   ├── preprocessor.ts             # existing
│   │   ├── evaluator.ts                # existing
│   │   ├── scope.ts                    # existing
│   │   ├── unsure-syntax.ts            # new
│   │   └── unsure-adapter.ts           # new
│   │
│   ├── rendering/                      # existing
│   ├── renderers/                      # existing
│   ├── formatting/                     # existing
│   ├── inline/                         # existing
│   ├── main.ts                         # existing
│   └── ...
│
├── tests/
│   └── unsure/                         # All Unsure-related tests
│       ├── unit/                       # Unsure core unit tests
│       │   ├── parser/
│       │   ├── calculation/
│       │   ├── distribution/
│       │   ├── statistics/
│       │   ├── formatting/
│       └── integration/                # Numerals–Unsure integration tests
│
├── docs/
├── manifest.json
├── package.json
├── tsconfig.json
└── ...
```

`existing` indicates an existing Numerals module that will be retained, while `new` indicates a module planned for addition. The exact directory and file breakdown can be adjusted during implementation as needed. Where a single file is sufficient, a directory can be omitted.

## Architecture Change Log

- Added the two-stage result-formatting flow: Unsure applies uncertainty-specific formatting before Numerals' ResultFormatter and Renderer handle general formatting and output.
