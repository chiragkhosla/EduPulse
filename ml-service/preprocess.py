"""Inference-time preprocessing for the EduPulse OULAD at-risk model.

Mirrors the notebook's encode() function exactly:
  - imd_band "40-50%" -> 40 (missing -> training mode, 30)
  - highest_education / age_band -> ordinal maps
  - engagement + score columns: missing -> 0
  - one-hot (drop_first) for gender, region, disability, code_module, code_presentation
Columns are emitted in the exact order the model was trained on.
"""
import math
import re

import joblib
import pandas as pd

# The first category (alphabetical) of each one-hot column was dropped in training
# (drop_first=True), so it has no column. We need it to accept valid input.
BASELINES = {
    "gender": "F",
    "region": "East Anglian Region",
    "disability": "N",
    "code_module": "AAA",
    "code_presentation": "2013B",
}

REQUIRED = [
    "code_module", "code_presentation", "gender", "region", "highest_education",
    "age_band", "num_of_prev_attempts", "studied_credits", "disability",
    "date_registration",
]
# (min, max) allowed; missing value is treated as 0 like in training
ZERO_FILL_RANGES = {
    "total_clicks": (0, None), "active_days": (0, None), "n_materials": (0, None),
    "recent_clicks": (0, None), "n_submitted": (0, None),
    "avg_score": (0, 100), "weighted_score": (0, 100),
}


def _num(value):
    """Return float, or None if blank/NaN. Raise ValueError if not numeric."""
    if value is None:
        return None
    if isinstance(value, str):
        value = value.strip()
        if value == "" or value.lower() in ("nan", "null", "none"):
            return None
    f = float(value)
    if math.isnan(f) or math.isinf(f):
        return None
    return f


class Predictor:
    def __init__(self, artifact_path):
        a = joblib.load(artifact_path)
        self.model = a["model"]
        self.features = list(a["feature_columns"])
        self.threshold = float(a["threshold"])
        self.imd_mode = int(re.search(r"\d+", a["imd_mode"]).group())
        self.education_map = a["education_map"]
        self.age_map = a["age_map"]
        self.dummy_sources = a["dummy_sources"]
        self.cutoff_days = a["cutoff_days"]
        self.allowed = {
            src: {BASELINES[src]} | {c[len(src) + 1:] for c in self.features if c.startswith(src + "_")}
            for src in self.dummy_sources
        }

    # ---- validation + encoding of one row -------------------------------------------------
    def encode_row(self, row):
        """Return (vector_dict, errors). vector_dict is None if errors."""
        errors = []
        r = {k: (v.strip() if isinstance(v, str) else v) for k, v in (row or {}).items()}

        for col in REQUIRED:
            if r.get(col) is None or r.get(col) == "":
                errors.append(f"{col} is required")

        for src in self.dummy_sources:
            val = r.get(src)
            if val not in (None, "") and val not in self.allowed[src]:
                errors.append(f"{src} '{val}' is not valid (allowed: {', '.join(sorted(self.allowed[src]))})")
        if r.get("highest_education") not in (None, "") and r["highest_education"] not in self.education_map:
            errors.append(f"highest_education '{r['highest_education']}' is not valid")
        if r.get("age_band") not in (None, "") and r["age_band"] not in self.age_map:
            errors.append(f"age_band '{r['age_band']}' is not valid (allowed: {', '.join(self.age_map)})")

        imd = self.imd_mode
        raw_imd = r.get("imd_band")
        if raw_imd not in (None, "") and str(raw_imd).strip().lower() not in ("nan", "null", "none"):
            m = re.search(r"\d+", str(raw_imd))
            if m:
                imd = int(m.group())
            else:
                errors.append(f"imd_band '{raw_imd}' is not valid (expected like '40-50%')")

        nums = {}

        def number(col, lo=None, hi=None, required=False, default=None):
            try:
                v = _num(r.get(col))
            except (TypeError, ValueError):
                errors.append(f"{col} must be a number")
                return
            if v is None:
                if required:
                    return  # already reported as required
                v = default
            if v is not None and ((lo is not None and v < lo) or (hi is not None and v > hi)):
                rng = f"between {lo} and {hi}" if hi is not None else f"at least {lo}"
                errors.append(f"{col} must be {rng}")
                return
            nums[col] = v

        number("num_of_prev_attempts", 0, 20, required=True)
        number("studied_credits", 1, 1000, required=True)
        number("date_registration", required=True)
        for col, (lo, hi) in ZERO_FILL_RANGES.items():
            number(col, lo, hi, default=0.0)

        if errors:
            return None, errors

        v = {
            "highest_education": self.education_map[r["highest_education"]],
            "imd_band": imd,
            "age_band": self.age_map[r["age_band"]],
            **nums,
        }
        for src in self.dummy_sources:
            for col in self.features:
                if col.startswith(src + "_"):
                    v[col] = 1.0 if r[src] == col[len(src) + 1:] else 0.0
        return {c: float(v[c]) for c in self.features}, []

    # ---- prediction -----------------------------------------------------------------------
    def predict_rows(self, rows):
        """Return one result per input row: {'ok': True, 'probability': p, 'at_risk': bool} or errors."""
        results, vectors, positions = [], [], []
        for i, row in enumerate(rows):
            vec, errs = self.encode_row(row)
            if errs:
                results.append({"ok": False, "errors": errs})
            else:
                results.append(None)
                vectors.append(vec)
                positions.append(i)
        if vectors:
            X = pd.DataFrame(vectors, columns=self.features)
            probs = self.model.predict_proba(X)[:, 1]
            for pos, p in zip(positions, probs):
                results[pos] = {
                    "ok": True,
                    "probability": round(float(p), 6),
                    "at_risk": bool(p >= self.threshold),
                }
        return results
