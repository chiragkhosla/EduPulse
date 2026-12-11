"""EduPulse ML service: wraps the existing OULAD Gradient Boosting at-risk model."""
import os
from typing import Optional

from fastapi import Body, FastAPI, HTTPException
from fastapi.responses import JSONResponse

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

predictor: Optional[Predictor] = None
model_load_error: Optional[str] = None


def _load_model() -> None:
    global predictor, model_load_error
    try:
        if not os.path.exists(MODEL_PATH):
            predictor = None
            model_load_error = (
                f"Trained model artifact not found at '{MODEL_PATH}'. "
                "Export edupulse_model.joblib from the Colab notebook and place it in ml-service/ or ml-service/models/."
            )
            return
        predictor = Predictor(MODEL_PATH)
        model_load_error = None
    except Exception as exc:  # pragma: no cover - runtime safety for corrupted/mismatched artifacts
        predictor = None
        model_load_error = f"Failed to load Gradient Boosting model artifact: {type(exc).__name__}: {exc}"


_load_model()
app = FastAPI(title="EduPulse ML Service")


def _require_predictor() -> Predictor:
    if predictor is None:
        raise HTTPException(
            status_code=503,
            detail={
                "code": "ML_MODEL_LOAD_ERROR",
                "message": model_load_error or "OULAD Gradient Boosting model is not loaded.",
            },
        )
    return predictor


def _label(at_risk: bool) -> str:
    return "At-risk" if at_risk else "Not at-risk"


@app.get("/health")
def health():
    if predictor is None:
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "service": "edupulse-ml-service",
                "modelLoaded": False,
                "modelVersion": MODEL_VERSION,
                "error": model_load_error or "Model artifact failed to load.",
            },
        )
    return {
        "status": "ok",
        "service": "edupulse-ml-service",
        "modelLoaded": True,
        "modelVersion": MODEL_VERSION,
        "threshold": predictor.threshold,
        "featureCount": len(predictor.features),
        "cutoffDays": predictor.cutoff_days,
    }


def _extract_input_signals(features: dict) -> list[dict]:
    """Return transparent, factual early-warning signals from submitted OULAD features."""
    signals = []
    def _num(key):
        val = features.get(key)
        if val is None or val == "":
            return None
        try:
            return float(val)
        except (TypeError, ValueError):
            return None

    n_sub = _num("n_submitted")
    if n_sub is not None and n_sub == 0:
        signals.append({"feature": "n_submitted", "label": "Zero 60-day coursework submissions", "value": 0})
    avg_sc = _num("avg_score")
    if avg_sc is not None and avg_sc < 50:
        signals.append({"feature": "avg_score", "label": "Average score below 50%", "value": round(avg_sc, 1)})
    rec_clicks = _num("recent_clicks")
    if rec_clicks is not None and rec_clicks < 25:
        signals.append({"feature": "recent_clicks", "label": "Low 14-day VLE clicks", "value": int(rec_clicks)})
    tot_clicks = _num("total_clicks")
    if tot_clicks is not None and tot_clicks < 150:
        signals.append({"feature": "total_clicks", "label": "Low 60-day total VLE clicks", "value": int(tot_clicks)})
    prev_att = _num("num_of_prev_attempts")
    if prev_att is not None and prev_att > 0:
        signals.append({"feature": "num_of_prev_attempts", "label": "Prior module attempts", "value": int(prev_att)})
    return signals[:4]


@app.post("/predict")
def predict(features: dict = Body(...)):
    """One student's OULAD features (flat JSON) -> prediction."""
    active_predictor = _require_predictor()
    res = active_predictor.predict_rows([features])[0]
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
        "threshold": active_predictor.threshold,
        "modelVersion": MODEL_VERSION,
        "topSignals": _extract_input_signals(features),
    }


@app.post("/predict/batch")
def predict_batch(payload: dict = Body(...)):
    """{'rows': [ {...}, ... ]} -> one result per row; bad rows are reported, good rows still predicted."""
    active_predictor = _require_predictor()
    rows = payload.get("rows")
    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=422, detail={"message": "'rows' must be a non-empty list"})
    if len(rows) > MAX_BATCH:
        raise HTTPException(status_code=422, detail={"message": f"At most {MAX_BATCH} rows per request"})
    results = []
    for i, (row, res) in enumerate(zip(rows, active_predictor.predict_rows(rows))):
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
        "threshold": active_predictor.threshold,
        "total": len(results),
        "succeeded": ok,
        "failed": len(results) - ok,
        "results": results,
    }
