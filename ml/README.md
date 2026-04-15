# Model Training Pipeline (Verified Data)

This project can use a trained classifier instead of only heuristic scoring.

## Verified data source

- UCI Machine Learning Repository: Seismic Bumps (dataset id 266)
- DOI: 10.24432/C5W902
- URL: https://archive.ics.uci.edu/dataset/266/seismic-bumps
- License: CC BY 4.0

## Train and generate runtime parameters

1. Create a Python environment.
2. Install dependencies:

```bash
pip install -r ml/requirements.txt
```

3. Train and export parameters:

```bash
python ml/train_failure_model.py
```

This writes `lib/trainedModel.generated.ts`.

## Train the neural sequence model (PatchTST-style)

For higher-accuracy sequence learning on live mine telemetry:

```bash
python ml/train_patchtst_failure.py
```

This writes:

- `ml/artifacts/patchtst_failure.pt`
- `ml/artifacts/patchtst_scaler.json`
- `ml/artifacts/patchtst_metrics.json`

Model selection rationale is documented in `docs/NEURAL_MODEL_SELECTION.md`.

## Activate the generated model

Replace the placeholder export in `lib/trainedModel.ts` with:

```ts
export { TRAINED_MODEL } from "./trainedModel.generated";
```

Then restart the Next.js server.

## Notes

- The UCI dataset is an authentic pre-recorded mining seismic dataset.
- A 3-class label is derived from the binary hazard label to match this app's
  Safe/Warning/Critical UX.
- For production deployment, retrain with site-specific mine telemetry and incidents.
