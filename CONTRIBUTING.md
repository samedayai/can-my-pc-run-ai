# Contributing to can-my-pc-run-ai

Thanks for helping make local AI easier to plan for. Contributions of every size are welcome.

## Good first contributions

- **Data corrections.** A wrong VRAM or bandwidth figure, a model size that looks off, a missing card or Apple chip. Please use the [data correction form](https://github.com/samedayai/can-my-pc-run-ai/issues/new?template=data_correction.yml) and include a link to the maker's spec page or the Hugging Face file list.
- **Real-world speed reports.** If you measured tokens per second on your own hardware (llama.cpp, Ollama, LM Studio...), share the setup, model, quant, context length and the number in [Discussions](https://github.com/samedayai/can-my-pc-run-ai/discussions). These help calibrate the efficiency factors.
- **Docs and examples.** Clearer explanations, more usage examples, translations of the README.

## Ground rules for data

- Every number needs a primary source: the maker's spec sheet for hardware, the Hugging Face file list for model sizes. No guessed or "rumoured" figures.
- Model sizes are the sum of the GGUF files for that quality level (split files added together, vision projectors and draft models excluded).
- Keep `id`s stable. They are used in URLs and by other projects.

## Changing the maths

The estimator is pinned to the live tool by `test/estimator.test.js`. If you think an assumption is wrong (for example an efficiency factor), please open an issue first with the evidence: benchmarks, measurements or links. Changes to the maths need updated fixtures and a clear explanation in the pull request.

## Development

No dependencies. Node.js 18 or newer.

```bash
npm test                        # run the test suite
node scripts/gen-readme.mjs     # regenerate the README tables after changing data/
npm run demo                    # serve the repo, then open http://localhost:8080/demo/
```

CI checks that tests pass on current Node.js versions and that the README tables are up to date.

## Pull requests

1. Fork the repo and create a branch.
2. Make your change, run `npm test` and `node scripts/gen-readme.mjs`.
3. Open a pull request describing what changed and why, with sources for any data.

By contributing you agree that your contributions are licensed under the MIT licence and that you will follow our [Code of Conduct](CODE_OF_CONDUCT.md).
