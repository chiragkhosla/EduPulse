"""EduPulse ML service: wraps the existing OULAD Gradient Boosting at-risk model."""
import os

from fastapi import Body, FastAPI, HTTPException

from preprocess import Predictor

_BASE_DIR = os.path.dirname(__file__)
_DEFAULT_MODEL_PATH = os.path.join(_BASE_DIR, "edupulse_model.joblib")
_MODELS_SUBDIR_PATH = os.path.join(_BASE_DIR, "models", "edupulse_model.joblib")


def _resolve_model_path() -> str:
    env_path = os.getenv("MODEL_PATH") or os.getenv("EDUPULSE_MODEL_PATH")
    if env_path:
        return env_path
    if os.path.exists(_DEFAULT_MODEL_PATH):
        return _DEFAULT_MODEL_PATH
    if os.path.exists(_MODELS_SUBDIR_PATH):
        return _MODELS_SUBDIR_PATH
    return _DEFAULT_MODEL_PATH


MODEL_PATH = _resolve_model_path()
MODEL_VERSION = os.getenv("MODEL_VERSION", "oulad-gb-60d-v1")
MAX_BATCH = 10000

predictor = Predictor(MODEL_PATH)
app = FastAPI(title="EduPulse ML Service")


def _label(at_risk: bool) -> str:
    return "At-risk" if at_risk else "Not at-risk"


@app.get("/health")
def health():
    return {
        "status": "ok",
        "modelVersion": MODEL_VERSION,
        "threshold": predictor.threshold,
        "featureCount": len(predictor.features),
        "cutoffDays": predictor.cutoff_days,
    }


@app.post("/predict")
def predict(features: dict = Body(...)):
    """One student's OULAD features (flat JSON) -> prediction."""
    res = predictor.predict_rows([features])[0]
    if not res["ok"]:
        raise HTTPException(
            status_code=422,
            detail={"message": "Invalid input", "errors": res["errors"]},
        )
    return {
        "prediction": _label(res["at_risk"]),
        "predictionClass": 1 if res["at_risk"] else 0,
        "atRisk": res["at_risk"],
        "probability": res["probability"],
        "threshold": predictor.threshold,
        "modelVersion": MODEL_VERSION,
    }


@app.post("/predict/batch")
def predict_batch(payload: dict = Body(...)):
    """{'rows': [ {...}, ... ]} -> one result per row; bad rows are reported, good rows still predicted."""
    rows = payload.get("rows")
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=422, detail={"message": "'rows' must be a non-empty list"})
    if len(rows) > MAX_BATCH:
        raise HTTPException(status_code=422, detail={"message": f"At most {MAX_BATCH} rows per request"})
    results = []
    for i, (row, res) in enumerate(zip(rows, predictor.predict_rows(rows))):
        item = {"index": i, "id_student": (row or {}).get("id_student")}
        if res["ok"]:
            item.update(
                status="ok",
                prediction=_label(res["at_risk"]),
                predictionClass=1 if res["at_risk"] else 0,
                atRisk=res["at_risk"],
                probability=res["probability"],
            )
        else:
            item.update(status="error", errors=res["errors"])
        results.append(item)
    ok = sum(1 for r in results if r["status"] == "ok")
    return {
        "modelVersion": MODEL_VERSION,
        "threshold": predictor.threshold,
        "total": len(results),
        "succeeded": ok,
        "failed": len(results) - ok,
        "results": results,
    }
