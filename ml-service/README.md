# EduPulse ML Service

Wraps the existing OULAD Gradient Boosting (`HistGradientBoostingClassifier`, threshold `0.40`, 60-day cutoff) model without retraining or modifying preprocessing.

## Exporting `edupulse_model.joblib` from Google Colab

If `edupulse_model.joblib` is not yet placed in `ml-service/` (or `ml-service/models/`), run this cell at the bottom of your Colab notebook and download `edupulse_model.joblib`:

```python
import joblib

gb_model, _ = fitted["Gradient Boosting"]
artifact = {
    "model": gb_model,
    "feature_columns": features,
    "threshold": 0.40,
    "imd_mode": str(data["imd_band"].mode()[0]) if data["imd_band"].dtype == object else "30-40%",
    "education_map": edu,
    "age_map": age,
    "dummy_sources": ["gender", "region", "disability", "code_module", "code_presentation"],
    "cutoff_days": 60,
}
joblib.dump(artifact, "edupulse_model.joblib")
```

Note: Make sure `"imd_mode"` is saved as the string band (e.g. `"30-40%"`) matching `build_dataset(cutoff=60)["imd_band"].mode()[0]`. Keep `scikit-learn==1.6.1` pinned to match Colab.

## Run Locally (Windows PowerShell)

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8001
```

Set `ML_SERVICE_URL=http://127.0.0.1:8001` in your local `.env`.  
If running the web app inside a cloud preview environment (such as Google AI Studio), `127.0.0.1:8000` is reserved by the host container and cannot reach your local machine — deploy `ml-service/` to a public HTTPS host (e.g., Render, Railway, or Cloud Run) and set `ML_SERVICE_URL` to that URL.

## Run Tests

```powershell
python -m pytest -q tests
```

## Endpoints

- `GET /health` -> `status` (`ok`), `service` (`edupulse-ml-service`), `modelLoaded`, `modelVersion`, `threshold` (`0.4`), `featureCount` (`36`), `cutoffDays` (`60`)
- `POST /predict` -> flat JSON of 18 OULAD student fields (`imd_band` and engagement/score fields may be blank)
- `POST /predict/batch` -> `{"rows": [ {...}, ... ]}` (max 10,000 rows; bad rows reported per row, valid rows predicted)
